import { useState } from 'react'
import { Pause, Pencil, Play, Repeat2, Tags } from 'lucide-react'
import { api, won, errText, type Payment, type Tag } from './api'
import { t } from './language'
import { Chip } from './LedgerView'
import type { Edit } from './Editor'

type Open = { edit: (edit: Edit) => void }
export function PaymentList({
  items,
  tags,
  edit,
  saved,
}: Open & { items: Payment[]; tags: Tag[]; saved: (message: string) => void }) {
  const [error, setError] = useState('')
  async function toggle(item: Payment) {
    try {
      setError('')
      const { id, name, cycle, amount, anchorDay, startDate, type, tagIds } = item
      if (item.active) await api('recurring/' + id + '/pause', 'PATCH')
      else
        await api('recurring/' + id, 'PUT', {
          name,
          cycle,
          amount,
          anchorDay,
          startDate,
          type,
          tagIds,
          active: true,
        })
      saved(
        item.active
          ? t('Schedule paused.', '일정을 중지했습니다.')
          : t('Schedule resumed.', '일정을 재개했습니다.'),
      )
    } catch (e) {
      setError(errText(e))
    }
  }
  return (
    <section className="card pad">
      <p className="muted">
        {t(
          'Schedules affect the forecast. Select Record when money actually comes in or goes out.',
          '예정된 거래는 잔액 예측에만 반영됩니다. 실제 입출금이 발생하면 거래 기록을 눌러 저장하세요.',
        )}
      </p>
      {error && <div role="alert">{error}</div>}
      {!items.length && (
        <div className="empty">
          <Repeat2 />
          {t('Add a regular income or expense to get started.', '정기 수입이나 지출을 추가해 보세요.')}
        </div>
      )}
      {items.map((p) => (
        <div className="manage" key={p.id}>
          <div>
            <h3>{p.name}</h3>
            <small>
              {p.type === 'INCOME' ? t('Income', '수입') : t('Expense', '지출')} ·{' '}
              {p.cycle === 'MONTHLY'
                ? t('Monthly on day ' + p.anchorDay, '매월 ' + p.anchorDay + '일')
                : t(
                    'Yearly on ' + p.startDate.slice(5, 7) + '/' + p.anchorDay,
                    '매년 ' + Number(p.startDate.slice(5, 7)) + '월 ' + p.anchorDay + '일',
                  )}
              {' · '}
              {p.nextDate ? t('Next ', '다음 예정일 ') + p.nextDate : t('Paused', '중지됨')}
            </small>
            <div className="schedule-tags">
              {tags
                .filter((tag) => p.tagIds.includes(tag.id))
                .map((tag) => (
                  <Chip key={tag.id} tag={tag} />
                ))}
            </div>
          </div>
          <b className={p.type === 'INCOME' ? 'income' : 'expense'}>
            {p.type === 'INCOME' ? '+' : '−'}
            {won(p.amount)}
          </b>
          <div className="tools">
            <button className="outline compact" onClick={() => edit({ kind: 'entry', payment: p })}>
              {t('Record', '거래 기록')}
            </button>
            <button className="outline compact" onClick={() => void toggle(p)}>
              {p.active ? (
                <>
                  <Pause size={13} />
                  {t('Pause', '중지')}
                </>
              ) : (
                <>
                  <Play size={13} />
                  {t('Resume', '재개')}
                </>
              )}
            </button>
            <button
              className="icon"
              aria-label={t('Edit ' + p.name, p.name + ' 수정')}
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
  return (
    <>
      <p className="muted">
        {t(
          'Filter by a parent tag to include all of its children.',
          '상위 태그를 검색하면 하위 태그의 거래도 함께 표시됩니다.',
        )}
      </p>
      <div className="grid-two below">
        <TagGroup
          title={t('Expense tags', '지출 태그')}
          tags={tags.filter((tag) => tag.type === 'EXPENSE')}
          edit={edit}
        />
        <TagGroup
          title={t('Income tags', '수입 태그')}
          tags={tags.filter((tag) => tag.type === 'INCOME')}
          edit={edit}
        />
      </div>
    </>
  )
}
function TagGroup({ title, tags, edit }: Open & { tags: Tag[]; title: string }) {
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
      <h2>{title}</h2>
      {!tags.length && (
        <div className="empty">
          <Tags />
          {t('Add a tag to organize your transactions.', '자주 쓰는 태그를 만들어 보세요.')}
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
            aria-label={t('Edit ' + tag.name, tag.name + ' 수정')}
            onClick={() => edit({ kind: 'tag', item: tag })}
          >
            <Pencil size={16} />
          </button>
        </div>
      ))}
    </section>
  )
}
