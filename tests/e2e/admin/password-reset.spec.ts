import { test, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!
const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://127.0.0.1:54324'

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

async function latestEmailBody(email: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const listRes = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
    const list = (await listRes.json()) as { messages: Array<{ ID: string; Created: string }> }
    if (list.messages?.length > 0) {
      const newest = [...list.messages].sort((a, b) => b.Created.localeCompare(a.Created))[0]
      const msgRes = await fetch(`${MAILPIT}/api/v1/message/${newest.ID}`)
      const msg = (await msgRes.json()) as { HTML?: string; Text?: string }
      return msg.HTML || msg.Text || ''
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`no recovery email arrived for ${email}`)
}

function extractLink(html: string): string {
  const m =
    html.match(/href="(https?:\/\/[^"]+)"/i) ||
    html.match(/(https?:\/\/[^\s"<]+)/i)
  if (!m) throw new Error('no link found in recovery email')
  return m[1].replace(/&amp;/g, '&')
}

test.describe('Supabase 비밀번호 재설정 메일링 플로우', () => {
  const email = `reset_${Date.now()}@d4p.test`
  const initialPassword = 'OldPass123!@'
  const nextPassword = 'NewPass456!@'
  let userId: string | null = null

  test.beforeAll(async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: initialPassword,
      email_confirm: true,
    })
    if (error || !data.user) throw error ?? new Error('failed to seed reset test user')
    userId = data.user.id
    await admin.from('profiles').upsert(
      { id: userId, email, name: 'Reset Test', role: 'content_manager', status: 'approved' },
      { onConflict: 'id' },
    )
  })

  test.afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId)
  })

  test('로그인 화면 비밀번호 찾기 → Supabase 재설정 메일 수신 → 새 비밀번호 설정 → 로그인', async ({ page }) => {
    test.slow()

    // 1) Request password reset email from /admin/login (logged out).
    await page.context().clearCookies()
    await page.goto('/admin/login')
    await page.getByRole('button', { name: '비밀번호를 잊으셨나요?' }).click()
    await page.getByPlaceholder('이메일 주소').fill(email)
    await page.getByRole('button', { name: '재설정 메일 발송' }).click()
    await expect(page.getByText(/비밀번호 재설정 메일이 발송되었습니다/)).toBeVisible()

    // 2) Pull the Supabase recovery email from Mailpit and open its link.
    const link = extractLink(await latestEmailBody(email))
    await page.goto(link)

    // 3) Set the new password on /admin/reset-password.
    await page.waitForURL(/\/admin\/reset-password/)
    await page.getByPlaceholder('영문·숫자 포함 8자 이상').fill(nextPassword)
    await page.getByPlaceholder('비밀번호 확인').fill(nextPassword)
    await page.getByRole('button', { name: '비밀번호 변경 완료' }).click()
    await expect(page.getByText('비밀번호가 변경되었습니다')).toBeVisible()
    await page.waitForURL(/\/admin\/projects/, { timeout: 30000 })

    // 4) Sign in fresh with the new password.
    await page.context().clearCookies()
    await page.goto('/admin/login')
    await page.getByPlaceholder('이메일 주소').fill(email)
    await page.getByPlaceholder('비밀번호').fill(nextPassword)
    await page.getByRole('button', { name: /로그인/ }).click()
    await page.waitForURL(/\/admin\/projects/, { timeout: 30000 })
  })
})
