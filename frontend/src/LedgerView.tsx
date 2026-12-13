import { useEffect, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ChartNoAxesCombined,
  Wallet,
  RotateCcw,
  Search,
  Receipt,
  Repeat2,
  X,
} from 'lucide-react'
import { shortDate, today, won, plusDays, type Dashboard, type Entries, type Tag } from './api'
import { t } from './language'
import type { Edit } from './Editor'

export function Summary({
  data: d,
  analysis,
  open,
}: {
  data: Dashboard
  analysis: boolean
  open: () => void
}) {
  const stats = [
    [t('Current balance', '현재 잔액'), d.currentBalance, Wallet, 'balance'],
    [
      analysis ? t('Total income', '기간 수입') : t('Monthly income', '월 수입'),
      d.income,
      ArrowDownLeft,
      'income',
    ],
    [
      analysis ? t('Total expenses', '기간 지출') : t('Monthly expenses', '월 지출'),
      d.expense,
      ArrowUpRight,
      'expense',
    ],
  ] as const
  return (
    <section className="summary card" aria-label={t('Summary', '요약')}>
      {stats.map(([label, value, Icon, tone]) => (
        <div key={label} className={'stat ' + tone}>
          <span>
            <Icon size={17} />
            {label}
          </span>
          <strong>{won(value)}</strong>
        </div>
      ))}
      <button
        className="stat projection"
        onClick={
          analysis
            ? () => document.getElementById('forecast')?.scrollIntoView({ behavior: 'smooth' })
            : open
        }
      >
        <span>
          <ChartNoAxesCombined size={17} />
          {t('Projected · ' + shortDate(d.projectUntil), shortDate(d.projectUntil) + ' 예상 잔액')}
          <ChevronRight size={14} />
        </span>
        <strong>{won(d.projectedBalance)}</strong>
      </button>
    </section>
  )
}

type Criteria = { merchant: string; tagIds: string }
type Period = { from: string; to: string }
type FiltersProps = {
  tags: Tag[]
  value: Criteria
  onApply: (value: Criteria) => void
  range?: Period
  onRange: (value: Period) => void
}

export function Filters({ tags, value, onApply, range, onRange }: FiltersProps) {
  const [text, setText] = useState(value.merchant)
  useEffect(() => setText(value.merchant), [value.merchant])
  return (
    <form
      className="filters"
      onSubmit={(e) => {
        e.preventDefault()
        onApply({ ...value, merchant: text.trim() })
        if (range) {
          const fields = new FormData(e.currentTarget)
          onRange({ from: String(fields.get('from')), to: String(fields.get('to')) })
        }
      }}
    >
      {range && (
        <div className="dates">
          <input
            type="date"
            aria-label={t('Start date', '시작일')}
            name="from"
            required
            defaultValue={range.from}
            max="9999-12-31"
          />
          <span>–</span>
          <input
            type="date"
            name="to"
            aria-label={t('End date', '종료일')}
            required
            defaultValue={range.to}
            max="9999-12-31"
          />
        </div>
      )}
      <label className="find">
        <Search size={17} />
        <input
          type="search"
          aria-label={t('Search transactions', '상호명 검색')}
          value={text}
          maxLength={100}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('Search', '상호명 검색')}
        />
      </label>
      <select
        aria-label={t('Filter by tag', '태그 필터')}
        value={value.tagIds}
        onChange={(e) => onApply({ merchant: text, tagIds: e.target.value })}
      >
        <option value="">{t('All tags', '전체 태그')}</option>
        {(['EXPENSE', 'INCOME'] as const).map((type) => {
          const group = tags.filter((tag) => tag.type === type)
          return group.length ? (
            <optgroup key={type} label={type === 'INCOME' ? t('Income', '수입') : t('Expenses', '지출')}>
              {group.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </optgroup>
          ) : null
        })}
      </select>
      <button className="outline">{t('Search', '조회')}</button>
      {(value.merchant || value.tagIds) && (
        <button
          type="button"
          className="icon"
          aria-label={t('Clear search', '검색 초기화')}
          title={t('Clear search', '검색 초기화')}
          onClick={() => {
            setText('')
            onApply({ merchant: '', tagIds: '' })
          }}
        >
          <RotateCcw size={17} />
        </button>
      )}
      {!range && (
        <span className="legend">
          <i />
          {t('Income', '수입')}
          <i />
          {t('Expenses', '지출')}
        </span>
      )}
    </form>
  )
}

