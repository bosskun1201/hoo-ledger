import { today, type Entry, type Payment, type Tag } from '../api'
import { dashboard, filtered, nextDate } from './calculations'

// Each page load gets a separate ledger. This adapter never opens a network connection.
const entries: Entry[] = []
const tags: Tag[] = []
const payments: Payment[] = []

// Keep alias and keyword groups aligned with MerchantKeywordStrategy in the connected app.
const rules: [string[], RegExp][] = [
  [['카페', 'coffee'], /스타벅스|메가커피|커피|카페|starbucks|coffee|cafe/i],
  [['교통', 'transport'], /버스|택시|지하철|티머니|코레일|bus|taxi|subway|metro/i],
  [['식비', 'food'], /배달의민족|배민|맥도날드|식당|김밥|요기요|restaurant|meal|lunch|dinner/i],
  [['구독', 'subscriptions'], /넷플릭스|유튜브|스포티파이|netflix|youtube|spotify|streaming|cloud/i],
  [['쇼핑', 'shopping'], /쿠팡|무신사|다이소|올리브영/],
  [['편의점', 'convenience'], /편의점|cu|gs25|세븐일레븐/i],
  [['생활', 'household'], /마트|생활비|groceries|supermarket|household/i],
  [['공부', 'study'], /교보문고|강의|bookstore|course/i],
  [['급여', 'salary'], /급여|월급|봉급|salary|payroll|paycheck/i],
  [['판매', 'sales'], /판매|중고|sale|resale/i],
  [['프리랜스', 'freelance'], /프리랜스|프리랜서|외주|freelance|contract work/i],
]

function tagLinks(type: Entry['type'], ids: string[] = []) {
  if (ids.some((id) => !id) || new Set(ids).size !== ids.length)
    throw Error('비어 있거나 중복된 태그는 연결할 수 없습니다.')
  if (ids.some((id) => !tags.some((t) => t.id === id && t.type === type)))
    throw Error('거래와 같은 유형의 태그를 선택하세요.')
  return [...ids]
}

function validAmount(amount: number) {
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 999999999999999
}

function validDate(date: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    date >= '0001-01-01' &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  )
}

function updateTag(id: string, method: string, input: Tag) {
  const index = tags.findIndex((t) => t.id === id)
  const original = tags[index]
  if (method !== 'POST' && !original) throw Error('태그를 찾을 수 없습니다.')
  if (method === 'DELETE') {
    if (tags.some((t) => t.parentId === id)) throw Error('하위 태그를 먼저 이동하거나 삭제하세요.')
    for (const row of [...entries, ...payments]) row.tagIds = row.tagIds.filter((tag) => tag !== id)
    tags.splice(index, 1)
    return
  }
  const type = input.type ?? original?.type ?? 'EXPENSE'
  if (type !== 'INCOME' && type !== 'EXPENSE') throw Error('태그 유형은 수입 또는 지출이어야 합니다.')
  if (original && original.type !== type) throw Error('태그의 수입·지출 유형은 변경할 수 없습니다.')
  const tag: Tag = {
    id,
    type,
    name: input.name.trim(),
    color: input.color ?? original?.color ?? '#277C67',
    parentId: input.parentId || null,
  }
  if (!tag.name) throw Error('태그 이름을 입력하세요.')
  let parent = tag.parentId
  while (parent) {
    if (parent === id) throw Error('하위 태그를 상위 태그로 지정할 수 없습니다.')
    const ancestor = tags.find((t) => t.id === parent)
    if (!ancestor || ancestor.type !== type) throw Error('같은 유형의 상위 태그를 선택하세요.')
    parent = ancestor.parentId
  }
  if (index < 0) tags.push(tag)
  else tags[index] = tag
  return tag
}

