import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { requireRole, authErrorResponse } from '@/lib/auth'

const PASSWORD_RE = /^(?=.*[a-zA-Z])(?=.*\d).{8,}$/

function friendlyMailError(err: { message?: string; status?: number } | null): {
  status: number
  message: string
} {
  const msg = (err?.message ?? '').toLowerCase()
  if (err?.status === 429 || msg.includes('rate limit') || msg.includes('over_email_send_rate_limit')) {
    return {
      status: 429,
      message:
        'Supabase 메일 발송 한도를 초과했습니다. 잠시 후 다시 시도하거나 "링크 직접 발급" 탭을 이용해 주세요.',
    }
  }
  if (msg.includes('redirect')) {
    return {
      status: 500,
      message: 'Supabase Auth Redirect URL 설정을 확인해 주세요. (/admin/reset-password 허용 필요)',
    }
  }
  return { status: 500, message: '비밀번호 재설정 메일 발송에 실패했습니다.' }
}

/**
 * Master-only password reset endpoint for a manager account.
 * - mode: 'email' (default) — sends a Supabase Auth recovery email directly to
 *   the manager via Supabase's configured mailer, landing at /admin/reset-password.
 * - mode: 'link' — generates a one-time Supabase recovery link for manual sharing
 *   (useful if Supabase email rate-limit is reached).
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
    const mode =
      body.mode === 'password' ? 'password' : body.mode === 'link' ? 'link' : 'email'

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

    if (mode === 'email') {
      const { error: mailErr } = await supabaseAdmin.auth.resetPasswordForEmail(profile.email, {
        redirectTo,
      })
      if (mailErr) {
        console.error('Reset password resetPasswordForEmail error:', mailErr)
        const mapped = friendlyMailError(mailErr)
        return NextResponse.json(
          { success: false, error: mapped.message },
          { status: mapped.status },
        )
      }
      return NextResponse.json({
        success: true,
        data: { email: profile.email, mode: 'email' },
        message: `"${profile.email}"로 비밀번호 재설정 메일을 발송했습니다.`,
      })
    }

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
      data: { actionLink, email: profile.email, mode: 'link' },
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
