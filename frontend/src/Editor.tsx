import { useEffect, useRef, useState } from 'react'
import { Check, Sparkles, Trash2, X } from 'lucide-react'
import { api, errText, today, type Entry, type Tag, type Payment, type Flow } from './api'
import { t } from './language'

export type Edit =
  | { kind: 'entry'; item?: Entry; date?: string; payment?: Payment }
  | { kind: 'payment'; item?: Payment }
  | { kind: 'tag'; item?: Tag }
type EditorProps = {
  edit: Edit
  tags: Tag[]
  payments: Payment[]
  close: () => void
  saved: (message: string, date?: string) => void
}

export function Editor({ edit, tags, payments, close, saved }: EditorProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const label = {
    entry: t('transaction', '거래'),
    payment: t('schedule', '정기 거래'),
    tag: t('tag', '태그'),
  }[edit.kind]
  const initialType = edit.item?.type || (edit.kind === 'entry' && edit.payment?.type) || 'EXPENSE'
  const [flow, setFlow] = useState<Flow>(initialType)
  const choices = tags.filter((tag) => tag.type === flow)
  const path =
    { entry: 'transactions', payment: 'recurring', tag: 'tags' }[edit.kind] +
    (edit.item ? '/' + edit.item.id : '')
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  async function submit(form?: FormData) {
    if (
      !form &&
      !confirm(
        t(
          'Delete this ' + label + ' and its tag links?',
          label + '를 삭제할까요? 연결된 태그 정보도 사라집니다.',
        ),
      )
    )
      return
    setBusy(true)
    setError('')
    try {
      const body = form ? toCommand(edit, form) : undefined
      await api(path, form ? (edit.item ? 'PUT' : 'POST') : 'DELETE', body)
      saved(
        form ? t('Saved.', '저장했습니다.') : t('Deleted.', '삭제했습니다.'),
        edit.kind === 'entry' && form ? String(form.get('occurredOn')) : undefined,
      )
    } catch (e) {
      setBusy(false)
      setError(errText(e))
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="editTitle"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="row">
        <h2 id="editTitle">
          {t((edit.item ? 'Edit ' : 'Add ') + label, label + (edit.item ? ' 수정' : ' 추가'))}
        </h2>
        <button className="icon" onClick={close} aria-label={t('Close', '닫기')} disabled={busy}>
          <X />
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit(new FormData(e.currentTarget))
        }}
      >
        <div className="switch">
          {(['EXPENSE', 'INCOME'] as const).map((type) => (
            <label key={type}>
              <input
                type="radio"
                name="type"
                value={type}
                checked={flow === type}
                disabled={!!edit.item && edit.kind !== 'entry' && type !== flow}
                onChange={() => {
                  setFlow(type)
                  setError('')
                }}
              />
              {type === 'EXPENSE' ? t('Expense', '지출') : t('Income', '수입')}
            </label>
          ))}
        </div>
        {edit.kind === 'entry' && (
          <EntryFields
            edit={edit}
            flow={flow}
            tags={choices}
            payments={payments.filter((p) => p.type === flow)}
          />
        )}
        {edit.kind === 'tag' && <TagFields item={edit.item} flow={flow} tags={choices} />}
        {edit.kind === 'payment' && <PaymentFields item={edit.item} flow={flow} tags={choices} />}
        {error && <div role="alert">{error}</div>}
        <div className="actions">
          {edit.item && edit.kind !== 'payment' && (
            <button type="button" className="danger link" disabled={busy} onClick={() => void submit()}>
              <Trash2 size={16} />
              {t('Delete', '삭제')}
            </button>
          )}
          <button className="outline" type="button" onClick={close} disabled={busy}>
            {t('Cancel', '취소')}
          </button>
          <button className="primary" disabled={busy}>
            {busy ? t('Saving…', '저장 중…') : t('Save', '저장')}
          </button>
        </div>
      </form>
    </dialog>
  )
}