function updatePayment(id: string, method: string, action: string, input: Payment) {
  const index = payments.findIndex((p) => p.id === id)
  const original = payments[index]
  if (method !== 'POST' && !original) throw Error('정기결제를 찾을 수 없습니다.')
  if (action === 'pause') {
    const paused = { ...original, active: false, nextDate: null }
    payments[index] = paused
    return paused
  }
  const type = input.type ?? original?.type ?? 'EXPENSE'
  if (type !== 'INCOME' && type !== 'EXPENSE') throw Error('수입 또는 지출을 선택하세요.')
  if (original && original.type !== type) throw Error('정기 거래의 수입·지출 구분은 변경할 수 없습니다.')
  if (!validDate(input.startDate)) throw Error('정기결제 시작일을 확인하세요.')
  if (!validAmount(input.amount)) throw Error('금액은 1원 이상 15자리 이하의 정수로 입력하세요.')
  if (input.cycle !== 'MONTHLY' && input.cycle !== 'YEARLY')
    throw Error('월간 또는 연간 주기를 선택하세요.')
  const payment: Payment = {
    ...input,
    id,
    type,
    tagIds: tagLinks(type, input.tagIds ?? original?.tagIds),
    name: input.name.trim(),
    active: input.active ?? original?.active ?? true,
    anchorDay: input.anchorDay ?? original?.anchorDay ?? Number(input.startDate.slice(-2)),
  }
  if (!payment.name || payment.name.length > 100) throw Error('정기결제 이름을 입력하세요.')
  if (!Number.isInteger(payment.anchorDay) || payment.anchorDay < 1 || payment.anchorDay > 31)
    throw Error('결제 기준일은 1~31일로 입력하세요.')
  payment.nextDate = nextDate(payment, today())
  if (index < 0) payments.push(payment)
  else payments[index] = payment
  return payment
}

function updateEntry(id: string, method: string, input: Entry) {
  const index = entries.findIndex((e) => e.id === id)
  if (method === 'DELETE') {
    if (index >= 0) entries.splice(index, 1)
    return
  }
  if (input.type !== 'INCOME' && input.type !== 'EXPENSE') throw Error('수입 또는 지출을 선택하세요.')
  if (
    !input.merchant.trim() ||
    !validDate(input.occurredOn) ||
    input.occurredOn > today() ||
    !validAmount(input.amount)
  )
    throw Error('상호명과 거래 날짜, 금액을 확인하세요.')
  if (
    input.recurringPaymentId != null &&
    !payments.some((p) => p.id === input.recurringPaymentId && p.type === input.type)
  )
    throw Error('중복된 값이 있거나 연결할 수 없는 항목입니다.')
  const entry = {
    ...input,
    tagIds: tagLinks(input.type, input.tagIds ?? []),
    note: input.note ?? '',
    recurringPaymentId: input.recurringPaymentId ?? null,
    merchant: input.merchant.trim(),
    id,
  }
  if (index < 0) entries.unshift(entry)
  else entries[index] = entry
  return entry
}

export async function request(path: string, method: string, body: unknown): Promise<unknown> {
  const [route, search] = path.split('?')
  const [resource, key, action] = route.split('/')
  const params = new URLSearchParams(search)
  if (resource === 'dashboard') return dashboard(entries, payments, tags, params)
  if (resource === 'csv') {
    const { csv } = await import('./csv')
    return csv(key, entries, body)
  }
  if (method === 'GET') {
    if (resource === 'transactions') {
      const rows = filtered(entries, tags, params)
      const page = Number(params.get('page') || 0),
        size = Number(params.get('size') || 20)
      return { items: rows.slice(page * size, (page + 1) * size), total: rows.length, page, size }
    }
    if (resource === 'tags' && key === 'suggestions') {
      const merchant = params.get('merchant') || ''
      const type = params.get('type') ?? 'EXPENSE'
      return tags.flatMap((t) => {
        if (t.type !== type) return []
        const rule = rules.find(([names]) => names.includes(t.name.toLowerCase()))
        const word = rule && merchant.match(rule[1])?.[0]
        return word ? [{ tagId: t.id, reason: '상호명에 ‘' + word + '’ 포함' }] : []
      })
    }
    if (resource === 'tags') return [...tags].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
    if (resource === 'recurring')
      return [...payments].sort((a, b) =>
        (a.nextDate || '9999-12-31').localeCompare(b.nextDate || '9999-12-31'),
      )
  } else {
    const id = key || crypto.randomUUID()
    if (resource === 'transactions') return updateEntry(id, method, body as Entry)
    if (resource === 'tags') return updateTag(id, method, body as Tag)
    if (resource === 'recurring') return updatePayment(id, method, action, body as Payment)
  }
  throw Error('데모에서 지원하지 않는 요청입니다.')
}
