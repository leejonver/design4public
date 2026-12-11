import { vi, type Mock, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { NextResponse } from 'next/server'
import { POST as resetPost } from '@/app/api/admin/managers/[id]/reset-password/route'
import { supabaseAdmin } from '@/lib/supabase/admin'

vi.mock('@/lib/auth', async (orig) => {
  const actual = await orig<typeof import('@/lib/auth')>()
  return {
    ...actual,
    requireRole: vi.fn(async () => ({
      id: 'master-id',
      email: 'master@d4p.test',
      name: 'M',
      role: 'master',
      status: 'approved',
    })),
  }
})

vi.mock('@/lib/supabase/admin', () => ({
  supabaseAdmin: {
    from: vi.fn(),
    auth: {
      resetPasswordForEmail: vi.fn(),
      admin: {
        generateLink: vi.fn(),
        updateUserById: vi.fn(),
      },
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
  for (const m of ['select', 'eq', 'single']) {
    qb[m] = vi.fn(() => qb)
  }
  qb.then = (resolve: (r: { data: unknown; error: unknown }) => unknown) => resolve(result)
  return qb
}

const fromMock = supabaseAdmin.from as unknown as Mock
const resetPasswordForEmail = supabaseAdmin.auth.resetPasswordForEmail as unknown as Mock
const generateLink = supabaseAdmin.auth.admin.generateLink as unknown as Mock
const updateUserById = supabaseAdmin.auth.admin.updateUserById as unknown as Mock

function makeReq(body: Record<string, unknown>) {
  return new Request('https://www.design4public.com/api/admin/managers/u1/reset-password', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  })
}

describe('POST /api/admin/managers/[id]/reset-password', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(NextResponse, 'json').mockImplementation(jsonResponse as unknown as typeof NextResponse.json)
  })
  afterEach(() => vi.restoreAllMocks())

  it('존재하지 않는 관리자면 404를 반환한다', async () => {
    fromMock.mockReturnValueOnce(makeQB({ data: null, error: { message: 'not found' } }))
    const res = await resetPost(makeReq({ mode: 'link' }) as never, {
      params: Promise.resolve({ id: 'missing' }),
    })
    expect(res.status).toBe(404)
  })

  it('기본(email) 모드에서 Supabase 재설정 메일을 발송한다', async () => {
    fromMock.mockReturnValueOnce(
      makeQB({ data: { id: 'u1', email: 'user@d4p.test', status: 'approved' }, error: null }),
    )
    resetPasswordForEmail.mockResolvedValue({ data: {}, error: null })

    const res = await resetPost(makeReq({}) as never, {
      params: Promise.resolve({ id: 'u1' }),
    })
    const json = await res.json()
    expect(res.status).toBe(200)
    expect(json.success).toBe(true)
    expect(json.data.mode).toBe('email')
    expect(resetPasswordForEmail).toHaveBeenCalledWith('user@d4p.test', {
      redirectTo: 'https://www.design4public.com/admin/reset-password',
    })
  })

  it('email 모드에서 Supabase 레이트 리밋이면 429를 반환한다', async () => {
    fromMock.mockReturnValueOnce(
      makeQB({ data: { id: 'u1', email: 'user@d4p.test', status: 'approved' }, error: null }),
    )
    resetPasswordForEmail.mockResolvedValue({
      data: null,
      error: { message: 'email rate limit exceeded', status: 429 },
    })

    const res = await resetPost(makeReq({ mode: 'email' }) as never, {
      params: Promise.resolve({ id: 'u1' }),
    })
    const json = await res.json()
    expect(res.status).toBe(429)
    expect(json.error).toContain('발송 한도')
  })

  it('link 모드에서 1회용 recovery 링크를 발급한다', async () => {
    fromMock.mockReturnValueOnce(
      makeQB({ data: { id: 'u1', email: 'user@d4p.test', status: 'approved' }, error: null }),
    )
    generateLink.mockResolvedValue({
      data: { properties: { action_link: 'https://supa.test/verify?token=abc' } },
      error: null,
    })

    const res = await resetPost(makeReq({ mode: 'link' }) as never, {
      params: Promise.resolve({ id: 'u1' }),
    })
    const json = await res.json()
    expect(res.status).toBe(200)
    expect(json.success).toBe(true)
    expect(json.data.actionLink).toBe('https://supa.test/verify?token=abc')
    expect(generateLink).toHaveBeenCalledWith({
      type: 'recovery',
      email: 'user@d4p.test',
      options: { redirectTo: 'https://www.design4public.com/admin/reset-password' },
    })
  })

  it('password 모드에서 약한 비밀번호면 400을 반환한다', async () => {
    fromMock.mockReturnValueOnce(
      makeQB({ data: { id: 'u1', email: 'user@d4p.test', status: 'approved' }, error: null }),
    )
    const res = await resetPost(makeReq({ mode: 'password', password: 'short' }) as never, {
      params: Promise.resolve({ id: 'u1' }),
    })
    expect(res.status).toBe(400)
    expect(updateUserById).not.toHaveBeenCalled()
  })

  it('password 모드에서 유효한 비밀번호로 즉시 변경한다', async () => {
    fromMock.mockReturnValueOnce(
      makeQB({ data: { id: 'u1', email: 'user@d4p.test', status: 'approved' }, error: null }),
    )
    updateUserById.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })

    const res = await resetPost(makeReq({ mode: 'password', password: 'NewPass123!' }) as never, {
      params: Promise.resolve({ id: 'u1' }),
    })
    const json = await res.json()
    expect(res.status).toBe(200)
    expect(json.success).toBe(true)
    expect(updateUserById).toHaveBeenCalledWith('u1', { password: 'NewPass123!' })
  })
})