function toCommand(edit: Edit, form: FormData) {
  const fields = Object.fromEntries(form)
  if (edit.kind === 'tag') return { ...fields, parentId: fields.parentId || null }
  if (edit.kind === 'payment')
    return {
      ...fields,
      amount: Number(fields.amount),
      anchorDay: Number(fields.anchorDay),
      active: form.has('active'),
      tagIds: form.getAll('tagIds'),
    }
  return {
    ...fields,
    amount: Number(fields.amount),
    recurringPaymentId: fields.recurringPaymentId || null,
    tagIds: form.getAll('tagIds'),
  }
}

function Amount({ amount }: { amount?: number }) {
  return (
    <label>
      {t('Amount (₩)', '금액 (원)')}
      <input
        name="amount"
        type="number"
        inputMode="numeric"
        min="1"
        max="999999999999999"
        required
        placeholder="0"
        step="1"
        defaultValue={amount}
      />
    </label>
  )
}

type Choices = { flow: Flow; tags: Tag[] }
type Suggestion = { tagId: string; reason: string }

function TagPicker({
  tags,
  flow,
  initial,
  merchant = '',
}: Choices & { initial?: string[]; merchant?: string }) {
  const [chosen, setChosen] = useState(initial || [])
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  useEffect(() => {
    let current = true
    setSuggestions([])
    if (!merchant.trim() || !tags.length) return
    const timer = setTimeout(() => {
      const query = new URLSearchParams({ merchant, type: flow })
      api<Suggestion[]>('tags/suggestions?' + query)
        .then((rows) => {
          if (current) setSuggestions(rows)
        })
        .catch(() => {})
    }, 220)
    return () => {
      clearTimeout(timer)
      current = false
    }
  }, [merchant, flow, tags.length])
  function toggle(id: string) {
    setChosen((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]))
  }
  return (
    <fieldset>
      <legend>
        {flow === 'INCOME' ? t('Income tags', '수입 태그') : t('Expense tags', '지출 태그')}
        {!!tags.length && <small>{t('Select any', '여러 개 선택 가능')}</small>}
      </legend>
      {!tags.length && (
        <small>
          {t('Create tags for this type under Tags.', '태그 메뉴에서 이 유형의 태그를 만들 수 있습니다.')}
        </small>
      )}
      {suggestions
        .filter((s) => !chosen.includes(s.tagId))
        .map((s) => {
          const tag = tags.find((tag) => tag.id === s.tagId)
          if (!tag) return null
          const keyword = s.reason.match(/‘(.+?)’/)?.[1] || merchant
          return (
            <button key={tag.id} className="suggest link" type="button" onClick={() => toggle(tag.id)}>
              <Sparkles size={16} />
              {t('Add ' + tag.name + ' · matches “' + keyword + '”', tag.name + ' 추가 · ' + s.reason)}
            </button>
          )
        })}
      <div className="pills">
        {tags.map((tag) => (
          <label key={tag.id}>
            <input
              name="tagIds"
              type="checkbox"
              checked={chosen.includes(tag.id)}
              value={tag.id}
              onChange={() => toggle(tag.id)}
            />
            {chosen.includes(tag.id) ? <Check size={14} /> : <i style={{ background: tag.color }} />}
            {tag.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function EntryFields({
  edit,
  flow,
  tags,
  payments,
}: Choices & { payments: Payment[]; edit: Extract<Edit, { kind: 'entry' }> }) {
  const { item, payment } = edit
  const [merchant, setMerchant] = useState(item?.merchant || payment?.name || '')
  const [link, setLink] = useState(item?.recurringPaymentId || payment?.id || '')
  const selected = payments.find((p) => p.id === link)
  const income = flow === 'INCOME'
  return (
    <>
      <div className="fields">
        <Amount amount={item?.amount || payment?.amount} />
        <label>
          {t('Transaction date', '거래일')}
          <input
            name="occurredOn"
            type="date"
            required
            max={today()}
            defaultValue={item?.occurredOn || edit.date || today()}
          />
        </label>
      </div>
      <label>
        {t(income ? 'Source' : 'Merchant', '상호명')}
        <input
          name="merchant"
          required
          pattern=".*\S.*"
          maxLength={100}
          value={merchant}
          onChange={(e) => setMerchant(e.target.value)}
          placeholder={
            income ? t('e.g. Part-time salary', '예) 아르바이트 급여') : t('e.g. Starbucks', '예) 스타벅스')
          }
        />
      </label>
      {!!payments.length && (
        <label>
          {t('Linked schedule', '정기 거래 연결')}
          <select
            name="recurringPaymentId"
            value={selected?.id || ''}
            onChange={(e) => setLink(e.target.value)}
          >
            <option value="">
              {income ? t('One-time income', '일회성 수입') : t('One-time expense', '일회성 지출')}
            </option>
            {payments.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.active ? '' : t(' (paused)', ' (중지)')}
              </option>
            ))}
          </select>
        </label>
      )}
      <TagPicker
        key={flow + link}
        flow={flow}
        tags={tags}
        merchant={merchant}
        initial={
          item && item.type === flow && (item.recurringPaymentId || '') === link
            ? item.tagIds
            : selected?.tagIds
        }
      />
      <label>
        {t('Note', '메모')}
        <input
          name="note"
          maxLength={500}
          defaultValue={item?.note}
          placeholder={t('Optional', '선택 사항')}
        />
      </label>
    </>
  )
}

function TagFields({ item, tags, flow }: Choices & { item?: Tag }) {
  return (
    <>
      <label>
        {t('Tag name', '태그 이름')}
        <input
          name="name"
          required
          maxLength={40}
          defaultValue={item?.name}
          placeholder={flow === 'INCOME' ? t('e.g. Salary', '예) 급여') : t('e.g. Coffee', '예) 카페')}
        />
      </label>
      <div className="fields">
        <label>
          {t('Parent tag', '상위 태그')}
          <select key={flow} name="parentId" defaultValue={item?.parentId || ''}>
            <option value="">{t('None', '없음')}</option>
            {tags
              .filter((tag) => tag.id !== item?.id)
              .map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          {t('Color', '색상')}
          <input name="color" type="color" defaultValue={item?.color || '#687e50'} />
        </label>
      </div>
    </>
  )
}

function PaymentFields({ item, tags, flow }: Choices & { item?: Payment }) {
  const [anchor, setAnchor] = useState(String(item?.anchorDay || Number(today().slice(-2))))
  return (
    <>
      <label>
        {t('Schedule name', '정기 거래 이름')}
        <input
          name="name"
          required
          maxLength={100}
          defaultValue={item?.name}
          placeholder={
            flow === 'INCOME'
              ? t('e.g. Monthly salary', '예) 월급')
              : t('e.g. Music subscription', '예) 음악 구독')
          }
        />
      </label>
      <div className="fields">
        <Amount amount={item?.amount} />
        <label>
          {t('Frequency', '주기')}
          <select name="cycle" defaultValue={item?.cycle}>
            <option value="MONTHLY">{t('Monthly', '매월')}</option>
            <option value="YEARLY">{t('Yearly', '매년')}</option>
          </select>
        </label>
      </div>
      <div className="fields">
        <label>
          {t('Start date', '시작일')}
          <input
            name="startDate"
            type="date"
            required
            defaultValue={item?.startDate || today()}
            onChange={(e) => {
              if (e.target.value) setAnchor(String(Number(e.target.value.slice(-2))))
            }}
          />
        </label>
        <label>
          {t('Day of month', '기준일')}
          <input
            name="anchorDay"
            type="number"
            required
            min="1"
            max="31"
            value={anchor}
            onChange={(e) => setAnchor(e.target.value)}
          />
        </label>
      </div>
      <small>
        {t(
          'Shorter months use the last day. Yearly entries repeat in the starting month.',
          '해당 날짜가 없는 달은 말일에 반영합니다. 매년 거래는 시작일의 월을 따릅니다.',
        )}
      </small>
      <TagPicker key={flow} flow={flow} tags={tags} initial={item?.tagIds} />
      <label className="check">
        <input type="checkbox" name="active" defaultChecked={item?.active ?? true} />
        {t('Include in forecast', '예정에 포함')}
      </label>
    </>
  )
}
