import { test, expect } from '@playwright/test'
import { preview } from 'vite'
import { existsSync } from 'node:fs'

// A local preview uses the same subdirectory as GitHub Pages. A URL checks the published build.
test('GitHub Pages · isolated sample ledger and no requests to the application server', async ({ page }) => {
  const deployed = process.env.HOO_PAGES_URL
  test.skip(!deployed && !existsSync('pages-dist/index.html'), 'Run npm run build:pages first')
  const server = deployed
    ? undefined
    : await preview({
        configFile: false,
        base: '/hoo-ledger/',
        build: { outDir: 'pages-dist' },
        preview: { host: '127.0.0.1', port: 4195, strictPort: true },
      })
  try {
    const url = deployed || 'http://127.0.0.1:4195/hoo-ledger/'
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => {
      const remote = new URL(r.url())
      if (
        remote.protocol.startsWith('http') &&
        (remote.origin !== new URL(url).origin || remote.pathname.includes('/api/') || r.method() !== 'GET')
      )
        errors.push(r.url())
    })
    await page.addInitScript(() => localStorage.setItem('hoo-ledger.language', 'ko'))
    await page.goto(url)
    await expect(page.locator('aside')).toContainText('GitHub Pages')
    await expect(page.locator('input[type=password]')).toHaveCount(0)
    await expect(page.locator('.entry').first()).toContainText('스타벅스')
    const balance = await page.locator('.stat.balance strong').innerText()
    if (process.env.HOO_PAGES_SHOT)
      await page.screenshot({ path: '../tmp/pages-desktop.png', fullPage: true })
    await button('거래 추가').click()
    await page.getByLabel('금액 (원)').fill('3700')
    await page.getByLabel('상호명', { exact: true }).fill('스타벅스 데모')
    await page.locator('.suggest').first().click()
    await button('저장').click()
    await expect(page.locator('.entry').first()).toContainText('스타벅스 데모')
    await expect(page.locator('.stat.balance strong')).not.toHaveText(balance)
    await button('태그').click()
    await button('식비 수정').click()
    await page.getByLabel('상위 태그').selectOption({ label: '카페' })
    await button('저장').click()
    await expect(page.getByRole('alert')).toContainText('하위 태그')
    await button('취소').click()
    await button('정기 거래').click()
    await button('중지').first().click()
    await expect(button('재개')).toBeVisible()
    await button('분석').click()
    await expect(page.locator('canvas')).toHaveCount(3)
    await expect(page.locator('.formula')).toBeVisible()
    await button('CSV').click()
    await page.locator('input[type=file]').setInputFiles('public/sample.csv')
    await button('2건 가져오기').click()
    await expect(page.getByText('저장 완료', { exact: true })).toHaveCount(2)
    await button('미리보기').click()
    await expect(page.getByText('중복', { exact: true })).toHaveCount(2)
    const download = page.waitForEvent('download')
    await button('전체 거래 내보내기').click()
    expect((await download).suggestedFilename()).toBe('hoo-ledger-demo.csv')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    await expect(page.locator('.entry').first()).toContainText('스타벅스')
    await expect(page.locator('.stat.balance strong')).toHaveText(balance)
    await expect(page.getByText('스타벅스 데모')).toHaveCount(0)
    if (process.env.HOO_PAGES_SHOT) await page.screenshot({ path: '../tmp/pages-mobile.png' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    expect(errors).toEqual([])
  } finally {
    await server?.close()
  }
})
