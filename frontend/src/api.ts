import { t, message } from './language'

export const origin = import.meta.env?.VITE_API_ORIGIN || ''
let csrf = ''

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  // The Pages build has no remote API. Production builds omit this adapter entirely.
  if (import.meta.env?.MODE === 'pages') {
    const { request } = await import('./pages/adapter')
    return request(path, method, body) as Promise<T>
  }
  const response = await fetch(origin + '/api/' + path, {
    method,
    credentials: 'include',
    headers: method === 'GET' ? {} : { 'X-CSRF-TOKEN': csrf, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.text()
  if ([401, 403].includes(response.status)) {
    window.dispatchEvent(new Event('session-ended'))
    throw Error('세션이 만료되었습니다. 다시 로그인해 주세요.')
  }
  const result = data && response.headers.get('content-type')?.includes('json') ? JSON.parse(data) : null
  if (!response.ok) throw Error(result?.message || '요청을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.')
  return result as T
}

export async function session() {
  const status = await api<{ email: string | null; csrf: string }>('session')
  csrf = status.csrf
  return status.email
}

export type Flow = 'EXPENSE' | 'INCOME'
export type Tag = { type: Flow; id: string; name: string; parentId: string | null; color: string }
export type Payment = {
  type: Flow
  tagIds: string[]
  id: string
  name: string
  amount: number
  cycle: 'MONTHLY' | 'YEARLY'
  anchorDay: number
  startDate: string
  nextDate: string | null
  active: boolean
}
export type Entry = {
  id: string
  merchant: string
  note: string
  type: Flow
  amount: number
  occurredOn: string
  tagIds: string[]
  recurringPaymentId: string | null
}
export type Entries = { items: Entry[]; total: number; page: number; size: number }
export type Dashboard = {
  today: string
  from: string
  to: string
  projectUntil: string
  income: number
  expense: number
  daily: { date: string; income: number; expense: number }[]
  monthly: { month: string; income: number; expense: number }[]
  byTag: { tagId: string; amount: number }[]
  currentBalance: number
  projectedBalance: number
  historyMonths: number
  monthlyAverage: number
  scheduledIncome: number
  scheduledExpense: number
  irregularExpense: number
  forecast: { date: string; balance: number }[]
  explanation: string
  upcoming: {
    type: Flow
    tagIds: string[]
    recurringPaymentId: string
    name: string
    date: string
    amount: number
  }[]
}

export const won = (amount: number) =>
  t(
    (amount < 0 ? '−' : '') + '₩' + Math.abs(amount).toLocaleString('en-US'),
    amount.toLocaleString('ko-KR') + '원',
  )
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export const shortDate = (date: string) =>
  t(dateFormat.format(new Date(date)), date.slice(5).replace('-', '.'))
export const plusDays = (date: string, offset: number) =>
  new Date(Date.parse(date) + offset * 86400000).toISOString().slice(0, 10)
export const monthAt = (month: string, offset: number) => {
  const date = new Date(month + '-01')
  date.setUTCMonth(date.getUTCMonth() + offset)
  return date.toISOString().slice(0, 7)
}
export const lastDay = (month: string) => plusDays(monthAt(month, 1) + '-01', -1)
export const errText = (e: unknown) => message(e instanceof Error ? e.message : '연결을 확인해 주세요.')
