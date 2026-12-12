import { useState } from 'react'
import { Pause, Pencil, Play, Repeat2, Tags } from 'lucide-react'
import { api, won, errText, type Payment, type Tag } from './api'
import { Chip } from './LedgerView'
import type { Edit } from './Editor'

type Open = { edit: (edit: Edit) => void }
export function PaymentList({
  items,
  edit,
  saved,
}: Open & { items: Payment[]; saved: (message: string) => void }) {
  const [error, setError] = useState('')
  async function toggle(item: Payment) {
    try {
      setError('')
      const { id, name, cycle, amount, anchorDay, startDate } = item
      if (item.active) await api('recurring/' + id + '/pause', 'PATCH')
      else await api('recurring/' + id, 'PUT', { name, cycle, amount, anchorDay, startDate, active: true })
      saved(item.active ? '일정을 중지했습니다.' : '일정을 재개했습니다.')
    } catch (e) {
      setError(errText(e))
    }
  }
  return (
    <section className="card pad">
      <p className="muted">예정일은 잔액 예측에만 반영됩니다. 결제가 끝났다면 실제 거래로 기록하세요.</p>
      {error && <div role="alert">{error}</div>}
      {!items.length && (
        <div className="empty">
          <Repeat2 />
          정기결제를 추가해 보세요.
        </div>
      )}
      {items.map((p) => (
        <div className="manage" key={p.id}>
          <div>
            <h3>{p.name}</h3>
            <small>
              {p.cycle === 'MONTHLY' ? '매월' : '매년 ' + Number(p.startDate.slice(5, 7)) + '월'}{' '}
              {p.anchorDay}일 　·　{p.nextDate ? '다음 결제 ' + p.nextDate : '중지됨'}
            </small>
          </div>
          <b>{won(p.amount)}</b>
          <div className="tools">
            <button className="outline compact" onClick={() => edit({ kind: 'entry', payment: p })}>
              거래 기록
            </button>
            <button className="outline compact" onClick={() => void toggle(p)}>
              {p.active ? (
                <>
                  <Pause size={13} />
                  중지
                </>
              ) : (
                <>
                  <Play size={13} />
                  재개
                </>
              )}
            </button>
            <button
              className="icon"
              aria-label={p.name + ' 수정'}
              onClick={() => edit({ kind: 'payment', item: p })}
            >
              <Pencil size={16} />
            </button>
          </div>
        </div>
      ))}
    </section>
  )
}

export function TagList({ tags, edit }: Open & { tags: Tag[] }) {
  const ordered: { tag: Tag; depth: number }[] = []
  const stack = tags
    .filter((t) => !t.parentId)
    .map((tag) => ({ tag, depth: 0 }))
    .reverse()
  while (stack.length) {
    const row = stack.pop()!
    ordered.push(row)
    for (const tag of tags.filter((t) => t.parentId === row.tag.id).reverse())
      stack.push({ tag, depth: row.depth + 1 })
  }
  return (
    <section className="card pad">
      <p className="muted">상위 태그를 검색하면 하위 태그의 거래도 함께 표시됩니다.</p>
      {!tags.length && (
        <div className="empty">
          <Tags />
          식비, 카페처럼 자주 쓰는 태그를 만들어 보세요.
        </div>
      )}
      {ordered.map(({ tag, depth }) => (
        <div className="manage" key={tag.id}>
          <div style={{ paddingLeft: Math.min(depth, 6) * 18 }}>
            {depth > 0 && <span className="muted">└　</span>}
            <Chip tag={tag} />
          </div>
          <button
            className="icon"
            aria-label={tag.name + ' 수정'}
            onClick={() => edit({ kind: 'tag', item: tag })}
          >
            <Pencil size={16} />
          </button>
        </div>
      ))}
    </section>
  )
}
