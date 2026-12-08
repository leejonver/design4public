import { supabase } from "./supabase/public";
import { dedupeById, unionById } from "./relations";
import type {
  BrandDetail,
  BrandSummary,
  Category,
  HomeData,
  ItemDetail,
  ItemSummary,
  MaterialSummary,
  PhotoDetail,
  PhotoFeedItem,
  PhotoLite,
  ProjectDetail,
  ProjectSummary,
} from "./types";

/* ============================================================
   Raw row helpers (the embedded shapes PostgREST returns)
   ============================================================ */
type RawPhoto = {
  id: string;
  image_url: string;
  alt_text: string | null;
  title: string | null;
  photo_items?: Raw[] | null;
};
type RawProjectPhoto = { is_main: boolean | null; order: number | null; photos: RawPhoto | null };
type RawPhotoItem = { is_main: boolean | null; order: number | null; photos: { image_url: string } | null };
type RawCategoryJoin = { categories: { id?: string; name: string } | null };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- dynamic PostgREST join shapes (see lib/dto.ts Row)
type Raw = Record<string, any>;

/* Next can hand a route param through still percent-encoded (non-ASCII slugs).
   Decode defensively so the DB lookup matches the stored slug. */
function safeDecodeSlug(slug: string): string {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

const ord = (n: number | null | undefined) => (n == null ? Number.MAX_SAFE_INTEGER : n);
const byOrder = <T extends { order: number | null }>(a: T, b: T) => ord(a.order) - ord(b.order);

function coverFrom(rows: RawProjectPhoto[] | null | undefined): string | null {
  if (!rows?.length) return null;
  const sorted = [...rows].sort(byOrder);
  const main = sorted.find((r) => r.is_main && r.photos?.image_url);
  return (main ?? sorted.find((r) => r.photos?.image_url))?.photos?.image_url ?? null;
}

function galleryFrom(rows: RawProjectPhoto[] | null | undefined): PhotoLite[] {
  if (!rows?.length) return [];
  return [...rows]
    .sort(byOrder)
    .filter((r) => r.photos?.image_url)
    .map((r) => {
      const photoItems: ItemSummary[] = dedupeById(
        (r.photos!.photo_items ?? [])
          .map((pi: Raw) => pi.items)
          .filter((it: Raw) => it && it.status !== "hidden")
          .map(normalizeItemSummary),
      );
      return {
        id: r.photos!.id,
        url: r.photos!.image_url,
        alt: r.photos!.alt_text,
        title: r.photos!.title,
        ...(r.photos!.photo_items !== undefined ? { items: photoItems } : {}),
      };
    });
}

function itemImageFrom(rows: RawPhotoItem[] | null | undefined): string | null {
  if (!rows?.length) return null;
  const sorted = [...rows].sort(byOrder);
  const main = sorted.find((r) => r.is_main && r.photos?.image_url);
  return (main ?? sorted.find((r) => r.photos?.image_url))?.photos?.image_url ?? null;
}

function categoryNames(rows: RawCategoryJoin[] | null | undefined): string[] {
  return (rows ?? []).map((r) => r.categories?.name).filter((n): n is string => Boolean(n));
}

function normalizeProjectSummary(p: Raw): ProjectSummary {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description ?? null,
    year: p.year ?? null,
    area: p.area ?? null,
    location: p.location ?? null,
    client: p.client ?? null,
    inquiryUrl: p.inquiry_url ?? null,
    coverImage: coverFrom(p.project_photos),
    categories: categoryNames(p.project_categories),
    imageCount: (p.project_photos ?? []).length,
    updatedAt: p.updated_at,
  };
}

function normalizeItemSummary(it: Raw): ItemSummary {
  return {
    id: it.id,
    slug: it.slug,
    name: it.name,
    productCode: it.product_code ?? null,
    description: it.description ?? null,
    naraUrl: it.nara_url ?? null,
    image: itemImageFrom(it.photo_items),
    brandName: it.brands?.name_ko ?? null,
    brandNameEn: it.brands?.name_en ?? null,
    brandSlug: it.brands?.slug ?? null,
    categories: categoryNames(it.item_categories),
    updatedAt: it.updated_at,
  };
}

