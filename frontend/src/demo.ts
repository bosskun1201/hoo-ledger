import { api, monthAt, plusDays, session, today, type Flow, type Tag, type Payment } from './api'
import { language, t } from './language'

const sampleNames: Record<string, string> = {
  식비: 'Food',
  카페: 'Coffee',
  교통: 'Transport',
  생활: 'Household',
  구독: 'Subscriptions',
  공부: 'Study',
  급여: 'Salary',
  판매: 'Sales',
  프리랜스: 'Freelance',
  '음악 스트리밍': 'Music streaming',
  '클라우드 저장 공간': 'Cloud storage',
  '휴대폰 요금': 'Phone bill',
  '아르바이트 급여': 'Part-time salary',
  생활비: 'Living expenses',
  '구내식당 식권': 'Meal plan',
  '교통카드 충전': 'Transit card',
  '대형 마트': 'Groceries',
  '지하철 정기권': 'Metro pass',
  교보문고: 'Kyobo Books',
  메가커피: 'Mega Coffee',
  '온라인 강의': 'Online course',
  '동네 식당': 'Local restaurant',
  시내버스: 'City bus',
  '중고 도서 판매': 'Used book sale',
  편의점: 'Convenience store',
  '학생 식당': 'Campus dining',
  스타벅스: 'Starbucks',
}
// Only relabel the built-in examples. Never translate an account holder's own text.
const samples = new Map<string, { original: string; ko: string; en: string }>()
const merchants = new Set<string>()
function remember(id: string, ko: string) {
  samples.set(id, { original: seedName(ko), ko, en: sampleNames[ko] })
  return id
}
function seedName(ko: string) {
  return seededIn === 'ko' ? ko : sampleNames[ko]
}
export function sampleName(id: string, name: string) {
  const sample = samples.get(id)
  return sample && sample.original === name ? t(sample.en, sample.ko) : name
}
let seededIn = language
export function sampleSearch(text: string) {
  if (seededIn === language) return text
  const matches = [...merchants].filter((ko) =>
    t(sampleNames[ko], ko).toLowerCase().includes(text.toLowerCase()),
  )
  return matches.length === 1 ? seedName(matches[0]) : text
}

// A new isolated demo uses the same HTTP calls and server validation as manual entry.
export async function createDemo() {
  const email = 'sample-' + crypto.randomUUID() + '@example.test'
  await api('register', 'POST', { email, password: crypto.randomUUID() })
  await session()
  await seedDemo()
  return email
}

export async function seedDemo() {
  seededIn = language
  samples.clear()
  merchants.clear()
  const tag = (name: string, color: string, parentId?: string, type: Flow = 'EXPENSE') =>
    api<Tag>('tags', 'POST', { name: seedName(name), color, parentId, type }).then((tag) =>
      remember(tag.id, name),
    )
  const food = await tag('식비', '#b96740')
  const cafe = await tag('카페', '#ae7c3a', food)
  const trip = await tag('교통', '#57778c')
  const life = await tag('생활', '#758348')
  const sub = await tag('구독', '#8a668b', life)
  const study = await tag('공부', '#637983')
  const salary = await tag('급여', '#3b7056', undefined, 'INCOME')
  const sales = await tag('판매', '#947738', undefined, 'INCOME')
  await tag('프리랜스', '#617c8b', undefined, 'INCOME')
  const date = today(),
    month = date.slice(0, 7)
  const schedule = (name: string, amount: number, offset: number, tagId: string, type: Flow = 'EXPENSE') =>
    api<Payment>('recurring', 'POST', {
      name: seedName(name),
      amount,
      type,
      tagIds: [tagId],
      startDate: plusDays(date, offset),
      cycle: 'MONTHLY',
    }).then((p) => remember(p.id, name))
  await schedule('음악 스트리밍', 10900, 3, sub)
  await schedule('클라우드 저장 공간', 3900, 12, sub)
  await schedule('휴대폰 요금', 49000, 21, life)
  await schedule('아르바이트 급여', 680000, 7, salary, 'INCOME')
  const record = (occurredOn: string, merchant: string, amount: number, ...tagIds: string[]) =>
    api<{ id: string }>('transactions', 'POST', {
      type: amount > 0 ? 'EXPENSE' : 'INCOME',
      amount: Math.abs(amount),
      occurredOn,
      merchant: seedName(merchant),
      tagIds,
    }).then((row) => {
      merchants.add(merchant)
      remember(row.id, merchant)
    })
  for (let i = 5; i >= 1; i--) {
    const m = monthAt(month, -i)
    await record(m + '-01', '아르바이트 급여', -550000, salary)
    await record(m + '-08', '생활비', [0, 224000, 288000, 246000, 330000, 298000][i], life)
    await record(m + '-15', '구내식당 식권', 85000, food)
    await record(m + '-26', '교통카드 충전', 45000, trip)
  }
  await record(month + '-01', '아르바이트 급여', -680000, salary)
  await record(plusDays(date, -10), '대형 마트', 63800, life, food)
  await record(plusDays(date, -8), '지하철 정기권', 55000, trip)
  await record(plusDays(date, -7), '교보문고', 29000, study)
  await record(plusDays(date, -6), '메가커피', 3200, cafe)
  await record(plusDays(date, -5), '온라인 강의', 32000, sub, study)
  await record(plusDays(date, -4), '동네 식당', 12500, food)
  await record(plusDays(date, -2), '시내버스', 1500, trip)
  await record(plusDays(date, -1), '중고 도서 판매', -21000, sales)
  await record(plusDays(date, -1), '편의점', 7600, life)
  await record(date, '학생 식당', 5800, food)
  await record(date, '스타벅스', 4800, cafe, study)
}
