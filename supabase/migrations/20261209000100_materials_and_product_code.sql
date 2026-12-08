-- Materials entity (materials + item_materials), item product_code field,
-- material categories, search_index/search_source/hybrid_search updates.
-- Additive & idempotent.

-- 1. Item product_code column ----------------------------------------------
alter table public.items add column if not exists product_code text;
create index if not exists idx_items_product_code_lower
  on public.items (lower(btrim(product_code)))
  where product_code is not null and btrim(product_code) <> '';

-- 2. Categories: allow 'material' type and scope uniqueness to (type, name) -
alter table public.categories drop constraint if exists categories_type_check;
alter table public.categories add constraint categories_type_check
  check (type = any (array['project'::public.tag_type, 'item'::public.tag_type, 'material'::public.tag_type]));

alter table public.categories drop constraint if exists tags_name_key;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'categories_type_name_key'
      and conrelid = 'public.categories'::regclass
  ) then
    alter table public.categories add constraint categories_type_name_key unique (type, name);
  end if;
end $$;

insert into public.categories (name, type) values
  ('패브릭', 'material'),
  ('인조가죽', 'material'),
  ('천연가죽', 'material'),
  ('라미네이트', 'material'),
  ('무늬목', 'material'),
  ('플라스틱', 'material'),
  ('유리, 대리석', 'material'),
  ('기타', 'material')
on conflict (type, name) do nothing;

-- 3. Materials & item_materials tables -------------------------------------
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text,
  slug text not null unique,
  category_id uuid references public.categories(id) on delete set null,
  image_url text,
  description text,
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  "order" integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_materials_category_id on public.materials (category_id);
create index if not exists idx_materials_status on public.materials (status);
create index if not exists idx_materials_order on public.materials ("order", name);

drop trigger if exists update_materials_updated_at on public.materials;
create trigger update_materials_updated_at
  before update on public.materials
  for each row execute function public.update_updated_at_column();

create table if not exists public.item_materials (
  item_id uuid not null references public.items(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, material_id)
);

create index if not exists idx_item_materials_material_id on public.item_materials (material_id);
create index if not exists idx_item_materials_item_id on public.item_materials (item_id);

-- 4. RLS & Grants ----------------------------------------------------------
alter table public.materials enable row level security;
alter table public.item_materials enable row level security;

drop policy if exists "materials_select_public" on public.materials;
create policy "materials_select_public" on public.materials
  for select using (status = 'visible');

drop policy if exists "materials_select_staff" on public.materials;
create policy "materials_select_staff" on public.materials
  for select to authenticated using (public.has_role('content_manager'));

drop policy if exists "materials_write_staff" on public.materials;
create policy "materials_write_staff" on public.materials
  for all to authenticated
  using (public.has_role('content_manager'))
  with check (public.has_role('content_manager'));

drop policy if exists "item_materials_select_public" on public.item_materials;
create policy "item_materials_select_public" on public.item_materials
  for select using (true);

drop policy if exists "item_materials_write_staff" on public.item_materials;
create policy "item_materials_write_staff" on public.item_materials
  for all to authenticated
  using (public.has_role('content_manager'))
  with check (public.has_role('content_manager'));

grant select on public.materials, public.item_materials to anon, authenticated;
grant insert, update, delete on public.materials, public.item_materials to authenticated;
grant all on public.materials, public.item_materials to service_role;

-- 5. Search index + search_source + hybrid_search --------------------------
alter table public.search_index drop constraint if exists search_index_entity_type_check;
alter table public.search_index add constraint search_index_entity_type_check
  check (entity_type in ('project', 'item', 'photo', 'brand', 'material'));