function normalizeMaterialSummary(m: Raw): MaterialSummary {
  const items: ItemSummary[] = dedupeById(
    (m.item_materials ?? [])
      .map((im: Raw) => im.items)
      .filter((it: Raw) => it && it.status !== "hidden")
      .map(normalizeItemSummary),
  );
  return {
    id: m.id,
    slug: m.slug,
    name: m.name,
    code: m.code ?? null,
    categoryId: m.category_id ?? null,
    categoryName: m.categories?.name ?? null,
    imageUrl: m.image_url ?? null,
    description: m.description ?? null,
    order: m.order ?? 0,
    items,
    createdAt: m.created_at,
    updatedAt: m.updated_at,
  };
}

function normalizeBrandSummary(b: Raw): BrandSummary {
  return {
    id: b.id,
    slug: b.slug,
    nameKo: b.name_ko,
    nameEn: b.name_en ?? null,
    description: b.description ?? null,
    logo: b.logo_image_url ?? null,
    cover: b.cover_image_url ?? null,
    website: b.website_url ?? null,
    itemCount: (b.items ?? []).length,
    projectCount: 0,
    updatedAt: b.updated_at,
  };
}

/* ============================================================
   Select fragments
   ============================================================ */
const PROJECT_SUMMARY_SELECT = `
  id,slug,title,description,year,area,location,client,inquiry_url,status,updated_at,
  project_photos(is_main,order,photos(id,image_url,alt_text,title)),
  project_categories(categories(id,name))
`;

const ITEM_SUMMARY_SELECT = `
  id,slug,name,product_code,description,nara_url,status,brand_id,updated_at,
  brands(name_ko,name_en,slug),
  photo_items(is_main,order,photos(id,image_url,alt_text,title)),
  item_categories(categories(id,name))
`;

const MATERIAL_SUMMARY_SELECT = `
  id,slug,name,code,category_id,image_url,description,status,order,created_at,updated_at,
  categories(id,name),
  item_materials(items(${ITEM_SUMMARY_SELECT}))
`;

const PHOTO_FEED_SELECT = `
  id,image_url,alt_text,title,description,created_at,updated_at,
  project_photos(order,projects(id,slug,title,year,location,status,project_categories(categories(name))))
`;

/* Project detail select: like the summary, but project photos also carry the
   items tagged on them (derived project→photo→item model). galleryFrom/coverFrom
   ignore the extra nested photo_items. */
const PROJECT_DETAIL_SELECT = `
  id,slug,title,description,year,area,location,client,inquiry_url,status,updated_at,
  project_photos(is_main,order,photos(id,image_url,alt_text,title,photo_items(items(${ITEM_SUMMARY_SELECT})))),
  project_categories(categories(id,name))
`;

/* ============================================================
   Projects
   ============================================================ */
export type ProjectFilters = { q?: string; category?: string; year?: string };

export async function fetchProjects(filters: ProjectFilters = {}): Promise<ProjectSummary[]> {
  const { data, error } = await supabase
    .from("projects")
    .select(PROJECT_SUMMARY_SELECT)
    .eq("status", "published")
    .order("year", { ascending: false, nullsFirst: false })
    .order("title", { ascending: true });
  if (error) throw error;

  let projects = (data ?? []).map(normalizeProjectSummary);

  if (filters.q) {
    const k = filters.q.toLowerCase();
    projects = projects.filter((p) =>
      [p.title, p.description, p.location, p.client, ...p.categories].join(" ").toLowerCase().includes(k)
    );
  }
  if (filters.category && filters.category !== "All") {
    projects = projects.filter((p) => p.categories.includes(filters.category!));
  }
  if (filters.year) {
    projects = projects.filter((p) => String(p.year) === filters.year);
  }
  return projects;
}

