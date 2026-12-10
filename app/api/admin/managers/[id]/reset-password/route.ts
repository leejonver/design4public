import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { requireRole, authErrorResponse } from '@/lib/auth'

const PASSWORD_RE = /^(?=.*[a-zA-Z])(?=.*\d).{8,}$/

/**
 * Master-only password reset endpoint for a manager account.
 * - mode: 'link' (default) — generates a one-time Supabase recovery link pointing
 *   to /admin/reset-password so the master can copy & deliver it directly even if
 *   SMTP is rate-limited.
 * - mode: 'password' — immediately sets a new password (min 8 chars, letters + digits).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    await requireRole('master')
    const body = await request.json().catch(() => ({}))
    const mode = body.mode === 'password' ? 'password' : 'link'

    const { data: profile, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('id, email, status')
      .eq('id', id)
      .single()

    if (profileErr || !profile) {
      return NextResponse.json(
        { success: false, error: '관리자를 찾을 수 없습니다.' },
        { status: 404 },
      )
    }

    if (mode === 'password') {
      const password = typeof body.password === 'string' ? body.password : ''
      if (!PASSWORD_RE.test(password)) {
        return NextResponse.json(
          { success: false, error: '비밀번호는 영문과 숫자를 포함해 8자 이상이어야 합니다.' },
          { status: 400 },
        )
      }
      const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(id, {
        password,
      })
      if (updateErr) {
        console.error('Reset password updateUserById error:', updateErr)
        return NextResponse.json(
          { success: false, error: '비밀번호 변경에 실패했습니다.' },
          { status: 500 },
        )
      }
      return NextResponse.json({
        success: true,
        message: '비밀번호가 변경되었습니다.',
      })
    }

    const redirectTo = `${new URL(request.url).origin}/admin/reset-password`
    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: profile.email,
      options: { redirectTo },
    })
    const actionLink = linkData?.properties?.action_link
    if (linkErr || !actionLink) {
      console.error('Reset password generateLink error:', linkErr)
      return NextResponse.json(
        { success: false, error: '비밀번호 재설정 링크 생성에 실패했습니다.' },
        { status: 500 },
      )
    }

    return NextResponse.json({
      success: true,
      data: { actionLink, email: profile.email },
      message: '비밀번호 재설정 링크가 생성되었습니다.',
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AuthError') return authErrorResponse(error)
    console.error('Manager reset-password POST error:', error)
    return NextResponse.json(
      { success: false, error: '비밀번호 초기화 처리 중 오류가 발생했습니다.' },
      { status: 500 },
    )
  }
}
