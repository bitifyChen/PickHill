import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from '@playwright/test'

const baseUrl = process.env.QA_URL || 'http://127.0.0.1:4173/Pickleball/'
const outputDir = path.resolve('test-results/visual')
await mkdir(outputDir, { recursive: true })

const browser = await chromium.launch()

async function capture(name, contextOptions, route = '') {
  const context = await browser.newContext({
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    reducedMotion: 'reduce',
    ...contextOptions,
  })
  if (route.startsWith('admin')) {
    await context.addInitScript(() => localStorage.setItem('pickleball-demo-session', 'admin'))
  }
  const page = await context.newPage()
  await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' })
  if (!route.startsWith('admin')) {
    for (const selector of ['[aria-labelledby="opening-title"]', '#court', '#sessions', '#experience', '#equipment', '#contact']) {
      await page.locator(selector).scrollIntoViewIfNeeded()
      await page.waitForTimeout(100)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
  }
  const target = path.join(outputDir, `${name}.png`)
  await page.screenshot({ path: target, fullPage: true })
  console.log(`[visual] ${target}`)
  await context.close()
}

await capture('public-desktop-light', {
  viewport: { width: 1440, height: 1000 },
  colorScheme: 'light',
})
await capture('public-mobile-dark', {
  viewport: { width: 390, height: 844 },
  colorScheme: 'dark',
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
})
await capture('admin-desktop-light', {
  viewport: { width: 1440, height: 1000 },
  colorScheme: 'light',
}, 'admin/calendar')
await capture('admin-mobile-dark', {
  viewport: { width: 390, height: 844 },
  colorScheme: 'dark',
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
}, 'admin/calendar')

await browser.close()
