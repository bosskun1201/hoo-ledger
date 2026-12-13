import {
  lastDay,
  monthAt,
  plusDays,
  today,
  type Dashboard,
  type Entry,
  type Payment,
  type Tag,
} from '../api'

// Standalone demo only. The connected app gets these results from the Java services.
const month = (date: string) => date.slice(0, 7)
const daysIn = (m: string) => Number(lastDay(m).slice(-2))
const dueIn = (m: string, day: number) => m + '-' + String(Math.min(day, daysIn(m))).padStart(2, '0')

export function nextDate(payment: Payment, from: string): string | null {
  if (!payment.active) return null
  const start = payment.startDate
  const first = from < start ? start : from
  const yearly = payment.cycle === 'YEARLY'
  const m = yearly ? first.slice(0, 4) + start.slice(4, 7) : month(first)
  const due = dueIn(m, payment.anchorDay)
  // Always reuse the original anchor, including after a February adjustment.
  return due < first ? dueIn(monthAt(m, yearly ? 12 : 1), payment.anchorDay) : due
}

function selectedTags(tags: Tag[], query: URLSearchParams) {
  const ids = query
    .getAll('tagIds')
    .flatMap((value) => value.split(','))
    .filter(Boolean)
  const selected = new Set(ids)
  if (selected.size !== ids.length || ids.some((id) => !tags.some((tag) => tag.id === id)))
    throw Error('선택한 태그를 확인하세요.')
  // Set iteration visits newly added children, stopping at the end of every selected branch.
  for (const id of selected) for (const tag of tags) if (tag.parentId === id) selected.add(tag.id)
  return selected
}

export function filtered(entries: Entry[], tags: Tag[], query: URLSearchParams): Entry[] {
  const from = query.get('from')
  const to = query.get('to')
  if (from && to && from > to) throw Error('시작일은 종료일보다 늦을 수 없습니다.')
  const merchant = query.get('merchant')?.trim().toLowerCase() || ''
  const selected = selectedTags(tags, query)
  return entries
    .filter(
      (e) =>
        (!from || e.occurredOn >= from) &&
        (!to || e.occurredOn <= to) &&
        e.merchant.toLowerCase().includes(merchant) &&
        (!selected.size || e.tagIds.some((id) => selected.has(id))),
    )
    .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
}

function totals(rows: Entry[], from: string, to: string) {
  const days = new Map<string, Dashboard['daily'][number]>()
  const months = new Map<string, Dashboard['monthly'][number]>()
  const tags = new Map<string, number>()
  for (let m = month(from); m <= month(to); m = monthAt(m, 1)) {
    months.set(m, { month: m, income: 0, expense: 0 })
    if (m === month(to)) break
  }
  const sum = { income: 0, expense: 0 }
  for (const { occurredOn: date, type, amount, tagIds } of rows) {
    const day = days.get(date) ?? { date, income: 0, expense: 0 }
    const field = type === 'INCOME' ? 'income' : 'expense'
    sum[field] += amount
    day[field] += amount
    days.set(date, day)
    months.get(month(date))![field] += amount
    // Each tag belongs to one type. The chart selects a set without changing the cash totals.
    for (const id of tagIds) tags.set(id, (tags.get(id) ?? 0) + amount)
  }
  const daily = [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
  const byTag = [...tags]
    .map(([tagId, amount]) => ({ tagId, amount }))
    .sort((a, b) => b.amount - a.amount || a.tagId.localeCompare(b.tagId))
  return { ...sum, daily, monthly: [...months.values()], byTag }
}

function project(entries: Entry[], payments: Payment[], now: string, until: string) {
  const currentBalance = entries.reduce((n, e) => n + (e.type === 'INCOME' ? e.amount : -e.amount), 0)
  const recent = [1, 2, 3].map((n) => monthAt(month(now), -n))
  let historyMonths = 0
  let total = 0n
  for (const entry of entries) {
    const age = recent.indexOf(month(entry.occurredOn)) + 1
    if (!age) continue
    historyMonths = Math.max(historyMonths, age)
    if (entry.type === 'EXPENSE' && !entry.recurringPaymentId) total += BigInt(entry.amount)
  }

  const tomorrow = plusDays(now, 1)
  const upcoming: Dashboard['upcoming'] = []
  for (const payment of payments) {
    const { id: recurringPaymentId, name, type, amount, tagIds } = payment
    let date = nextDate(payment, tomorrow)
    while (date && date <= until) {
      upcoming.push({ recurringPaymentId, name, type, date, amount, tagIds })
      date = nextDate(payment, plusDays(date, 1))
    }
  }
  upcoming.sort(
    (a, b) => a.date.localeCompare(b.date) || a.recurringPaymentId.localeCompare(b.recurringPaymentId),
  )

  // BalanceProjection uses a common denominator to round cumulative won only once per point.
  const perMonth = 28n * 29n * 30n * 31n
  const divisor = BigInt(historyMonths) * perMonth
  const estimate = (units: bigint) => (divisor ? Number((total * units + divisor / 2n) / divisor) : 0)
  const monthlyAverage = estimate(perMonth)
  const forecast = [{ date: now, balance: currentBalance }]
  let next = 0,
    units = 0n,
    scheduledIncome = 0,
    scheduledExpense = 0,
    irregularExpense = 0
  for (let date = tomorrow; date <= until; date = plusDays(date, 1)) {
    // Walk sorted occurrences once. Keep both gross amounts even when they fall on the same day.
    while (upcoming[next]?.date === date) {
      const item = upcoming[next++]
      if (item.type === 'INCOME') scheduledIncome += item.amount
      else scheduledExpense += item.amount
    }
    units += perMonth / BigInt(daysIn(month(date)))
    irregularExpense = estimate(units)
    forecast.push({ date, balance: currentBalance + scheduledIncome - scheduledExpense - irregularExpense })
  }
  const basis = historyMonths
    ? `지난 ${historyMonths}개월의 비정기 지출 월평균 ${monthlyAverage.toLocaleString('ko-KR')}원을 각 달의 일수로 나눠 적용합니다.`
    : '지난 3개월간 거래 이력이 없어 예상 비정기 지출은 0원입니다.'
  const explanation =
    until === now
      ? '오늘까지 등록한 전체 수입에서 전체 지출을 뺀 잔액입니다.'
      : `현재 잔액에 내일부터 ${until}까지의 정기 수입을 더하고 정기 지출과 예상 비정기 지출을 뺍니다. ${basis}`
  return {
    currentBalance,
    projectedBalance: forecast.at(-1)!.balance,
    scheduledIncome,
    scheduledExpense,
    irregularExpense,
    historyMonths,
    monthlyAverage,
    forecast,
    upcoming,
    explanation,
  }
}

export function dashboard(
  entries: Entry[],
  payments: Payment[],
  tags: Tag[],
  query: URLSearchParams,
): Dashboard {
  const now = today()
  const projectUntil = query.get('projectUntil') || plusDays(now, 30)
  if (projectUntil < now || projectUntil > dueIn(monthAt(month(now), 12), Number(now.slice(-2))))
    throw Error('예상 잔액 기준일은 오늘부터 1년 이내로 선택해 주세요.')
  const from = query.get('from') || month(query.get('to') || now) + '-01'
  const to = query.get('to') || lastDay(month(from))
  const period = new URLSearchParams(query)
  period.set('from', from)
  period.set('to', to)
  return {
    today: now,
    from,
    to,
    projectUntil,
    ...totals(filtered(entries, tags, period), from, to),
    ...project(entries, payments, now, projectUntil),
  }
}