function CalendarAmount({ amount, income = false }: { amount: number; income?: boolean }) {
  const sign = income ? '+' : '−'
  const compact = new Intl.NumberFormat(t('en-US', 'ko-KR'), {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount)
  return (
    <small className={income ? 'income' : 'expense'} title={sign + won(amount)}>
      <span className="exact">
        {sign}
        {amount.toLocaleString('ko-KR')}
      </span>
      <span className="abbreviated">
        {sign}
        {compact}
      </span>
    </small>
  )
}

function Calendar({ data, day, select }: { data: Dashboard; day: string; select: (date: string) => void }) {
  const offset = new Date(data.from).getUTCDay()
  const count = Math.ceil((offset + Number(data.to.slice(-2))) / 7) * 7
  const daily = new Map(data.daily.map((d) => [d.date, d]))
  return (
    <section className="calendar card" aria-label={t('Monthly transactions', '월별 거래 달력')}>
      {Array.from(t('Sun Mon Tue Wed Thu Fri Sat', '일 월 화 수 목 금 토').split(' '), (w) => (
        <b key={w}>{w}</b>
      ))}
      {Array.from({ length: count }, (_, i) => {
        const date = plusDays(data.from, i - offset)
        const d = daily.get(date)
        if (date < data.from || date > data.to) return <div className="other" key={date} />
        return (
          <button
            key={date}
            aria-label={date}
            aria-description={
              d
                ? [d.income && '+' + won(d.income), d.expense && '−' + won(d.expense)]
                    .filter(Boolean)
                    .join(', ')
                : undefined
            }
            className={date === today() ? 'today' : ''}
            aria-pressed={day === date}
            onClick={() => select(day === date ? '' : date)}
          >
            <span>{Number(date.slice(-2))}</span>
            {!!d?.income && <CalendarAmount amount={d.income} income />}
            {!!d?.expense && <CalendarAmount amount={d.expense} />}
          </button>
        )
      })}
    </section>
  )
}

export function Chip({ tag }: { tag: Tag }) {
  return (
    <span className="chip" style={{ background: tag.color + '15' }}>
      <i style={{ background: tag.color }} />
      {tag.name}
    </span>
  )
}

type ViewProps = {
  calendar: boolean
  dashboard: Dashboard
  entries: Entries
  tags: Tag[]
  day: string
  select: (day: string) => void
  changePage: (page: number) => void
  edit: (edit: Edit) => void
}

export function LedgerView({
  calendar,
  dashboard,
  entries,
  tags,
  day,
  select,
  changePage,
  edit,
}: ViewProps) {
  const { items, total, page, size } = entries
  const pages = Math.ceil(total / size)
  return (
    <div className={calendar ? 'split' : 'below'}>
      {calendar && <Calendar data={dashboard} day={day} select={select} />}
      <section className="card history">
        <div className="row">
          <h2>
            {day ? t('On ' + shortDate(day), shortDate(day) + ' 거래') : t('Transactions', '거래 내역')}{' '}
            <small>
              {total.toLocaleString()}
              {t('', '건')}
            </small>
          </h2>
          {day && (
            <button className="link" onClick={() => select('')}>
              {t('Full month', '월 전체')}
              <X size={14} />
            </button>
          )}
        </div>
        {!items.length && (
          <div className="empty">
            <Receipt />
            <b>{t('No transactions', '거래 내역이 없습니다')}</b>
            <small>
              {t(
                'Try a different date, clear the filters or add a transaction.',
                '날짜나 검색 조건을 바꾸거나 거래를 추가해 보세요.',
              )}
            </small>
          </div>
        )}
        {items.map((item) => {
          const income = item.type === 'INCOME'
          const attached = tags.filter((t) => item.tagIds.includes(t.id))
          return (
            <button className="entry" key={item.id} onClick={() => edit({ kind: 'entry', item })}>
              <span className="daystamp">{shortDate(item.occurredOn)}</span>
              <span className="details">
                <b>
                  {item.recurringPaymentId && <Repeat2 size={13} />} {item.merchant}
                </b>
                <span>
                  {attached.map((t) => (
                    <Chip tag={t} key={t.id} />
                  ))}
                </span>
              </span>
              <strong className={income ? 'income' : 'expense'}>
                {income ? '+' : '−'}
                {won(item.amount)}
              </strong>
            </button>
          )
        })}
        {pages > 1 && (
          <div className="pager">
            <button
              className="icon"
              aria-label={t('Previous page', '이전 페이지')}
              disabled={page === 0}
              onClick={() => changePage(page - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            {page + 1} / {pages}
            <button
              className="icon"
              aria-label={t('Next page', '다음 페이지')}
              disabled={page + 1 >= pages}
              onClick={() => changePage(page + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
