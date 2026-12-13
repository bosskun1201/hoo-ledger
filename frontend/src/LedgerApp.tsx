import { useEffect, useState, type ReactNode } from 'react'
import {
  BarChart3,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  LogOut,
  Plus,
  Repeat2,
  Tags,
} from 'lucide-react'
import {
  api,
  errText,
  lastDay,
  monthAt,
  today,
  type Tag,
  type Payment,
  type Dashboard,
  type Entries,
} from './api'
import { LedgerView, Filters, Summary } from './LedgerView'
import { Analysis } from './Analysis'
import { Editor, type Edit } from './Editor'
import { PaymentList, TagList } from './Management'
import { t, monthLabel } from './language'
import { sampleName, sampleSearch } from './demo'
import { CsvPage } from './CsvPage'

const tabs = [
  ['가계부', CalendarDays, 'Ledger'],
  ['분석', BarChart3, 'Analysis'],
  ['정기 거래', Repeat2, 'Recurring'],
  ['태그', Tags, 'Tags'],
  ['CSV', FileSpreadsheet, 'CSV'],
] as const
type Tab = (typeof tabs)[number][0]
type Snapshot = { tags: Tag[]; payments: Payment[]; dashboard: Dashboard; entries: Entries }
type Props = { email: string; brand: ReactNode; languages: ReactNode; logout: () => Promise<void> }