create or replace view public.search_source as
  select
    'project'::text as entity_type,
    p.id as entity_id,
    p.slug,
    p.title,
    concat_ws(' ',
      p.title, p.description, p.location, p.client,
      (select string_agg(distinct c.name, ' ')
         from public.project_categories pc
         join public.categories c on c.id = pc.category_id
        where pc.project_id = p.id),
      (select string_agg(distinct i.name, ' ')
         from (
           select item_id from public.project_items where project_id = p.id
           union
           select ph_i.item_id
             from public.project_photos pp
             join public.photo_items ph_i on ph_i.photo_id = pp.photo_id
            where pp.project_id = p.id
         ) links
         join public.items i on i.id = links.item_id)
    ) as body,
    (select ph.image_url
       from public.project_photos pp
       join public.photos ph on ph.id = pp.photo_id
      where pp.project_id = p.id
      order by pp.is_main desc nulls last, pp."order" asc nulls last
      limit 1) as image_url
  from public.projects p
  where p.status = 'published'

  union all
  select
    'item'::text, i.id, i.slug, i.name,
    concat_ws(' ',
      i.product_code, i.name, i.description, b.name_ko, b.name_en,
      (select string_agg(distinct c.name, ' ')
         from public.item_categories ic
         join public.categories c on c.id = ic.category_id
        where ic.item_id = i.id),
      (select string_agg(distinct concat_ws(' ', m.code, m.name), ' ')
         from public.item_materials im
         join public.materials m on m.id = im.material_id
        where im.item_id = i.id and m.status = 'visible')
    ),
    (select ph.image_url
       from public.photo_items pit
       join public.photos ph on ph.id = pit.photo_id
      where pit.item_id = i.id
      order by pit.is_main desc nulls last, pit."order" asc nulls last
      limit 1)
  from public.items i
  left join public.brands b on b.id = i.brand_id
  where i.status <> 'hidden'

  union all
  select
    'brand'::text, b.id, b.slug, b.name_ko,
    concat_ws(' ', b.name_ko, b.name_en, b.description),
    coalesce(b.cover_image_url, b.logo_image_url)
  from public.brands b

  union all
  select
    'photo'::text, ph.id, null::text, coalesce(ph.title, ph.alt_text, ''),
    concat_ws(' ',
      ph.title, ph.alt_text, ph.description, ph.ai_caption,
      (select string_agg(distinct pr.title, ' ')
         from public.project_photos pp
         join public.projects pr on pr.id = pp.project_id
        where pp.photo_id = ph.id and pr.status = 'published'),
      (select string_agg(distinct it.name, ' ')
         from public.photo_items pit
         join public.items it on it.id = pit.item_id
        where pit.photo_id = ph.id)
    ),
    ph.image_url
  from public.photos ph
  where exists (
    select 1 from public.project_photos pp
    join public.projects pr on pr.id = pp.project_id
    where pp.photo_id = ph.id and pr.status = 'published'
  )

  union all
  select
    'material'::text,
    m.id,
    m.slug,
    case
      when m.code is not null and btrim(m.code) <> '' and lower(btrim(m.code)) <> lower(btrim(m.name))
        then btrim(m.code) || ' · ' || btrim(m.name)
      else m.name
    end,
    concat_ws(' ',
      m.code, m.name, m.description, c.name,
      (select string_agg(distinct concat_ws(' ', i.product_code, i.name), ' ')
         from public.item_materials im
         join public.items i on i.id = im.item_id
        where im.material_id = m.id and i.status <> 'hidden')
    ),
    m.image_url
  from public.materials m
  left join public.categories c on c.id = m.category_id
  where m.status = 'visible';

revoke all on public.search_source from anon, authenticated;
grant select on public.search_source to service_role;

-- Exact product-code match takes priority: when query_text matches any visible
-- item's product_code (case-insensitive), return ONLY those exact item(s) with
-- no vector/trigram fan-out. Otherwise run the standard trigram + vector RRF.
create or replace function public.hybrid_search(
  query_text text,
  query_embedding extensions.vector(1536) default null,
  match_limit int default 24
)
returns table (
  entity_type text,
  entity_id uuid,
  slug text,
  title text,
  image_url text,
  score double precision
)
language sql
stable
set search_path = public, extensions
as $$
  with exact_code as (
    select
      'item'::text as entity_type,
      i.id as entity_id,
      i.slug,
      i.name as title,
      (select ph.image_url
         from public.photo_items pit
         join public.photos ph on ph.id = pit.photo_id
        where pit.item_id = i.id
        order by pit.is_main desc nulls last, pit."order" asc nulls last
        limit 1) as image_url,
      1.0::double precision as score
    from public.items i
    where btrim(query_text) <> ''
      and i.status <> 'hidden'
      and i.product_code is not null
      and lower(btrim(i.product_code)) = lower(btrim(query_text))
    order by i.name asc
    limit match_limit
  ),
  kw as (
    select
      si.id,
      row_number() over (
        order by
          (case when si.title ilike '%' || query_text || '%' then 0 else 1 end),
          similarity(si.title || ' ' || si.body, query_text) desc,
          si.updated_at desc
      )::int as rank
    from public.search_index si
    where not exists (select 1 from exact_code)
      and query_text <> ''
      and (si.title || ' ' || si.body) ilike '%' || query_text || '%'
  ),
  vec as (
    select
      si.id,
      row_number() over (order by si.embedding <=> query_embedding)::int as rank
    from public.search_index si
    where not exists (select 1 from exact_code)
      and query_embedding is not null
      and si.embedding is not null
  ),
  hybrid as (
    select
      si.entity_type,
      si.entity_id,
      si.slug,
      si.title,
      si.image_url,
      coalesce(1.0 / (60 + kw.rank), 0.0) + coalesce(1.0 / (60 + vec.rank), 0.0) as score
    from public.search_index si
    left join kw on kw.id = si.id
    left join vec on vec.id = si.id
    where not exists (select 1 from exact_code)
      and (kw.id is not null or vec.id is not null)
    order by score desc
    limit match_limit
  )
  select * from exact_code
  union all
  select * from hybrid;
$$;

grant execute on function public.hybrid_search(text, extensions.vector, int) to anon, authenticated;
