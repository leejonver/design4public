import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { requireUser, requireRole, authErrorResponse } from '@/lib/auth'
import { ITEM_SELECT, mapItem } from '@/lib/dto'
import { uniqueSlug } from '@/lib/slug'
import { syncItemPhotos, syncCategories, syncFreeTags, syncItemMaterials } from '@/lib/image-sync'
import { revalidateEntity } from '@/lib/revalidation'
import { reindexEntity } from '@/lib/search/indexer'
import { orIlike } from '@/lib/pg-filter'
import { parseListQuery } from '@/lib/list-query'

export async function GET(request: NextRequest) {
  try {
    await requireUser()
    const supabase = await createServerSupabase()
    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status')
    const brandId = searchParams.get('brandId')
    const search = searchParams.get('search')
    const idsParam = searchParams.get('ids')
    const ids = idsParam ? idsParam.split(',').map((s) => s.trim()).filter(Boolean) : []
    const { page, limit, offset, sortCol, ascending } = parseListQuery(searchParams, {
      sortable: ['created_at', 'name', 'product_code'],
      defaultSort: 'created_at',
      defaultLimit: ids.length > 0 ? Math.max(ids.length, 50) : 10,
    })

    let query = supabase
      .from('items')
      .select(ITEM_SELECT, { count: 'exact' })
      .order(sortCol, { ascending })

    if (ids.length > 0) query = query.in('id', ids)
    if (status && status !== 'all')
      query = query.eq('status', status as 'available' | 'discontinued' | 'hidden')
    if (brandId) query = query.eq('brand_id', brandId)
    const orFilter = orIlike(['name', 'product_code', 'description'], search ?? '')
    if (orFilter) query = query.or(orFilter)
    query = query.range(offset, offset + limit - 1)

    const { data, error, count } = await query
    if (error) throw error

    return NextResponse.json({
      success: true,
      data: { items: (data ?? []).map(mapItem), total: count || 0, page, limit },
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AuthError') return authErrorResponse(error)
    console.error('Items GET error:', error)
    return NextResponse.json(
      { success: false, error: '아이템 목록을 가져오는데 실패했습니다.' },
      { status: 500 },
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireRole('content_manager')
    const supabase = await createServerSupabase()
    const body = await request.json()
    const { name, productCode, description, mallUrl, brandId, images, categories, tags, materialIds, status } = body

    if (!name) {
      return NextResponse.json({ success: false, error: '아이템 이름은 필수입니다.' }, { status: 400 })
    }

    const slug = await uniqueSlug(name, async (s) => {
      const { data } = await supabase.from('items').select('id').eq('slug', s).maybeSingle()
      return !!data
    })

    const normalizedCode = typeof productCode === 'string' && productCode.trim() ? productCode.trim() : null

    const { data: item, error } = await supabase
      .from('items')
      .insert({
        name,
        product_code: normalizedCode,
        description: description ?? null,
        brand_id: brandId ?? null,
        nara_url: mallUrl ?? null,
        slug,
        status: status || 'available',
      })
      .select('id')
      .single()
    if (error) throw error

    await syncItemPhotos(supabase, item.id, images ?? [])
    await syncCategories(supabase, 'item_categories', 'item_id', item.id, categories ?? [])
    await syncFreeTags(supabase, 'item_tags', 'item_id', item.id, tags ?? [])
    if (Array.isArray(materialIds)) {
      await syncItemMaterials(supabase, item.id, materialIds)
    }

    const { data: full } = await supabase
      .from('items')
      .select(ITEM_SELECT)
      .eq('id', item.id)
      .single()

    revalidateEntity('item', slug)
    await reindexEntity('item', item.id)

    return NextResponse.json(
      { success: true, data: full ? mapItem(full) : null, message: '아이템이 생성되었습니다.' },
      { status: 201 },
    )
  } catch (error) {
    if (error instanceof Error && error.name === 'AuthError') return authErrorResponse(error)
    console.error('Items POST error:', error)
    return NextResponse.json({ success: false, error: '아이템 생성에 실패했습니다.' }, { status: 500 })
  }
}
