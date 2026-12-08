import { test, expect } from '@playwright/test'

test.describe('프로젝트 상세', () => {
  test('히어로 이미지와 가로 썸네일 슬라이더, 사진별 관련 아이템이 렌더링된다', async ({ page }) => {
    await page.goto('/projects/gangnam-office')
    await expect(page.getByRole('heading', { level: 1, name: '강남 오피스 리노베이션' })).toBeVisible()
    await expect(page.locator('.d4p-pmast-facts')).toHaveCSS('flex-direction', 'column')
    await expect(page.getByText('Overview', { exact: true })).toHaveCount(0)
    await expect(page.getByText('개요', { exact: true })).toHaveCount(0)
    // masthead shows the admin description and the photo uncropped (request 2026-09-04 #12)
    await expect(page.locator('.d4p-pmast').getByText('업무 공간 리노베이션 프로젝트.', { exact: true })).toBeVisible()
    await expect(page.locator('.d4p-pmast-slide img').first()).toHaveCSS('object-fit', 'contain')
    // horizontal thumbnail carousel strip (3 seeded project_photos)
    await expect(page.locator('.d4p-pmast-thumbs-wrap .d4p-pmast-thumb')).toHaveCount(3)
    // photo 1 has no photo_items → related items section stays blank
    await expect(page.getByRole('heading', { level: 2, name: '이 공간에 사용된 가구' })).toHaveCount(0)
    // switching to photo 3 (which has aeron-chair tagged) surfaces aeron-chair
    await page.locator('.d4p-pmast-thumbs-wrap .d4p-pmast-thumb').nth(2).click()
    await expect(page.getByRole('heading', { level: 2, name: '이 공간에 사용된 가구' })).toBeVisible()
    await expect(page.locator('a.d4p-card[href="/items/aeron-chair"]')).toBeVisible()
  })

  test('메인 이미지 클릭 시 라이트박스가 열린다', async ({ page }) => {
    await page.goto('/projects/gangnam-office')
    await page.locator('.d4p-pmast-slide').first().click()
    await expect(page.getByRole('dialog', { name: '사진 보기' })).toBeVisible()
    await page.getByRole('button', { name: '닫기' }).click()
    await expect(page.getByRole('dialog', { name: '사진 보기' })).toHaveCount(0)
  })

  test('초안 프로젝트 상세는 404', async ({ page }) => {
    const res = await page.goto('/projects/draft-project')
    expect(res?.status()).toBe(404)
  })

  test('사진에 연결된 아이템만 표시되고 미연결 사진에서는 블랭크가 된다', async ({ page }) => {
    // pangyo-library photo 1 is tagged with aeron; photo 2 has no tagged items.
    await page.goto('/projects/pangyo-library')
    await expect(page.getByRole('heading', { level: 2, name: '이 공간에 사용된 가구' })).toBeVisible()
    await expect(page.locator('a.d4p-card[href="/items/aeron-chair"]')).toBeVisible()
    await page.locator('.d4p-pmast-thumbs-wrap .d4p-pmast-thumb').nth(1).click()
    await expect(page.getByRole('heading', { level: 2, name: '이 공간에 사용된 가구' })).toHaveCount(0)
  })
})