export async function fetchProjectBySlug(slug: string): Promise<ProjectDetail | null> {
  slug = safeDecodeSlug(slug);
  const { data, error } = await supabase
    .from("projects")
    .select(
      `${PROJECT_DETAIL_SELECT},
       project_items(items(${ITEM_SUMMARY_SELECT}))`
    )
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const summary = normalizeProjectSummary(data);

  // Direct links (legacy project_items) ∪ derived links (this project's photos'
  // tagged items). Union keeps direct first, dedupes by id — no regression while
  // content is being retagged (spec §7-1 stage 2).
  const direct: ItemSummary[] = ((data as Raw).project_items ?? [])
    .map((pi: Raw) => pi.items)
    .filter(Boolean)
    .map(normalizeItemSummary);
  const derived: ItemSummary[] = ((data as Raw).project_photos ?? [])
    .flatMap((pp: Raw) => pp.photos?.photo_items ?? [])
    .map((pi: Raw) => pi.items)
    .filter((it: Raw) => it && it.status !== "hidden")
    .map(normalizeItemSummary);
  const items = unionById(direct, derived);

  return { ...summary, gallery: galleryFrom((data as Raw).project_photos), items };
}

/* ============================================================
   Items
   ============================================================ */
export type ItemFilters = { q?: string; category?: string; brand?: string };

export async function fetchItems(filters: ItemFilters = {}): Promise<ItemSummary[]> {
  const { data, error } = await supabase
    .from("items")
    .select(ITEM_SUMMARY_SELECT)
    .neq("status", "hidden")
    .order("name", { ascending: true });
  if (error) throw error;

  let items = (data ?? []).map(normalizeItemSummary);

  if (filters.q) {
    const k = filters.q.toLowerCase();
    items = items.filter((i) =>
      [i.productCode, i.name, i.description, i.brandName, i.brandNameEn, ...i.categories]
        .join(" ")
        .toLowerCase()
        .includes(k)
    );
  }
  if (filters.category && filters.category !== "All") {
    items = items.filter((i) => i.categories.includes(filters.category!));
  }
  if (filters.brand) {
    items = items.filter((i) => i.brandSlug === filters.brand);
  }
  return items;
}

export async function fetchItemBySlug(slug: string): Promise<ItemDetail | null> {
  slug = safeDecodeSlug(slug);
  const { data, error } = await supabase
    .from("items")
    .select(
      `id,slug,name,product_code,description,nara_url,status,brand_id,
       brands(id,slug,name_ko,name_en,description,logo_image_url,cover_image_url,website_url),
       photo_items(is_main,order,photos(id,image_url,alt_text,title,project_photos(projects(${PROJECT_SUMMARY_SELECT})))),
       item_categories(categories(id,name)),
       item_materials(materials(id,slug,name,code,category_id,image_url,description,status,order,created_at,updated_at,categories(id,name))),
       project_items(projects(${PROJECT_SUMMARY_SELECT}))`
    )
    .eq("slug", slug)
    .neq("status", "hidden")
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const summary = normalizeItemSummary(data);
  const gallery: PhotoLite[] = [...((data as Raw).photo_items ?? [])]
    .sort((a: Raw, b: Raw) => Number(!!b.is_main) - Number(!!a.is_main) || ord(a.order) - ord(b.order))
    .filter((r: Raw) => r.photos?.image_url)
    .map((r: Raw) => ({ id: r.photos.id, url: r.photos.image_url, alt: r.photos.alt_text, title: r.photos.title }));

  const brandRaw = (data as Raw).brands;
  const brand: BrandSummary | null = brandRaw ? { ...normalizeBrandSummary({ ...brandRaw, items: [] }) } : null;

  const directProjects: ProjectSummary[] = ((data as Raw).project_items ?? [])
    .map((pi: Raw) => pi.projects)
    .filter((p: Raw) => p && p.status === "published")
    .map(normalizeProjectSummary);
  const derivedProjects: ProjectSummary[] = ((data as Raw).photo_items ?? [])
    .flatMap((pi: Raw) => pi.photos?.project_photos ?? [])
    .map((pp: Raw) => pp.projects)
    .filter((p: Raw) => p && p.status === "published")
    .map(normalizeProjectSummary);
  const projects = unionById(directProjects, derivedProjects);

  const materials: MaterialSummary[] = ((data as Raw).item_materials ?? [])
    .map((im: Raw) => im.materials)
    .filter((m: Raw) => m && m.status === "visible")
    .map(normalizeMaterialSummary);

  return { ...summary, gallery, brand, projects, materials };
}

/* ============================================================
   Brands
   ============================================================ */
