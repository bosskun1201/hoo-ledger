import { useEffect, useRef, useState } from 'react'
import Chart from 'chart.js/auto'
import { won, shortDate, plusDays, type Dashboard, type Flow, type Tag } from './api'
import { monthLabel, t } from './language'

const forest = '#405b44'
const terracotta = '#aa4e34'
Chart.defaults.font.family = 'Libron, "Pretendard Variable", sans-serif'
Chart.defaults.color = '#635f50'

type Series = {
  label: string
  labels: string[]
  amounts: number[]
  color: string | string[]
  mode: 'line' | 'bar'
}
function Graph({ series }: { series: Series }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ticks = new Intl.NumberFormat(t('en-US', 'ko-KR'), {
      notation: 'compact',
      maximumFractionDigits: 1,
    })
    const chart = new Chart(canvas.current!, {
      type: series.mode,
      data: {
        labels: series.labels,
        datasets: [
          {
            label: series.label,
            data: series.amounts,
            borderRadius: 6,
            maxBarThickness: 42,
            borderColor: forest,
            borderWidth: series.mode === 'line' ? 2.5 : 0,
            backgroundColor: series.color,
            fill: true,
            pointRadius: series.amounts.length > 12 ? 0 : 3,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        animation: false,
        interaction: { intersect: false, mode: 'index' },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => won(Number(ctx.raw)) } },
        },
        scales: {
          y: {
            beginAtZero: series.mode === 'bar',
            border: { display: false },
            grid: { color: '#e3dbc9' },
            ticks: { maxTicksLimit: 5, callback: (n) => ticks.format(Number(n)) },
          },
          x: {
            border: { color: '#e3dbc9' },
            grid: { display: false },
            ticks: { maxRotation: 0, maxTicksLimit: 7 },
          },
        },
      },
    })
    return () => chart.destroy()
  }, [series])
  return (
    <div className="graph">
      <canvas ref={canvas} role="img" aria-label={series.label} />
    </div>
  )
}

function explainForecast(d: Dashboard) {
  if (d.projectUntil === d.today)
    return t('Current balance is all recorded income minus all recorded expenses.', d.explanation)
  const period = d.historyMonths === 1 ? 'last full month' : `last ${d.historyMonths} full months`
  const basis = d.historyMonths
    ? `One-time expenses averaged ${won(d.monthlyAverage)} per month over the ${period}. We spread that amount evenly across the days of each month.`
    : `There were no transactions in the last three full months, so the estimate for other expenses is ${won(0)}.`
  return t(
    `From tomorrow through ${d.projectUntil}, the forecast adds recurring income and subtracts recurring and estimated one-time expenses. ${basis}`,
    d.explanation,
  )
}

function signed(amount: number, type: Flow) {
  return (amount === 0 ? '' : type === 'INCOME' ? '+' : '−') + won(amount)
}

