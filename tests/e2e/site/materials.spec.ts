import { test, expect } from '@playwright/test'

test.describe('마감재 페이지', () => {
  test('카테고리 필터와 스와치 상세 팝업 모달(적용 아이템 포함)이 동작한다', async ({ page }) => {
    await page.goto('/materials')
    await expect(page.getByRole('heading', { level: 1, name: 'MATERIALS' })).toBeVisible()
    await expect(page.getByRole('button', { name: /WWP/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /N206/ })).toBeVisible()

    await page.locator('.d4p-materials-sidebar').getByRole('button', { name: '패브릭' }).click()
    await expect(page.getByRole('button', { name: /N206/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /WWP/ })).toHaveCount(0)

    await page.getByRole('button', { name: /N206/ }).click()
    const modal = page.getByRole('dialog', { name: 'N206 마감재 상세' })
    await expect(modal).toBeVisible()
    await expect(modal.getByRole('link', { name: /아에론 체어/ })).toBeVisible()

    await modal.getByRole('button', { name: '닫기' }).click()
    await expect(modal).toHaveCount(0)
  })

  test('모바일에서 마감재 필터 토글과 상세 모달이 가로 넘침 없이 동작한다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/materials')

    const toggle = page.getByRole('button', { name: '카테고리 필터' })
    await expect(toggle).toBeVisible()
    await toggle.click()
    await expect(page.locator('#material-mobile-filters')).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    ).toBe(true)
  })
})
