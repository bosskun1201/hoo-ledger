import { useState } from 'react'
import { Download, FileUp } from 'lucide-react'
import { api, errText, origin, won } from './api'
import { t, message } from './language'

type Result = {
  headers: string[]
  rows: {
    number: number
    merchant: string
    amount: number | null
    status: 'READY' | 'IMPORTED' | 'DUPLICATE' | 'ERROR'
    message: string
  }[]
}
type Mapping = Record<string, string>

export function CsvPage({ saved }: { saved: (message: string) => void }) {
  const columns = {
    occurredOn: t('Date', '거래일'),
    type: t('Type', '유형'),
    amount: t('Amount', '금액'),
    merchant: t('Name', '상호명'),
    note: t('Note (optional)', '메모 (선택)'),
  }
  const status = {
    READY: t('Ready', '가져오기 가능'),
    IMPORTED: t('Imported', '저장 완료'),
    DUPLICATE: t('Duplicate', '중복'),
    ERROR: t('Error', '오류'),
  }
  const exportLabel = t('Export all transactions', '전체 거래 내보내기')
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
    if (file.size > 1048576)
      return setError(t('Choose a file up to 1 MiB.', '1 MiB 이하 파일을 선택하세요.'))
    setBusy(true)
    try {
      const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        await file.arrayBuffer(),
      )
      const preview = await api<Result>('csv/preview', 'POST', { content: text })
      setContent(text)
      setMapping(
        Object.fromEntries(
          Object.keys(columns).map((key) => [key, preview.headers.includes(key) ? key : '']),
        ),
      )
      setResult(preview)
    } catch (e) {
      setError(
        e instanceof TypeError ? t('Choose a UTF-8 CSV file.', 'UTF-8 CSV 파일을 확인하세요.') : errText(e),
      )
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
      if (commit) {
        const count = next.rows.filter((r) => r.status === 'IMPORTED').length
        saved(t(count === 1 ? 'Imported 1 row.' : `Imported ${count} rows.`, count + '건을 저장했습니다.'))
      }
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="card pad csv">
      <div className="row">
        <h2>{t('Transaction file', '거래 파일')}</h2>
        {import.meta.env.MODE === 'pages' ? (
          <button className="outline" onClick={() => void downloadPreview()}>
            <Download size={16} />
            {exportLabel}
          </button>
        ) : (
          <a className="outline" href={origin + '/api/csv/export'}>
            <Download size={16} />
            {exportLabel}
          </a>
        )}
      </div>
      <p className="muted">
        {t(
          'Use the date (YYYY-MM-DD), type (INCOME or EXPENSE), amount in won, name and optional note. CSV files omit tags and schedule links.',
          '날짜(YYYY-MM-DD), 유형(수입·지출), 금액, 상호명, 메모를 옮깁니다. 태그와 정기 거래 연결은 제외됩니다.',
        )}
      </p>
      {import.meta.env.MODE === 'pages' && (
        <p>
          {t(
            'The demo reads files in your browser. Use the sample CSV below to try it with fictional transactions.',
            '데모에서는 브라우저에서만 파일을 읽습니다. 실제 금융 내역 대신 아래의 연습용 CSV를 사용하세요.',
          )}
        </p>
      )}
      <label className="upload">
        <FileUp size={26} />
        {t('Choose CSV file', 'CSV 파일 선택')}
        <small>{t('UTF-8 · up to 1 MiB and 1,000 rows', 'UTF-8 · 최대 1 MiB, 1,000행')}</small>
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={(e) => void read(e.target.files?.[0])}
        />
      </label>
      <p>
        <a className="link" href={t('./sample-en.csv', './sample.csv')} download>
          {t('Download sample CSV', '연습용 CSV 다운로드')}
        </a>
        {' · '}
        {t('Two valid rows and one example error.', '정상 2행과 오류 예시 1행이 있습니다.')}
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
                  <option value="">{t('Select column', '열 선택')}</option>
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
              {t('Preview', '미리보기')}
            </button>
            <button className="primary" disabled={busy || !ready} onClick={() => void send(true)}>
              {t(ready === 1 ? 'Import 1 row' : `Import ${ready} rows`, ready + '건 가져오기')}
            </button>
          </div>
          <p>
            {t(
              'Previously imported rows are skipped. Editing the file makes it a new import.',
              '같은 파일에서 이미 저장한 행은 건너뜁니다. 파일 내용이 바뀌면 새 파일로 처리합니다.',
            )}
          </p>
          {!!result.rows.length && (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t('Row', '행')}</th>
                    <th>{columns.merchant}</th>
                    <th>{columns.amount}</th>
                    <th>{t('Status', '상태')}</th>
                    <th>{t('Details', '설명')}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((r) => (
                    <tr key={r.number}>
                      <td>{r.number}</td>
                      <td>{r.merchant}</td>
                      <td>{r.amount !== null ? won(r.amount) : '–'}</td>
                      <td className={r.status === 'ERROR' ? 'expense' : 'income'}>{status[r.status]}</td>
                      <td>{message(r.message)}</td>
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
