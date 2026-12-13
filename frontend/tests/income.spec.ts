import { test, expect, type Locator, type Page } from '@playwright/test'
import { existsSync } from 'node:fs'
import { preview } from 'vite'
import { plusDays, today } from '../src/api'

const deployed = process.env.HOO_PAGES_URL
const amount = 123456
const tagName = 'Tutoring'
const scheduleName = 'Monthly language lessons'

async function readWon(value: Locator) {
  await expect(value).toHaveText(/^−?₩[\d,]+$/)
  return Number((await value.innerText()).replace(/[₩,]/g, '').replace('−', '-'))
}

async function testMonthlyIncome(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const dialog = page.getByRole('dialog')
  const income = dialog.getByRole('radio', { name: 'Income', exact: true })
  const tag = (name: string) => dialog.getByRole('checkbox', { name, exact: true })
  const settled = async () => {
    await expect(page.locator('[aria-busy="false"]')).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
  }
  const save = async () => {
    await button('Save').click()
    await expect(dialog).toHaveCount(0)
    await settled()
  }

  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  const balance = page.locator('.stat.balance strong')
  const monthly = page.locator('.stat.income strong')
  const initial = await readWon(balance)
  const initialMonthly = await readWon(monthly)
  await page.evaluate(() => document.fonts.ready)
  expect(
    await page.evaluate(() =>
      Array.from(document.fonts).some((font) => font.family === 'Libron' && font.status === 'loaded'),
    ),
  ).toBeTruthy()
  if (process.env.HOO_CAPTURE && !deployed && new URL(page.url()).port === '8080') {
    await page.mouse.move(0, 0)
    await page.screenshot({
      path: '../docs/screens/11-english.png',
      fullPage: true,
      animations: 'disabled',
    })
  }
  await button('Analysis').click()
  await settled()
  const horizon = page.getByLabel('Forecast period')
  await horizon.selectOption('1')
  await expect(horizon).toHaveValue('1')
  await settled()
  const projected = page.locator('.formula p').last().locator('b')
  const before = await readWon(projected)

  await button('Tags').click()
  await settled()
  await button('Add tag').click()
  await income.check()
  const parents = dialog.locator('select[name="parentId"]')
  await expect(parents).toContainText('Salary')
  await expect(parents).not.toContainText('Food')
  await dialog.getByLabel('Tag name').fill(tagName)
  await save()

  await button('Recurring').click()
  await button('Add schedule').click()
  await expect(tag('Food')).toHaveCount(1)
  await expect(tag(tagName)).toHaveCount(0)
  await income.check()
  await expect(tag('Food')).toHaveCount(0)
  await dialog.getByLabel('Schedule name').fill(scheduleName)
  await dialog.locator('input[name="amount"]').fill(String(amount))
  await dialog.locator('select[name="cycle"]').selectOption('MONTHLY')
  await dialog.getByLabel('Start date').fill(plusDays(today(), 1))
  await tag(tagName).check()
  await save()

  // A future paycheck changes the projection without creating a posted transaction.
  await button('Analysis').click()
  await settled()
  await expect(horizon).toHaveValue('1')
  expect(await readWon(projected)).toBe(before + amount)
  expect(await readWon(balance)).toBe(initial)
  await button('Income').click()
  for (const name of ['Monthly income', 'Income by tag']) {
    await expect(page.getByRole('img', { name, exact: true })).toBeVisible()
  }

  await button('Recurring').click()
  await settled()
  const schedule = page.locator('.manage').filter({ hasText: scheduleName })
  await expect(schedule).toContainText(tagName)
  await schedule.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(income).toBeChecked()
  await expect(dialog.locator('input[name="amount"]')).toHaveValue(String(amount))
  await expect(tag(tagName)).toBeChecked()
  await expect(tag('Food')).toHaveCount(0)
  await expect(dialog.locator('select[name="recurringPaymentId"]')).not.toHaveValue('')
  await save()

  await button('Ledger').click()
  await settled()
  expect(await readWon(balance)).toBe(initial + amount)
  expect(await readWon(monthly)).toBe(initialMonthly + amount)
  const entry = page.locator('.entry').filter({ hasText: scheduleName })
  await expect(entry).toContainText(tagName)
  await button('한국어').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko')
  await expect(entry).toContainText('123,456원')
  await button('English').click()
  await expect(entry).toContainText('₩123,456')
  expect(await readWon(balance)).toBe(initial + amount)
}

test('Monthly income · Spring Boot and PostgreSQL', async ({ page }) => {
  test.skip(!!deployed, 'Only the static build is deployed to Pages.')
  await page.goto('/')
  await page.getByRole('button', { name: 'Open sample ledger', exact: true }).click()
  await testMonthlyIncome(page)
})

test('Monthly income · GitHub Pages', async ({ page }) => {
  test.skip(!deployed && !existsSync('pages-dist/index.html'), 'Run npm run build:pages first')
  const server = deployed
    ? undefined
    : await preview({
        configFile: false,
        base: '/hoo-ledger/',
        build: { outDir: 'pages-dist' },
        preview: { host: '127.0.0.1', port: 4196, strictPort: true },
      })
  try {
    await page.goto(deployed || 'http://127.0.0.1:4196/hoo-ledger/')
    await testMonthlyIncome(page)
  } finally {
    await server?.close()
  }
})
