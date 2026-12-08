// Shared hybrid-search read path (spec §7). Used by both /api/search (the header
// dropdown's JSON endpoint) and the /search server page. Uses the public anon
// client; RLS allows SELECT on search_index and EXECUTE on hybrid_search.
// Degrades to empty groups on any failure — never a 500.
import { supabase } from '@/lib/supabase/public'
import { embedText } from './embedding'

export type EntityType = 'project' | 'item' | 'brand' | 'photo' | 'material'

export type SearchHit = {
  entityType: EntityType
  entityId: string
  slug: string | null
  title: string
  imageUrl: string | null
  href: string
}

export type SearchGroups = Record<EntityType, SearchHit[]>

const emptyGroups = (): SearchGroups => ({
  project: [],
  item: [],
  brand: [],
  photo: [],
  material: [],
})

/**
 * Product-code queries (e.g. "GC1211MWP", "BTE0864", "DT-1200") are single
 * ASCII alphanumeric/hyphen/underscore tokens of length >= 4 containing both
 * letters and digits. Skipping the vector embedding branch for these prevents
 * semantic similarity from padding exact code lookups with unrelated items.
 */
export function isProductCodeQuery(q: string): boolean {
  const trimmed = q.trim()
  if (trimmed.length < 4 || /\s/.test(trimmed)) return false
  return /^[A-Za-z0-9][A-Za-z0-9_-]{3,}$/.test(trimmed) && /[A-Za-z]/.test(trimmed) && /[0-9]/.test(trimmed)
}

export function hrefFor(entityType: EntityType, slug: string | null, entityId: string): string {
  switch (entityType) {
    case 'project':
      return `/projects/${slug}`
    case 'item':
      return `/items/${slug}`
    case 'brand':
      return `/brands/${slug}`
    case 'photo':
      return `/photos/${entityId}` // photos have no slug — routed by id
    case 'material':
      return slug ? `/materials?material=${encodeURIComponent(slug)}` : '/materials'
  }
}

type RpcRow = {
  entity_type: EntityType
  entity_id: string
  slug: string | null
  title: string
  image_url: string | null
  score: number
}

export function groupHits(rows: RpcRow[]): SearchGroups {
  const groups = emptyGroups()
  for (const r of rows) {
    groups[r.entity_type].push({
      entityType: r.entity_type,
      entityId: r.entity_id,
      slug: r.slug,
      title: r.title,
      imageUrl: r.image_url,
      href: hrefFor(r.entity_type, r.slug, r.entity_id),
    })
  }
  return groups
}

export async function hybridSearch(q: string): Promise<SearchGroups> {
  const query = q.trim()
  if (!query) return emptyGroups()

  // Product-code lookups bypass vector similarity so only exact/keyword hits return.
  const embedding = isProductCodeQuery(query) ? null : await embedText(query)
  // Generated Args type marks query_embedding as `string` (optional) — it doesn't
  // express that the underlying vector param accepts SQL NULL. Cast narrowly;
  // the RPC itself treats a null query_embedding as "skip the vector branch".
  const { data, error } = await supabase.rpc('hybrid_search', {
    query_text: query,
    query_embedding: embedding ? JSON.stringify(embedding) : null,
    match_limit: 24,
  } as unknown as { query_text: string; query_embedding?: string; match_limit?: number })

  if (error) {
    console.error('[search] hybrid_search rpc failed', error)
    return emptyGroups()
  }
  return groupHits((data ?? []) as unknown as RpcRow[])
}
