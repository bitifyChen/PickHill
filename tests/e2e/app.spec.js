import { expect, test } from '@playwright/test'

test('前台顯示價格、時段與 LINE 聯繫狀態', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('專屬於你的匹克球場')
  await expect(page.locator('.pricing-description')).toHaveText('平日早場、午場')
  await expect(page.locator('.play-card .price-line strong')).toHaveText('3,750')
  const lineUrl = 'https://lin.ee/TIS1BTf'
  const dialog = page.getByRole('dialog', { name: '加入森丘官方 LINE' })
  for (const name of ['聯絡我們', '聯繫我們', '立即預約']) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(dialog.getByText('@902pdbwg')).toBeVisible()
    await dialog.getByRole('img', { name: '森丘官方 LINE QR Code' }).evaluate(image => image.decode())
    await expect(dialog.getByRole('link', { name: '開啟 LINE' })).toHaveAttribute('href', lineUrl)
    await dialog.getByRole('button', { name: '關閉聯絡視窗' }).click()
    await expect(dialog).toBeHidden()
  }
  await expect(page.getByRole('link', { name: '森丘官方 LINE' })).toHaveAttribute('href', lineUrl)
})

test('降低動態模式仍顯示首頁內容', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.locator('#sessions').scrollIntoViewIfNeeded()
  await expect(page.getByRole('heading', { name: '收費標準' })).toBeVisible()
})

test('示範管理員可登入並開啟三列月曆', async ({ page }) => {
  await page.goto('/admin/login')
  await page.getByRole('button', { name: '以管理員進入' }).click()
  await expect(page.getByRole('banner').getByText('預約月曆')).toBeVisible()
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

  const editor = page.getByRole('dialog', { name: '編輯訂單' })
  await expect(editor.getByLabel('姓名')).toHaveValue('視覺測試客戶')
  await expect(editor.getByRole('button', { name: '複製說明' })).toBeEnabled()
  const download = page.waitForEvent('download')
  await editor.getByRole('button', { name: '下載 PDF' }).click()
  expect((await download).suggestedFilename()).toMatch(/^PickHill-訂單-.+\.pdf$/)
  await editor.locator('.status-select').click()
  await page.getByRole('option', { name: '未付款' }).click()
  await page.getByRole('button', { name: '儲存訂單' }).click()
  await expect(page.locator('.calendar-slot.booking.unpaid').filter({ hasText: '視覺測試客戶' })).toBeVisible()
})

test('staff 看不到管理員目錄功能', async ({ page }) => {
  await page.goto('/admin/login')
  await page.getByRole('button', { name: '以工作人員進入' }).click()
  await expect(page.getByRole('link', { name: '場地管理' })).toHaveCount(0)
  await page.goto('/admin/venues')
  await expect(page).toHaveURL(/\/admin\/calendar$/)
})
