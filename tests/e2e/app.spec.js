import { expect, test } from '@playwright/test'

test('前台顯示價格、時段與 LINE 聯繫狀態', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('三小時包場')
  await expect(page.getByText('早場', { exact: true })).toBeVisible()
  await expect(page.getByText(/3,750/).first()).toBeVisible()
  await expect(page.locator('.hero').getByText('LINE 設定中')).toBeVisible()
})

test('降低動態模式仍顯示首頁內容', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.locator('#sessions').scrollIntoViewIfNeeded()
  await expect(page.getByRole('heading', { name: '場次與費用' })).toBeVisible()
})

test('示範管理員可登入並開啟三列月曆', async ({ page }) => {
  await page.goto('/admin/login')
  await page.getByRole('button', { name: '以管理員進入' }).click()
  await expect(page.getByRole('heading', { name: '預約月曆' })).toBeVisible()
  await expect(page.locator('.day-cell').first().locator('.calendar-slot')).toHaveCount(3)
})

test('舊版 hash 管理網址會轉為 History Router 網址', async ({ page }) => {
  await page.goto('/#/admin/login')
  await expect(page).toHaveURL(/\/admin\/login$/)
})

test('管理員可由月曆建立預約並推進狀態', async ({ page }) => {
  await page.goto('/admin/login')
  await page.getByRole('button', { name: '以管理員進入' }).click()
  await page.locator('.calendar-slot.available').first().click()
  await expect(page.getByRole('dialog', { name: '新增預約' })).toBeVisible()
  await page.getByLabel('姓名').fill('視覺測試客戶')
  await page.getByLabel('電話').fill('0912345678')
  await page.getByRole('button', { name: '儲存訂單' }).click()
  await expect(page.locator('.calendar-slot.booking.unconfirmed').first()).toBeVisible()

  await page.locator('.calendar-slot.booking.unconfirmed').first().click()
  await page.getByLabel('狀態').selectOption('unpaid')
  await page.getByRole('button', { name: '儲存訂單' }).click()
  await expect(page.locator('.calendar-slot.booking.unpaid').first()).toBeVisible()
})

test('staff 看不到管理員目錄功能', async ({ page }) => {
  await page.goto('/admin/login')
  await page.getByRole('button', { name: '以工作人員進入' }).click()
  await expect(page.getByRole('link', { name: '場地管理' })).toHaveCount(0)
  await page.goto('/admin/venues')
  await expect(page).toHaveURL(/\/admin\/calendar$/)
})
