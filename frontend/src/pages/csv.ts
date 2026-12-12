import Papa from 'papaparse'
import { today, type Entry } from '../api'

const processed = new Set<string>()
const fields = ['type', 'amount', 'occurredOn', 'merchant', 'note']
type Upload = { content: string; mapping?: Record<string, string> }

export async function csv(action: string, entries: Entry[], body: unknown) {
  if (action === 'export') {
    const data = entries.map((e) => [e.type, e.amount, e.occurredOn, e.merchant, e.note])
    return '\uFEFF' + Papa.unparse({ fields, data }, { escapeFormulae: /^[=+\-@\t\r＝＋－＠]/ })
  }
  const { content, mapping } = body as Upload
  const input = Papa.parse<string[]>(content, { delimiter: ',', skipEmptyLines: true })
  if (input.errors.length || !input.data.length) throw Error('CSV 파일의 형식을 확인하세요.')
  const [headers, ...rows] = input.data
  if (new Set(headers).size !== headers.length || headers.some((h) => !h.trim()))
    throw Error('첫 줄에는 중복되거나 비어 있는 열 이름이 없어야 합니다.')
  if (rows.length > 1000) throw Error('한 번에 1,000행까지 가져올 수 있습니다.')
  const ids = fields.map((field) => headers.indexOf(mapping ? mapping[field] : field))
  if (ids.slice(0, 4).includes(-1)) return { headers, rows: [] }
  if (new Set(ids).size !== ids.length) throw Error('각 항목에 서로 다른 열을 연결하세요.')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content))
  const prefix = Array.from(new Uint8Array(digest)).join('.') + ':'
  return {
    headers,
    rows: rows.map((row, i) => {
      const [kind, raw, occurredOn, merchant, note] = ids.map((id) => row[id]?.trim() || '')
      const type = /^(수입|income)$/i.test(kind)
        ? 'INCOME'
        : /^(지출|expense)$/i.test(kind)
          ? 'EXPENSE'
          : null
      const amount = Number(/^\d{1,3}(,\d{3})+$/.test(raw) ? raw.replaceAll(',', '') : raw)
      const number = i + 2,
        key = prefix + number
      const result = (status: string, message: string) => ({
        number,
        merchant,
        amount: Number.isFinite(amount) ? amount : null,
        status,
        message,
      })
      if (processed.has(key)) return result('DUPLICATE', '이 파일에서 이미 가져온 행입니다.')
      if (row.length !== headers.length || !type || !merchant || merchant.length > 100 || note.length > 500)
        return result('ERROR', '열 개수, 유형, 상호명과 메모를 확인하세요.')
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > 999999999999999)
        return result('ERROR', '금액은 1원 이상 15자리 이하의 정수로 입력하세요.')
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) ||
        !Number.isFinite(Date.parse(occurredOn)) ||
        new Date(occurredOn).toISOString().slice(0, 10) !== occurredOn ||
        occurredOn > today()
      )
        return result('ERROR', '거래일을 확인하세요.')
      if (action === 'preview') return result('READY', '가져올 수 있습니다.')
      entries.unshift({
        id: crypto.randomUUID(),
        type,
        amount,
        merchant,
        occurredOn,
        note,
        tagIds: [],
        recurringPaymentId: null,
      })
      processed.add(key)
      return result('IMPORTED', '저장했습니다.')
    }),
  }
}
