import { useEffect, useRef } from 'react'
import Chart from 'chart.js/auto'
import { won, shortDate, plusDays, type Dashboard, type Tag } from './api'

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
            borderColor: '#08725f',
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
            grid: { color: '#eaf0ee' },
            ticks: {
              maxTicksLimit: 5,
              callback: (n) =>
                Math.abs(Number(n)) >= 10000 ? Number(n) / 10000 + '만' : Number(n).toLocaleString(),
            },
          },
          x: { grid: { display: false }, ticks: { maxRotation: 0, maxTicksLimit: 7 } },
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

export function Analysis({
  data: d,
  tags,
  setUntil,
}: {
  data: Dashboard
  tags: Tag[]
  setUntil: (date: string) => void
}) {
  const labels = d.byTag.map((row) => tags.find((t) => t.id === row.tagId))
  return (
    <>
      <div className="grid-two">
        <section className="card pad">
          <h2>월별 지출</h2>
          <Graph
            series={{
              label: '월별 지출',
              labels: d.monthly.map((m) => m.month.slice(2).replace('-', '.')),
              amounts: d.monthly.map((m) => m.expense),
              color: '#20937e',
              mode: 'bar',
            }}
          />
        </section>
        <section className="card pad">
          <h2>태그별 지출</h2>
          {labels.length ? (
            <Graph
              series={{
                label: '태그별 지출',
                labels: labels.map((t) => t?.name || '기타'),
                amounts: d.byTag.map((t) => t.amount),
                color: labels.map((t) => t?.color || '#859591'),
                mode: 'bar',
              }}
            />
          ) : (
            <div className="empty">태그가 연결된 지출이 없습니다.</div>
          )}
          <small>한 거래에 태그가 여러 개면 각 태그에 지출 전액이 표시됩니다.</small>
        </section>
      </div>
      <section id="forecast" className="card pad below">
        <div className="row">
          <h2>예상 잔액</h2>
          <select
            aria-label="예측 기간"
            value={Math.round((Date.parse(d.projectUntil) - Date.parse(d.today)) / 86400000)}
            onChange={(e) => setUntil(plusDays(d.today, Number(e.target.value)))}
          >
            {[1, 7, 30, 90, 180, 365].map((n) => (
              <option key={n} value={n}>
                {n}일 후
              </option>
            ))}
          </select>
        </div>
        <div className="projection-grid">
          <div>
            <Graph
              series={{
                label: '예상 잔액',
                labels: d.forecast.map((p) => shortDate(p.date)),
                amounts: d.forecast.map((p) => p.balance),
                color: '#27b29b18',
                mode: 'line',
              }}
            />
          </div>
          <div className="formula">
            <p>
              현재 잔액<b>{won(d.currentBalance)}</b>
            </p>
            <p>
              예정된 정기결제
              <b>
                {d.scheduledExpense > 0 && '−'}
                {won(d.scheduledExpense)}
              </b>
            </p>
            <p>
              예상 비정기 지출
              <b>
                {d.irregularExpense > 0 && '−'}
                {won(d.irregularExpense)}
              </b>
            </p>
            <p>
              {shortDate(d.projectUntil)} 예상 잔액<b>{won(d.projectedBalance)}</b>
            </p>
          </div>
        </div>
        <p className="muted">{d.explanation}</p>
        {!!d.upcoming.length && (
          <details>
            <summary>예정된 정기결제 {d.upcoming.length}건</summary>
            {d.upcoming.map((o) => (
              <p className="row" key={o.date + o.recurringPaymentId}>
                <span>
                  {o.date}　{o.name}
                </span>
                <b>{won(o.amount)}</b>
              </p>
            ))}
          </details>
        )}
      </section>
    </>
  )
}
