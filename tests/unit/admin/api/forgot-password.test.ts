import { vi, type Mock, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { NextResponse } from 'next/server'
import { POST as forgotPost } from '@/app/api/admin/auth/forgot-password/route'
import { supabaseAdmin } from '@/lib/supabase/admin'

vi.mock('@/lib/supabase/admin', () => ({
  supabaseAdmin: {
    from: vi.fn(),
    auth: {
      resetPasswordForEmail: vi.fn(),
    },
  },
}))

function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    status: init?.status ?? 200,
    headers: { 'content-type': 'application/json' },
  })
}

function makeQB(result: { data: unknown; error: unknown }) {
  const qb: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'maybeSingle']) {
    qb[m] = vi.fn(() => qb)
  }
  qb.then = (resolve: (r: { data: unknown; error: unknown }) => unknown) => resolve(result)
  return qb
}

const fromMock = supabaseAdmin.from as unknown as Mock
const resetPasswordForEmail = supabaseAdmin.auth.resetPasswordForEmail as unknown as Mock

function makeReq(body: Record<string, unknown>) {
  return new Request('https://www.design4public.com/api/admin/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  })
}

describe('POST /api/admin/auth/forgot-password', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(NextResponse, 'json').mockImplementation(jsonResponse as unknown as typeof NextResponse.json)
  })
  afterEach(() => vi.restoreAllMocks())

  it('잘못된 이메일 형식이면 400을 반환한다', async () => {
    const res = await forgotPost(makeReq({ email: 'not-an-email' }) as never)
    expect(res.status).toBe(400)
    expect(resetPasswordForEmail).not.toHaveBeenCalled()
  })

  it('존재하지 않거나 미승인 이메일은 메일을 보내지 않고 중립 200을 반환한다', async () => {
    fromMock.mockReturnValueOnce(makeQB({ data: null, error: null }))
    const res = await forgotPost(makeReq({ email: 'unknown@d4p.test' }) as never)
    const json = await res.json()
    expect(res.status).toBe(200)
    expect(json.success).toBe(true)
    expect(resetPasswordForEmail).not.toHaveBeenCalled()
  })

  it('승인된 관리자 이메일이면 Supabase 재설정 메일을 발송한다', async () => {
    fromMock.mockReturnValueOnce(
      makeQB({ data: { id: 'u1', email: 'admin@d4p.test', status: 'approved' }, error: null }),
    )
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: null })

    const res = await forgotPost(makeReq({ email: 'ADMIN@d4p.test' }) as never)
    const json = await res.json()
    expect(res.status).toBe(200)
    expect(json.success).toBe(true)
    expect(resetPasswordForEmail).toHaveBeenCalledWith('admin@d4p.test', {
      redirectTo: 'https://www.design4public.com/admin/reset-password',
    })
  })

  it('Supabase 레이트 리밋이면 429를 반환한다', async () => {
    fromMock.mockReturnValueOnce(
      makeQB({ data: { id: 'u1', email: 'admin@d4p.test', status: 'approved' }, error: null }),
    )
    resetPasswordForEmail.mockResolvedValue({
      data: null,
      error: { message: 'email rate limit exceeded', status: 429 },
    })

    const res = await forgotPost(makeReq({ email: 'admin@d4p.test' }) as never)
    expect(res.status).toBe(429)
  })
})
