import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { requireUser, requireRole, authErrorResponse } from '@/lib/auth'
import { MATERIAL_SELECT, mapMaterial } from '@/lib/dto'
import { uniqueSlug } from '@/lib/slug'
import { syncMaterialItems } from '@/lib/image-sync'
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
    const categoryId = searchParams.get('categoryId')
    const search = searchParams.get('search')
    const idsParam = searchParams.get('ids')
    const ids = idsParam ? idsParam.split(',').map((s) => s.trim()).filter(Boolean) : []
    const { page, limit, offset, sortCol, ascending } = parseListQuery(searchParams, {
      sortable: ['created_at', 'name', 'code', 'order'],
      defaultSort: 'created_at',
      defaultLimit: ids.length > 0 ? Math.max(ids.length, 50) : 20,
    })

    let query = supabase
      .from('materials')
      .select(MATERIAL_SELECT, { count: 'exact' })
      .order(sortCol, { ascending })

    if (ids.length > 0) query = query.in('id', ids)
    if (status && status !== 'all') query = query.eq('status', status as 'visible' | 'hidden')
    if (categoryId && categoryId !== 'all') query = query.eq('category_id', categoryId)
    const orFilter = orIlike(['name', 'code', 'description'], search ?? '')
    if (orFilter) query = query.or(orFilter)
    query = query.range(offset, offset + limit - 1)

    const { data, error, count } = await query
    if (error) throw error

    return NextResponse.json({
      success: true,
      data: { items: (data ?? []).map(mapMaterial), total: count || 0, page, limit },
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AuthError') return authErrorResponse(error)
    console.error('Materials GET error:', error)
    return NextResponse.json(
      { success: false, error: '마감재 목록을 가져오는데 실패했습니다.' },
      { status: 500 },
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireRole('content_manager')
    const supabase = await createServerSupabase()
    const body = await request.json()
    const { name, code, categoryId, imageUrl, description, status, order, itemIds } = body

    if (!name || !String(name).trim()) {
      return NextResponse.json(
        { success: false, error: '마감재명은 필수입니다.' },
        { status: 400 },
      )
    }

    const trimmedName = String(name).trim()
    const trimmedCode = typeof code === 'string' && code.trim() ? code.trim() : null
    const slugSource = trimmedCode || trimmedName
    const slug = await uniqueSlug(slugSource, async (s) => {
      const { data } = await supabase.from('materials').select('id').eq('slug', s).maybeSingle()
      return !!data
    })

    const { data: material, error } = await supabase
      .from('materials')
      .insert({
        name: trimmedName,
        code: trimmedCode,
        slug,
        category_id: categoryId || null,
        image_url: imageUrl || null,
        description: typeof description === 'string' && description.trim() ? description.trim() : null,
        status: status === 'hidden' ? 'hidden' : 'visible',
        order: Number.isFinite(Number(order)) ? Number(order) : 0,
      })
      .select('id')
      .single()
    if (error) throw error

    if (Array.isArray(itemIds)) {
      await syncMaterialItems(supabase, material.id, itemIds)
    }

    const { data: full } = await supabase
      .from('materials')
      .select(MATERIAL_SELECT)
      .eq('id', material.id)
      .single()

    revalidateEntity('material', slug)
    await reindexEntity('material', material.id)

    return NextResponse.json(
      { success: true, data: full ? mapMaterial(full) : null, message: '마감재가 생성되었습니다.' },
      { status: 201 },
    )
  } catch (error) {
    if (error instanceof Error && error.name === 'AuthError') return authErrorResponse(error)
    console.error('Materials POST error:', error)
    return NextResponse.json(
      { success: false, error: '마감재 생성에 실패했습니다.' },
      { status: 500 },
    )
  }
}