export async function fetchBrands(): Promise<BrandSummary[]> {
  const { data, error } = await supabase
    .from("brands")
    .select(
      `id,slug,name_ko,name_en,description,logo_image_url,cover_image_url,website_url,status,updated_at,items(id)`
    )
    .order("name_ko", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(normalizeBrandSummary);
}

export async function fetchBrandBySlug(slug: string): Promise<BrandDetail | null> {
  slug = safeDecodeSlug(slug);
  const { data, error } = await supabase
    .from("brands")
    .select(
      `id,slug,name_ko,name_en,description,logo_image_url,cover_image_url,website_url,updated_at,
       items(${ITEM_SUMMARY_SELECT},
         derived_pi:photo_items(photos(project_photos(projects(${PROJECT_SUMMARY_SELECT})))),
         project_items(projects(${PROJECT_SUMMARY_SELECT})))`
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const rawItems = (data as Raw).items ?? [];
  const items = rawItems.map(normalizeItemSummary);

  // Direct links (legacy project_items) ∪ derived links (each item's photos'
  // tagged projects) across this brand's items, published-only, deduped by id.
  const directProjects: ProjectSummary[] = rawItems
    .flatMap((it: Raw) => it.project_items ?? [])
    .map((pi: Raw) => pi.projects)
    .filter((p: Raw) => p && p.status === "published")
    .map(normalizeProjectSummary);
  const derivedProjects: ProjectSummary[] = rawItems
    .flatMap((it: Raw) => it.derived_pi ?? [])
    .flatMap((pi: Raw) => pi.photos?.project_photos ?? [])
    .map((pp: Raw) => pp.projects)
    .filter((p: Raw) => p && p.status === "published")
    .map(normalizeProjectSummary);
  const projects = unionById(directProjects, derivedProjects).sort((a, b) => ord(b.year) - ord(a.year));

  const summary = normalizeBrandSummary({ ...data, items: rawItems });
  return { ...summary, itemCount: items.length, projectCount: projects.length, items, projects };
}

/* ============================================================
   Photos
   ============================================================ */
function normalizePhotoFeed(row: Raw): PhotoFeedItem {
  const proj = row.project_photos?.[0]?.projects ?? null;
  return {
    id: row.id,
    url: row.image_url,
    alt: row.alt_text ?? null,
    title: row.title ?? null,
    description: row.description ?? null,
    projectId: proj?.id ?? null,
    projectSlug: proj?.slug ?? null,
    projectTitle: proj?.title ?? null,
    projectCategories: categoryNames(proj?.project_categories),
    year: proj?.year ?? null,
    location: proj?.location ?? null,
    updatedAt: row.updated_at,
  };
}

export async function fetchPhotosPage(
  page: number,
  pageSize: number,
): Promise<{ photos: PhotoFeedItem[]; total: number }> {
  const safePage = Math.max(1, Math.trunc(page) || 1);
  const safePageSize = Math.max(1, Math.trunc(pageSize) || 1);
  const from = (safePage - 1) * safePageSize;
  const { data, error, count } = await supabase
    .from("photos")
    .select(PHOTO_FEED_SELECT, { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + safePageSize - 1);
  if (error) throw error;
  return { photos: (data ?? []).map(normalizePhotoFeed), total: count ?? 0 };
}

export async function fetchAllPhotos(): Promise<PhotoFeedItem[]> {
  const batchSize = 1000;
  const first = await fetchPhotosPage(1, batchSize);
  const photos = [...first.photos];
  for (let page = 2; photos.length < first.total; page += 1) {
    const batch = await fetchPhotosPage(page, batchSize);
    if (batch.photos.length === 0) break;
    photos.push(...batch.photos);
  }
  return photos;
}

export async function fetchPhotoById(id: string): Promise<PhotoDetail | null> {
  const { data, error } = await supabase
    .from("photos")
    .select(
      `id,image_url,alt_text,title,description,created_at,updated_at,
       project_photos(order,projects(id,slug,title,year,location,status,project_categories(categories(name)))),
       tagged:photo_items(is_main,order,items(${ITEM_SUMMARY_SELECT}))`
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const publishedLink = ((data as Raw).project_photos ?? []).find(
    (pp: Raw) => pp.projects?.status === "published"
  );
  const tagged = [...((data as Raw).tagged ?? [])];
  if (!publishedLink && tagged.length === 0) return null;

  const feed = normalizePhotoFeed({ ...data, project_photos: publishedLink ? [publishedLink] : [] });
  const items: ItemSummary[] = tagged
    .sort((a: Raw, b: Raw) => Number(!!b.is_main) - Number(!!a.is_main) || ord(a.order) - ord(b.order))
    .map((r: Raw) => r.items)
    .filter(Boolean)
    .map(normalizeItemSummary);

  return { ...feed, items };
}

/* ============================================================
   Materials
   ============================================================ */
export async function fetchMaterials(): Promise<MaterialSummary[]> {
  const { data, error } = await supabase
    .from("materials")
    .select(MATERIAL_SUMMARY_SELECT)
    .eq("status", "visible")
    .order("order", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(normalizeMaterialSummary);
}

/* ============================================================
   Categories / home
   ============================================================ */
export async function fetchCategories(type: "project" | "item" | "material"): Promise<Category[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("id,name,type")
    .eq("type", type)
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((c) => ({ id: c.id, name: c.name }));
}

/* Home is curated from the admin config tables:
   - site_settings.featured_project_id → the hero project
   - site_settings.featured_image_url → dedicated hero photo (replaces the gallery slideshow)
   - home_featured(entity_type, entity_id, order) → the project/item/brand showcase rows */
async function fetchSiteSettings(): Promise<{
  featured_project_id: string | null;
  featured_image_url: string | null;
} | null> {
  const { data } = await supabase
    .from("site_settings")
    .select("featured_project_id,featured_image_url")
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

async function fetchHomeFeatured(): Promise<{
  projectIds: string[];
  itemIds: string[];
  brandIds: string[];
}> {
  const { data } = await supabase
    .from("home_featured")
    .select("entity_type,entity_id,order")
    .order("order", { ascending: true });
  const rows = data ?? [];
  const ids = (type: string) => rows.filter((r) => r.entity_type === type).map((r) => r.entity_id);
  return { projectIds: ids("project"), itemIds: ids("item"), brandIds: ids("brand") };
}

export async function fetchHomeData(): Promise<HomeData> {
  const [projects, items, brands, settings, featuredList] = await Promise.all([
    fetchProjects(),
    fetchItems(),
    fetchBrands(),
    fetchSiteSettings(),
    fetchHomeFeatured(),
  ]);

  // Featured hero: configured project if set, else the richest gallery as a fallback.
  const featuredId = settings?.featured_project_id ?? null;
  let featuredSlug = featuredId ? projects.find((p) => p.id === featuredId)?.slug : undefined;
  if (!featuredSlug) {
    featuredSlug = [...projects].sort((a, b) => b.imageCount - a.imageCount)[0]?.slug;
  }
  const featured = featuredSlug ? await fetchProjectBySlug(featuredSlug) : null;

  const pick = <T extends { id: string }>(arr: T[], ids: string[]): T[] =>
    ids.map((id) => arr.find((x) => x.id === id)).filter((x): x is T => Boolean(x));

  // Curated projects (ordered) → fall back to recent published; never duplicate the hero.
  const curatedProjects = pick(projects, featuredList.projectIds).filter((p) => p.id !== featured?.id);
  const homeProjects = (
    curatedProjects.length ? curatedProjects : projects.filter((p) => p.id !== featured?.id)
  ).slice(0, 6);

  // Curated items (ordered) → fall back to items that have a photo first.
  const curatedItems = pick(items, featuredList.itemIds);
  const homeItems = (
    curatedItems.length ? curatedItems : [...items].sort((a, b) => Number(!!b.image) - Number(!!a.image))
  ).slice(0, 8);

  // Home ordering puts selected partners first without omitting newly added brands.
  const curatedBrands = pick(brands, featuredList.brandIds);
  const homeBrands = unionById(curatedBrands, brands);

  return {
    featured,
    projects: homeProjects,
    items: homeItems,
    brands: homeBrands,
    heroImage: settings?.featured_image_url ?? null,
  };
}

/* Inquiry form payload (consumed by the contact modal + /api/inquiry) */
export type InquiryFormData = {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  project_slug?: string;
  message: string;
};
