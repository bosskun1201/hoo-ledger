import { test, expect } from '@playwright/test'
import { today, plusDays } from '../src/api'

test('NFR-05 · 5000 transactions to painted charts and projected balance', async ({ page }) => {
  test.skip(
    !process.env.HOO_PERF,
    'Opt in with HOO_PERF=1. Creates 5,000 entries in a new, isolated local account.',
  )
  test.setTimeout(120_000)
  const request = page.request
  const token = async () => (await (await request.get('/api/session')).json()).csrf
  const register = await request.post('/api/register', {
    headers: { 'X-CSRF-TOKEN': await token() },
    data: { email: 'perf-' + Date.now() + '@example.test', password: crypto.randomUUID() },
  })
  expect(register.ok()).toBeTruthy()
  const headers = { 'X-CSRF-TOKEN': await token() }
  const tag = await (await request.post('/api/tags', { headers, data: { name: '식비' } })).json()
  const date = today()
  await request.post('/api/transactions', {
    headers,
    data: { type: 'EXPENSE', amount: 100, merchant: '식당', occurredOn: date, tagIds: [tag.id] },
  })
  await request.post('/api/recurring', {
    headers,
    data: { name: '구독', amount: 10000, cycle: 'YEARLY', startDate: plusDays(date, 1) },
  })
  for (let batch = 0; batch < 5; batch++) {
    const rows = Array.from({ length: batch === 0 ? 999 : 1000 }, (_, i) =>
      [plusDays(date, -(i % 120)), 'EXPENSE', 100, 'fixture ' + batch + '-' + i].join(','),
    )
    const content = ['occurredOn,type,amount,merchant', ...rows].join('\n')
    const result = await request.post('/api/csv/commit', { headers, data: { content } })
    expect((await result.json()).rows.every((r: { status: string }) => r.status === 'IMPORTED')).toBeTruthy()
  }
  expect((await (await request.get('/api/transactions')).json()).total).toBe(5000)
  await page.addInitScript(() => localStorage.setItem('hoo-ledger.language', 'ko'))
  await page.goto('/')
  await expect(page.locator('.stat.balance')).toContainText('-500,000원')

  // Time the in-app navigation, including the API, React update and Chart.js paint.
  // Two frames ensure the browser has passed a paint opportunity after React finished.
  const elapsed = await page.evaluate(async () => {
    const target = Array.from(document.querySelectorAll('nav button')).find(
      (b) => b.textContent === '분석',
    ) as HTMLButtonElement
    const start = performance.now()
    target.click()
    const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()))
    await frame()
    while (
      !document.querySelector('[aria-busy="false"] #forecast .formula') ||
      document.querySelectorAll('canvas').length !== 3 ||
      Array.from(document.querySelectorAll('canvas')).some((c) => !c.width || !c.style.width)
    ) {
      if (performance.now() - start > 10000) throw Error('Missing chart or forecast')
      await frame()
    }
    await frame()
    await frame()
    return Math.ceil(performance.now() - start)
  })
  await expect(page.locator('.history h2')).toContainText('5,000건')
  await expect(page.locator('.formula')).toContainText('10,000원')
  console.log('NFR-05 · navigation to displayed dashboard and forecast (5000 entries): ' + elapsed + ' ms')
  expect(elapsed).toBeLessThanOrEqual(3000)
})
