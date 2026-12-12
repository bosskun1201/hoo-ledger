import { today, type Entry, type Payment, type Tag } from '../api'
import { dashboard, filtered, nextDate } from './calculations'

// Each page load gets a separate ledger. This adapter never opens a network connection.
const entries: Entry[] = []
const tags: Tag[] = []
const payments: Payment[] = []
const rules: Record<string, RegExp> = {
  카페: /스타벅스|메가커피|커피|카페|starbucks|coffee/i,
  교통: /버스|택시|지하철|티머니|코레일/,
  식비: /배달의민족|배민|맥도날드|식당|김밥|요기요/,
  구독: /넷플릭스|유튜브|스포티파이|netflix|youtube|spotify/i,
  쇼핑: /쿠팡|무신사|다이소|올리브영/,
  편의점: /편의점|cu|gs25|세븐일레븐/i,
}

function updateTag(id: string, method: string, input: Tag) {
  const index = tags.findIndex((t) => t.id === id)
  if (method === 'DELETE') {
    if (tags.some((t) => t.parentId === id)) throw Error('하위 태그를 먼저 이동하거나 삭제하세요.')
    entries.forEach((entry) => {
      entry.tagIds = entry.tagIds.filter((tag) => tag !== id)
    })
    if (index >= 0) tags.splice(index, 1)
    return
  }
  const tag: Tag = { id, name: input.name.trim(), color: input.color, parentId: input.parentId || null }
  if (!tag.name) throw Error('태그 이름을 입력하세요.')
  let parent = tag.parentId
  while (parent) {
    if (parent === id) throw Error('하위 태그를 상위 태그로 지정할 수 없습니다.')
    parent = tags.find((t) => t.id === parent)?.parentId || null
  }
  if (index < 0) tags.push(tag)
  else tags[index] = tag
  return tag
}

function updatePayment(id: string, action: string, input: Payment) {
  const index = payments.findIndex((p) => p.id === id)
  if (action === 'pause') {
    const paused = { ...payments[index], active: false, nextDate: null }
    payments[index] = paused
    return paused
  }
  const payment: Payment = {
    ...input,
    id,
    name: input.name.trim(),
    active: input.active ?? true,
    anchorDay: input.anchorDay ?? Number(input.startDate.slice(-2)),
  }
  if (!payment.name) throw Error('정기결제 이름을 입력하세요.')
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
  if (
    !input.merchant.trim() ||
    input.occurredOn > today() ||
    !Number.isSafeInteger(input.amount) ||
    input.amount <= 0
  )
    throw Error('상호명과 거래 날짜, 금액을 확인하세요.')
  const entry = {
    ...input,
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
      return tags.flatMap((t) => {
        const word = rules[t.name] instanceof RegExp && merchant.match(rules[t.name])?.[0]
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
    if (resource === 'recurring') return updatePayment(id, action, body as Payment)
  }
  throw Error('데모에서 지원하지 않는 요청입니다.')
}
