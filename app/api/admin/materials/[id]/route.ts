import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { requireUser, requireRole, authErrorResponse } from '@/lib/auth'
import { MATERIAL_SELECT, mapMaterial } from '@/lib/dto'
import { syncMaterialItems } from '@/lib/image-sync'
import { revalidateEntity } from '@/lib/revalidation'
import { reindexEntity, deleteFromIndex } from '@/lib/search/indexer'
import type { TablesUpdate } from '@/lib/database.types'

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    await requireUser()
    const supabase = await createServerSupabase()
    const { data, error } = await supabase
      .from('materials')
      .select(MATERIAL_SELECT)
      .eq('id', id)
      .single()
    if (error || !data) {
      return NextResponse.json({ success: false, error: '마감재를 찾을 수 없습니다.' }, { status: 404 })
    }
    return NextResponse.json({ success: true, data: mapMaterial(data) })
  } catch (error) {
    if (error instanceof Error && error.name === 'AuthError') return authErrorResponse(error)
    console.error('Material GET error:', error)
    return NextResponse.json({ success: false, error: '서버 오류가 발생했습니다.' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    await requireRole('content_manager')
    const supabase = await createServerSupabase()
    const body = await request.json()
    const { name, code, categoryId, imageUrl, description, status, order, itemIds } = body

    const update: TablesUpdate<'materials'> = {}
    if (name !== undefined) {
      const trimmed = String(name).trim()
      if (!trimmed) {
        return NextResponse.json({ success: false, error: '마감재명은 필수입니다.' }, { status: 400 })
      }
      update.name = trimmed
    }
    if (code !== undefined) {
      update.code = typeof code === 'string' && code.trim() ? code.trim() : null
    }
    if (categoryId !== undefined) update.category_id = categoryId || null
    if (imageUrl !== undefined) update.image_url = imageUrl || null
    if (description !== undefined) {
      update.description = typeof description === 'string' && description.trim() ? description.trim() : null
    }
    if (status !== undefined) update.status = status === 'hidden' ? 'hidden' : 'visible'
    if (order !== undefined && Number.isFinite(Number(order))) update.order = Number(order)

    if (Object.keys(update).length > 0) {
      const { error } = await supabase.from('materials').update(update).eq('id', id)
      if (error) throw error
    }
    if (itemIds !== undefined) {
      await syncMaterialItems(supabase, id, itemIds ?? [])
    }

    const { data: full } = await supabase
      .from('materials')
      .select(MATERIAL_SELECT)
      .eq('id', id)
      .single()

    revalidateEntity('material', (full as { slug?: string } | null)?.slug)
    await reindexEntity('material', id)

    return NextResponse.json({
      success: true,
      data: full ? mapMaterial(full) : null,
      message: '마감재가 수정되었습니다.',
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AuthError') return authErrorResponse(error)
    console.error('Material PUT error:', error)
    return NextResponse.json({ success: false, error: '마감재 수정에 실패했습니다.' }, { status: 500 })
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    await requireRole('content_manager')
    const supabase = await createServerSupabase()
    const { data: existing } = await supabase
      .from('materials')
      .select('slug')
      .eq('id', id)
      .maybeSingle()
    const { error } = await supabase.from('materials').delete().eq('id', id)
    if (error) throw error
    revalidateEntity('material', existing?.slug)
    await deleteFromIndex('material', id)
    return NextResponse.json({ success: true, message: '마감재가 삭제되었습니다.' })
  } catch (error) {
    if (error instanceof Error && error.name === 'AuthError') return authErrorResponse(error)
    console.error('Material DELETE error:', error)
    return NextResponse.json({ success: false, error: '마감재 삭제에 실패했습니다.' }, { status: 500 })
  }
}