export function LedgerApp({ email, brand, languages, logout }: Props) {
  const [tab, setTab] = useState<Tab>('가계부')
  const [month, setMonth] = useState(today().slice(0, 7))
  const [day, setDay] = useState('')
  const [range, setRange] = useState({ from: monthAt(month, -5) + '-01', to: lastDay(month) })
  const [filters, setFilters] = useState({ merchant: '', tagIds: '' })
  const [projectUntil, setUntil] = useState('')
  const [page, setPage] = useState(0)
  const sample = email.startsWith('sample-') && email.endsWith('@example.test')
  const [raw, setSnapshot] = useState<Snapshot>()
  const snapshot = sample && raw ? localizeSample(raw) : raw
  const [edit, setEdit] = useState<Edit>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [version, refresh] = useState(0)
  const [loading, setLoading] = useState(false)
  const analysis = tab === '분석'
  const calendar = tab === '가계부'
  const period = analysis ? range : { from: month + '-01', to: lastDay(month) }
  const query = new URLSearchParams(period)
  if (filters.merchant) query.set('merchant', sample ? sampleSearch(filters.merchant) : filters.merchant)
  if (filters.tagIds) query.set('tagIds', filters.tagIds)
  const report = query.toString() + (projectUntil ? '&projectUntil=' + projectUntil : '')
  if (calendar && day) {
    query.set('from', day)
    query.set('to', day)
  }
  const list = query.toString() + '&page=' + page + '&size=8'

  // Re-query only after successful writes. Discard late responses after a filter change.
  useEffect(() => {
    let current = true
    setLoading(true)
    setError('')
    Promise.all([
      api<Tag[]>('tags'),
      api<Payment[]>('recurring'),
      api<Dashboard>('dashboard?' + report),
      api<Entries>('transactions?' + list),
    ])
      .then(([tags, payments, dashboard, entries]) => {
        if (!current) return
        if (entries.total <= page * entries.size && page > 0) {
          setPage(page - 1)
          return
        }
        setSnapshot({ tags, payments, dashboard, entries })
      })
      .catch((e) => {
        if (current) setError(errText(e))
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [report, list, version, page])

  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 2600)
    return () => clearTimeout(id)
  }, [notice])

  function goto(next: Tab) {
    setPage(0)
    setDay('')
    setTab(next)
    window.scrollTo(0, 0)
  }
  function changeMonth(m: string) {
    setMonth(m)
    setDay('')
    setPage(0)
  }
  function saved(message: string, date?: string) {
    if (edit?.kind === 'tag') setFilters({ ...filters, tagIds: '' })
    if (date && calendar) {
      changeMonth(date.slice(0, 7))
      setFilters({ merchant: '', tagIds: '' })
      if (day && date === day) setDay(date)
    }
    setEdit(undefined)
    setNotice(message)
    refresh((n) => n + 1)
  }
  const add = () =>
    setEdit(
      tab === '태그'
        ? { kind: 'tag' }
        : tab === '정기 거래'
          ? { kind: 'payment' }
          : { kind: 'entry', date: day && day <= today() ? day : today() },
    )
  const pages = import.meta.env.MODE === 'pages'
  return (
    <>
      <header>
        <div className="wrap topbar">
          {brand}
          <nav>
            {tabs.map(([label, Icon, en]) => (
              <button
                key={label}
                onClick={() => goto(label)}
                aria-current={label === tab ? 'page' : undefined}
              >
                <Icon size={18} />
                {t(en, label)}
              </button>
            ))}
          </nav>
          <div className="account">
            {languages}
            <span className="avatar">{sample ? 'H' : email[0].toUpperCase()}</span>
            <span title={pages ? undefined : email}>
              {pages
                ? t('Sample ledger', '샘플 가계부')
                : sample
                  ? t('Sample account', '체험 계정')
                  : email}
            </span>
            {pages ? (
              <button
                className="outline compact"
                onClick={() => {
                  if (
                    confirm(
                      t(
                        'Discard your changes and reset the sample ledger?',
                        '변경 사항을 지우고 샘플 가계부를 다시 열까요?',
                      ),
                    )
                  )
                    void logout()
                }}
              >
                {t('Reset', '초기화')}
              </button>
            ) : (
              <button
                className="icon"
                title={t('Sign out', '로그아웃')}
                aria-label={t('Sign out', '로그아웃')}
                onClick={() => {
                  if (
                    !sample ||
                    confirm(
                      t(
                        'You won’t be able to reopen this sample. Sign out?',
                        '체험 계정은 다시 열 수 없습니다. 로그아웃할까요?',
                      ),
                    )
                  )
                    void logout().catch((e) => setError(errText(e)))
                }}
              >
                <LogOut size={18} />
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="wrap workspace">
        <div className="heading">
          {calendar ? (
            <div className="datebar">
              <h1>{monthLabel(month)}</h1>
              <button
                className="icon"
                aria-label={t('Previous month', '이전 달')}
                onClick={() => changeMonth(monthAt(month, -1))}
              >
                <ChevronLeft />
              </button>
              <button
                className="icon"
                aria-label={t('Next month', '다음 달')}
                onClick={() => changeMonth(monthAt(month, 1))}
              >
                <ChevronRight />
              </button>
              <button className="outline compact" onClick={() => changeMonth(today().slice(0, 7))}>
                {t('This month', '이번 달')}
              </button>
            </div>
          ) : (
            <h1>
              {
                {
                  분석: t('Income & expenses', '소비 분석'),
                  '정기 거래': t('Recurring transactions', '정기 거래'),
                  태그: t('Manage tags', '태그 관리'),
                  CSV: t('Import & export CSV', 'CSV 가져오기 · 내보내기'),
                }[tab]
              }
            </h1>
          )}
          {tab !== 'CSV' && (
            <button
              className="primary"
              aria-label={calendar || analysis ? t('Add transaction', '거래 추가') : undefined}
              onClick={add}
              disabled={!snapshot}
            >
              <Plus size={19} />
              {tab === '태그' ? (
                t('Add tag', '태그 추가')
              ) : tab === '정기 거래' ? (
                t('Add schedule', '정기 거래 추가')
              ) : (
                <span>
                  {t('Add', '거래 추가')}
                  <span className="entry-suffix">{t(' transaction', '')}</span>
                </span>
              )}
            </button>
          )}
        </div>
        {error && (
          <div role="alert">
            {error}{' '}
            <button className="link" onClick={() => refresh((v) => v + 1)}>
              {t('Try again', '다시 시도')}
            </button>
          </div>
        )}
        {!snapshot && !error && <div className="wait">{t('Loading…', '데이터를 불러오는 중…')}</div>}
        {snapshot && (
          <div aria-busy={loading}>
            {(calendar || analysis) && (
              <>
                <Summary data={snapshot.dashboard} analysis={analysis} open={() => goto('분석')} />
                <Filters
                  tags={snapshot.tags}
                  value={filters}
                  onApply={(value) => {
                    setFilters(value)
                    setPage(0)
                    setDay('')
                  }}
                  range={analysis ? range : undefined}
                  onRange={(value) => {
                    setRange(value)
                    setPage(0)
                  }}
                />
              </>
            )}
            {analysis && <Analysis data={snapshot.dashboard} tags={snapshot.tags} setUntil={setUntil} />}
            {(calendar || analysis) && (
              <LedgerView
                {...snapshot}
                calendar={calendar}
                day={day}
                select={(date) => {
                  setDay(date)
                  setPage(0)
                }}
                changePage={setPage}
                edit={setEdit}
              />
            )}
            {tab === '정기 거래' && (
              <PaymentList tags={snapshot.tags} items={snapshot.payments} edit={setEdit} saved={saved} />
            )}
            {tab === '태그' && <TagList tags={snapshot.tags} edit={setEdit} />}
            {tab === 'CSV' && <CsvPage saved={saved} />}
            {edit && (
              <Editor
                edit={edit}
                tags={snapshot.tags}
                payments={snapshot.payments}
                close={() => setEdit(undefined)}
                saved={saved}
              />
            )}
          </div>
        )}
      </main>
      {notice && (
        <div role="status" className="toast">
          <Check size={18} />
          {notice}
        </div>
      )}
    </>
  )
}

function localizeSample({ tags, payments, entries, dashboard }: Snapshot): Snapshot {
  const label = <T extends { name: string; id: string }>(item: T) => ({
    ...item,
    name: sampleName(item.id, item.name),
  })
  return {
    tags: tags.map(label),
    payments: payments.map(label),
    entries: {
      ...entries,
      items: entries.items.map((row) => ({ ...row, merchant: sampleName(row.id, row.merchant) })),
    },
    dashboard: {
      ...dashboard,
      upcoming: dashboard.upcoming.map((row) => ({
        ...row,
        name: sampleName(row.recurringPaymentId, row.name),
      })),
    },
  }
}
