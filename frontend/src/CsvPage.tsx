import { useState } from 'react'
import { Download, FileUp } from 'lucide-react'
import { api, errText, origin, won } from './api'

const columns = {
  occurredOn: '거래일',
  type: '유형',
  amount: '금액',
  merchant: '상호명',
  note: '메모 (선택)',
}
const status = { READY: '가져오기 가능', IMPORTED: '저장 완료', DUPLICATE: '중복', ERROR: '오류' }
type Result = {
  headers: string[]
  rows: {
    number: number
    merchant: string
    amount: number | null
    status: keyof typeof status
    message: string
  }[]
}
type Mapping = Record<string, string>

export function CsvPage({ saved }: { saved: (message: string) => void }) {
  const [content, setContent] = useState('')
  const [mapping, setMapping] = useState<Mapping>({})
  const [result, setResult] = useState<Result>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const ready = result?.rows.filter((r) => r.status === 'READY').length || 0

  async function downloadPreview() {
    const data = await api<string>('csv/export')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }))
    link.download = 'hoo-ledger-demo.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  async function read(file?: File) {
    setError('')
    setResult(undefined)
    setContent('')
    if (!file) return
    if (file.size > 1048576) return setError('1 MiB 이하 파일을 선택하세요.')
    setBusy(true)
    try {
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer())
      const preview = await api<Result>('csv/preview', 'POST', { content: text })
      setContent(text)
      setMapping(
        Object.fromEntries(
          Object.keys(columns).map((key) => [key, preview.headers.includes(key) ? key : '']),
        ),
      )
      setResult(preview)
    } catch (e) {
      setError(e instanceof TypeError ? 'UTF-8 CSV 파일을 확인하세요.' : errText(e))
    } finally {
      setBusy(false)
    }
  }

  async function send(commit: boolean) {
    setBusy(true)
    setError('')
    try {
      const next = await api<Result>(commit ? 'csv/commit' : 'csv/preview', 'POST', { content, mapping })
      setResult(next)
      if (commit) saved(next.rows.filter((r) => r.status === 'IMPORTED').length + '건을 저장했습니다.')
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="card pad csv">
      <div className="row">
        <h2>거래 파일</h2>
        {import.meta.env.MODE === 'pages' ? (
          <button className="outline" onClick={() => void downloadPreview()}>
            <Download size={16} />
            전체 거래 내보내기
          </button>
        ) : (
          <a className="outline" href={origin + '/api/csv/export'}>
            <Download size={16} />
            전체 거래 내보내기
          </a>
        )}
      </div>
      <p className="muted">
        날짜(YYYY-MM-DD), 유형(수입·지출), 금액, 상호명, 메모를 옮깁니다. 태그와 정기결제 연결은 제외됩니다.
      </p>
      {import.meta.env.MODE === 'pages' && (
        <p>데모에서는 브라우저에서만 파일을 읽습니다. 실제 금융 내역 대신 아래의 연습용 CSV를 사용하세요.</p>
      )}
      <label className="upload">
        <FileUp size={26} />
        CSV 파일 선택 <small>UTF-8 · 최대 1 MiB, 1,000행</small>
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={(e) => void read(e.target.files?.[0])}
        />
      </label>
      <p>
        <a className="link" href="./sample.csv" download>
          연습용 CSV 다운로드
        </a>
      </p>
      {error && <div role="alert">{error}</div>}
      {result && (
        <>
          <div className="mapping">
            {Object.entries(columns).map(([key, label]) => (
              <label key={key}>
                {label}
                <select
                  disabled={busy}
                  value={mapping[key]}
                  onChange={(e) => {
                    setMapping({ ...mapping, [key]: e.target.value })
                    setResult({ ...result, rows: [] })
                  }}
                >
                  <option value="">열 선택</option>
                  {result.headers.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="actions">
            <button
              className="outline"
              disabled={busy || Object.keys(columns).some((k) => k !== 'note' && !mapping[k])}
              onClick={() => void send(false)}
            >
              미리보기
            </button>
            <button className="primary" disabled={busy || !ready} onClick={() => void send(true)}>
              {ready}건 가져오기
            </button>
          </div>
          <p>같은 파일에서 이미 저장한 행은 건너뜁니다. 파일 내용이 바뀌면 새 파일로 처리합니다.</p>
          {!!result.rows.length && (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>행</th>
                    <th>상호명</th>
                    <th>금액</th>
                    <th>상태</th>
                    <th>설명</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((r) => (
                    <tr key={r.number}>
                      <td>{r.number}</td>
                      <td>{r.merchant}</td>
                      <td>{r.amount !== null ? won(r.amount) : '–'}</td>
                      <td className={r.status === 'ERROR' ? 'expense' : 'income'}>{status[r.status]}</td>
                      <td>{r.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}
