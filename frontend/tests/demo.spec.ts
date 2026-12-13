import { test, expect, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('hoo-ledger.language', 'ko'))
})

function button(p: Page, name: string) {
  return p.getByRole('button', { name, exact: true })
}
async function settled(p: Page) {
  await expect(p.locator('[aria-busy=false]')).toBeVisible()
  await expect(p.getByRole('alert')).toHaveCount(0)
}
async function capture(p: Page, name: string) {
  if (process.env.HOO_CAPTURE) {
    await p.evaluate(() => document.fonts.ready)
    await p.mouse.move(0, 0)
    await p.screenshot({
      path: '../docs/screens/' + name + '.png',
      fullPage: !(await p.locator('dialog').count()),
      animations: 'disabled',
      style: '.toast{display:none}',
    })
  }
}

test('FR-01 to FR-07 · tag rules, ledger changes, projection and CSV replay', async ({ page: p }) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/')
  await expect(button(p, '로그인')).toBeVisible()
  await capture(p, '01-login')
  await button(p, '샘플 가계부 열기').click()
  await settled(p)
  await capture(p, '02-ledger')
  await button(p, '거래 추가').click()
  await p.getByLabel('금액 (원)').fill('4500')
  await p.getByLabel('상호명', { exact: true }).fill('스타벅스 캠퍼스')
  await expect(p.locator('.suggest')).toHaveCount(1)
  await capture(p, '03-suggestion')
  await p.locator('.suggest').click()
  await p.locator('.pills label').filter({ hasText: '공부' }).click()
  await button(p, '저장').click()
  await expect(p.locator('dialog')).toHaveCount(0)
  await expect(p.locator('.entry').first()).toContainText('스타벅스 캠퍼스')
  await p.getByLabel('태그 필터').selectOption({ label: '식비' })
  await p.getByLabel('상호명 검색').fill('캠퍼스')
  await button(p, '조회').click()
  await expect(p.locator('.entry')).toHaveCount(1)
  await expect(p.locator('.stat.expense')).toContainText('4,500원')
  await capture(p, '08-filtered')
  await p.locator('.entry').click()
  await p.getByLabel('금액 (원)').fill('4800')
  await button(p, '저장').click()
  await expect(p.locator('.entry').first()).toContainText('4,800원')
  await p.locator('.entry').first().click()
  p.once('dialog', (d) => d.accept())
  await button(p, '삭제').click()
  await expect(p.getByText('스타벅스 캠퍼스')).toHaveCount(0)
  await button(p, '태그').click()
  await button(p, '식비 수정').click()
  await p.getByLabel('상위 태그').selectOption({ label: '카페' })
  await button(p, '저장').click()
  await expect(p.getByRole('alert')).toContainText('하위 태그')
  await capture(p, '04-cycle')
  await button(p, '취소').click()
  await button(p, '정기 거래').click()
  await capture(p, '09-schedules')
  await button(p, '중지').first().click()
  await expect(button(p, '재개')).toHaveCount(1)
  await button(p, '재개').click()
  await expect(button(p, '재개')).toHaveCount(0)
  await button(p, '분석').click()
  await settled(p)
  await expect(p.locator('canvas')).toHaveCount(3)
  await expect(p.locator('#forecast')).toContainText('63,800원')
  await capture(p, '05-analytics')
  await button(p, 'CSV').click()
  await p.locator('input[type=file]').setInputFiles('public/sample.csv')
  await button(p, '2건 가져오기').click()
  await expect(p.getByText('저장 완료', { exact: true })).toHaveCount(2)
  await button(p, '미리보기').click()
  await expect(p.getByText('중복', { exact: true })).toHaveCount(2)
  await expect(p.getByText('오류', { exact: true })).toHaveCount(1)
  await capture(p, '06-csv')
  expect(errors).toEqual([])
})

test('NFR-02 · sign up and create one transaction at mobile width', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto('/')
  await button(p, '회원가입').click()
  const email = 'mobile-' + Date.now() + '@example.test'
  await p.getByLabel('이메일').fill(email)
  await p.getByLabel('비밀번호').fill('test-only-1234')
  await button(p, '가입하고 시작하기').click()
  await button(p, '거래 추가').click()
  await p.getByLabel('금액 (원)').fill('3500')
  await p.getByLabel('상호명', { exact: true }).fill('커피')
  await capture(p, '07-mobile')
  await button(p, '저장').click()
  await expect(p.locator('.entry')).toContainText('3,500원')
  await button(p, '로그아웃').click()
  await p.getByLabel('이메일').fill(email)
  await p.getByLabel('비밀번호').fill('test-only-1234')
  await button(p, '로그인').click()
  await expect(p.locator('.entry')).toContainText('커피')
  for (const tab of ['가계부', '분석', '태그', '정기 거래', 'CSV']) {
    await button(p, tab).click()
    await settled(p)
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  }
})
