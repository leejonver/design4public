import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const NEUTRAL_SUCCESS_MESSAGE =
  '등록된 관리자 이메일이라면 비밀번호 재설정 메일이 발송되었습니다. 메일함을 확인해 주세요.'

/**
 * Public self-service password reset request for approved admin accounts.
 * Sends the recovery email through Supabase Auth's configured mailer (implicit
 * flow on server so the link works across devices/browsers) while avoiding
 * account enumeration and protecting Supabase's email quota from unknown emails.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const email = String(body.email ?? '').trim().toLowerCase()

    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json(
        { success: false, error: '올바른 이메일 주소를 입력해주세요.' },
        { status: 400 },
      )
    }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('id, email, status')
      .eq('email', email)
      .maybeSingle()

    // Only dispatch mail for approved managers; still return neutral 200 to
    // prevent account enumeration and avoid burning Supabase mail quota.
    if (!profile || profile.status !== 'approved') {
      return NextResponse.json({ success: true, message: NEUTRAL_SUCCESS_MESSAGE })
    }

    const redirectTo = `${new URL(request.url).origin}/admin/reset-password`
    const { error: mailErr } = await supabaseAdmin.auth.resetPasswordForEmail(email, {
      redirectTo,
    })

    if (mailErr) {
      const msg = (mailErr.message ?? '').toLowerCase()
      console.error('Forgot password resetPasswordForEmail error:', mailErr)
      if (mailErr.status === 429 || msg.includes('rate limit') || msg.includes('over_email_send_rate_limit')) {
        return NextResponse.json(
          {
            success: false,
            error: '메일 발송 한도를 초과했습니다. 잠시 후 다시 시도하거나 마스터 관리자에게 문의해 주세요.',
          },
          { status: 429 },
        )
      }
      return NextResponse.json(
        { success: false, error: '재설정 메일 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.' },
        { status: 500 },
      )
    }

    return NextResponse.json({ success: true, message: NEUTRAL_SUCCESS_MESSAGE })
  } catch (error) {
    console.error('Forgot password POST error:', error)
    return NextResponse.json(
      { success: false, error: '요청 처리 중 오류가 발생했습니다.' },
      { status: 500 },
    )
  }
}
