import { api, monthAt, plusDays, session, today, type Tag, type Payment } from './api'

// A new isolated demo uses the same HTTP calls and server validation as manual entry.
export async function createDemo() {
  const email = 'sample-' + crypto.randomUUID() + '@example.test'
  await api('register', 'POST', { email, password: crypto.randomUUID() })
  await session()
  await seedDemo()
  return email
}

export async function seedDemo() {
  const tag = (name: string, color: string, parentId?: string) =>
    api<Tag>('tags', 'POST', { name, color, parentId }).then((tag) => tag.id)
  const food = await tag('식비', '#df7947')
  const cafe = await tag('카페', '#ba7b3e', food)
  const trip = await tag('교통', '#497bd6')
  const life = await tag('생활', '#109679')
  const sub = await tag('구독', '#8362c7', life)
  const study = await tag('공부', '#5180b6')
  const date = today(),
    month = date.slice(0, 7)
  const schedule = (name: string, amount: number, offset: number) =>
    api<Payment>('recurring', 'POST', { name, amount, startDate: plusDays(date, offset), cycle: 'MONTHLY' })
  await schedule('음악 스트리밍', 10900, 3)
  await schedule('클라우드 저장 공간', 3900, 12)
  await schedule('휴대폰 요금', 49000, 21)
  const record = (occurredOn: string, merchant: string, amount: number, ...tagIds: string[]) =>
    api('transactions', 'POST', {
      type: amount > 0 ? 'EXPENSE' : 'INCOME',
      amount: Math.abs(amount),
      occurredOn,
      merchant,
      tagIds,
    })
  for (let i = 5; i >= 1; i--) {
    const m = monthAt(month, -i)
    await record(m + '-01', '아르바이트 급여', -550000)
    await record(m + '-08', '생활비', [0, 224000, 288000, 246000, 330000, 298000][i], life)
    await record(m + '-15', '구내식당 식권', 85000, food)
    await record(m + '-26', '교통카드 충전', 45000, trip)
  }
  await record(month + '-01', '아르바이트 급여', -680000)
  await record(plusDays(date, -10), '대형 마트', 63800, life, food)
  await record(plusDays(date, -8), '지하철 정기권', 55000, trip)
  await record(plusDays(date, -7), '교보문고', 29000, study)
  await record(plusDays(date, -6), '메가커피', 3200, cafe)
  await record(plusDays(date, -5), '온라인 강의', 32000, sub, study)
  await record(plusDays(date, -4), '동네 식당', 12500, food)
  await record(plusDays(date, -2), '시내버스', 1500, trip)
  await record(plusDays(date, -1), '중고 도서 판매', -21000, study)
  await record(plusDays(date, -1), '편의점', 7600, life)
  await record(date, '학생 식당', 5800, food)
  await record(date, '스타벅스', 4800, cafe, study)
}