export function Analysis({
  data: d,
  tags,
  setUntil,
}: {
  data: Dashboard
  tags: Tag[]
  setUntil: (date: string) => void
}) {
  const [flow, setFlow] = useState<Flow>('EXPENSE')
  const income = flow === 'INCOME'
  const monthly = income ? t('Monthly income', '월별 수입') : t('Monthly expenses', '월별 지출')
  const byTag = income ? t('Income by tag', '태그별 수입') : t('Expenses by tag', '태그별 지출')
  const balance = t('Projected balance', '예상 잔액')
  const tagIndex = new Map(tags.filter((tag) => tag.type === flow).map((tag) => [tag.id, tag]))
  const breakdown = d.byTag.flatMap(({ tagId, amount }) => {
    const tag = tagIndex.get(tagId)
    return tag ? [{ tag, amount }] : []
  })
  return (
    <>
      <div className="flow-tabs" role="group" aria-label={t('Chart type', '분석할 거래 유형')}>
        <button type="button" aria-pressed={!income} onClick={() => setFlow('EXPENSE')}>
          {t('Expenses', '지출')}
        </button>
        <button type="button" aria-pressed={income} onClick={() => setFlow('INCOME')}>
          {t('Income', '수입')}
        </button>
      </div>
      <div className="grid-two">
        <section className="card pad">
          <h2>{monthly}</h2>
          <Graph
            series={{
              label: monthly,
              labels: d.monthly.map((m) => monthLabel(m.month, true)),
              amounts: d.monthly.map((m) => (income ? m.income : m.expense)),
              color: income ? forest : terracotta,
              mode: 'bar',
            }}
          />
        </section>
        <section className="card pad">
          <h2>{byTag}</h2>
          {breakdown.length ? (
            <Graph
              series={{
                label: byTag,
                labels: breakdown.map(({ tag }) => tag.name),
                amounts: breakdown.map(({ amount }) => amount),
                color: breakdown.map(({ tag }) => tag.color),
                mode: 'bar',
              }}
            />
          ) : (
            <div className="empty">
              {income
                ? t('No tagged income in this selection.', '태그가 연결된 수입이 없습니다.')
                : t('No tagged expenses in this selection.', '태그가 연결된 지출이 없습니다.')}
            </div>
          )}
          <small>
            {t(
              'Each tag shows the full amount of a transaction. Monthly totals count it once.',
              '각 태그에는 거래 전액이 표시되고 월별 합계에는 한 번만 더해집니다.',
            )}
          </small>
        </section>
      </div>
      <section id="forecast" className="card pad below">
        <div className="row">
          <h2>{balance}</h2>
          <select
            aria-label={t('Forecast period', '예측 기간')}
            value={Math.round((Date.parse(d.projectUntil) - Date.parse(d.today)) / 86400000)}
            onChange={(e) => setUntil(plusDays(d.today, Number(e.target.value)))}
          >
            {[1, 7, 30, 90, 180, 365].map((n) => (
              <option key={n} value={n}>
                {t(n === 1 ? '1 day' : n + ' days', n + '일 후')}
              </option>
            ))}
          </select>
        </div>
        <div className="projection-grid">
          <div>
            <Graph
              series={{
                label: balance,
                labels: d.forecast.map((p) => shortDate(p.date)),
                amounts: d.forecast.map((p) => p.balance),
                color: '#405b4418',
                mode: 'line',
              }}
            />
          </div>
          <div className="formula">
            <p>
              {t('Current balance', '현재 잔액')}
              <b>{won(d.currentBalance)}</b>
            </p>
            <p>
              {t('Recurring income', '예정된 정기 수입')}
              <b className="income">{signed(d.scheduledIncome, 'INCOME')}</b>
            </p>
            <p>
              {t('Recurring expenses', '예정된 정기 지출')}
              <b className="expense">{signed(d.scheduledExpense, 'EXPENSE')}</b>
            </p>
            <p>
              {t('Other expenses (est.)', '예상 비정기 지출')}
              <b className="expense">{signed(d.irregularExpense, 'EXPENSE')}</b>
            </p>
            <p>
              {t('Balance on ' + shortDate(d.projectUntil), shortDate(d.projectUntil) + ' 예상 잔액')}
              <b>{won(d.projectedBalance)}</b>
            </p>
          </div>
        </div>
        <p className="muted">{explainForecast(d)}</p>
        {!!d.upcoming.length && (
          <details>
            <summary>
              {t(`Upcoming transactions (${d.upcoming.length})`, `예정된 정기 거래 ${d.upcoming.length}건`)}
            </summary>
            {d.upcoming.map((o) => (
              <p className="row" key={o.date + o.recurringPaymentId}>
                <span>
                  <time dateTime={o.date}>{o.date}</time> · {o.name}
                </span>
                <b className={o.type === 'INCOME' ? 'income' : 'expense'}>{signed(o.amount, o.type)}</b>
              </p>
            ))}
          </details>
        )}
      </section>
    </>
  )
}
