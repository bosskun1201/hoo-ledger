import { useEffect, useRef, useState } from 'react'
import { Check, Sparkles, Trash2, X } from 'lucide-react'
import { api, errText, today, type Entry, type Tag, type Payment } from './api'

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
  const label = { entry: '거래', payment: '정기결제', tag: '태그' }[edit.kind]
  const path =
    { entry: 'transactions', payment: 'recurring', tag: 'tags' }[edit.kind] +
    (edit.item ? '/' + edit.item.id : '')
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  async function submit(form?: FormData) {
    if (!form && !confirm(label + '를 삭제할까요? 연결된 태그 정보도 사라집니다.')) return
    setBusy(true)
    setError('')
    try {
      const body = form ? toCommand(edit, form) : undefined
      await api(path, form ? (edit.item ? 'PUT' : 'POST') : 'DELETE', body)
      saved(
        form ? '저장했습니다.' : '삭제했습니다.',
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
          {label} {edit.item ? '수정' : '추가'}
        </h2>
        <button className="icon" onClick={close} aria-label="닫기" disabled={busy}>
          <X />
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit(new FormData(e.currentTarget))
        }}
      >
        {edit.kind === 'entry' && <EntryFields edit={edit} tags={tags} payments={payments} />}
        {edit.kind === 'tag' && <TagFields item={edit.item} tags={tags} />}
        {edit.kind === 'payment' && <PaymentFields item={edit.item} />}
        {error && <div role="alert">{error}</div>}
        <div className="actions">
          {edit.item && edit.kind !== 'payment' && (
            <button type="button" className="danger link" disabled={busy} onClick={() => void submit()}>
              <Trash2 size={16} />
              삭제
            </button>
          )}
          <button className="outline" type="button" onClick={close} disabled={busy}>
            취소
          </button>
          <button className="primary" disabled={busy}>
            {busy ? '저장 중…' : '저장'}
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
      금액 (원)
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

function EntryFields({
  edit,
  tags,
  payments,
}: Pick<EditorProps, 'tags' | 'payments'> & { edit: Extract<Edit, { kind: 'entry' }> }) {
  const { item, payment } = edit
  const [type, setType] = useState(item?.type || 'EXPENSE')
  const [merchant, setMerchant] = useState(item?.merchant || payment?.name || '')
  const [chosen, setChosen] = useState(item?.tagIds || [])
  const [suggestions, setSuggestions] = useState<{ tagId: string; reason: string }[]>([])
  useEffect(() => {
    let current = true
    setSuggestions([])
    if (!merchant.trim() || !tags.length) return
    const timer = setTimeout(
      () =>
        api<typeof suggestions>('tags/suggestions?merchant=' + encodeURIComponent(merchant))
          .then((rows) => {
            if (current) setSuggestions(rows)
          })
          .catch(() => {}),
      220,
    )
    return () => {
      clearTimeout(timer)
      current = false
    }
  }, [merchant, tags])
  const toggle = (id: string) =>
    setChosen((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]))
  return (
    <>
      <div className="switch">
        {(['EXPENSE', 'INCOME'] as const).map((v) => (
          <label key={v}>
            <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} />
            {v === 'EXPENSE' ? '지출' : '수입'}
          </label>
        ))}
      </div>
      <div className="fields">
        <Amount amount={item?.amount || payment?.amount} />
        <label>
          거래일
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
        상호명
        <input
          name="merchant"
          required
          pattern=".*\S.*"
          maxLength={100}
          value={merchant}
          onChange={(e) => setMerchant(e.target.value)}
          placeholder="예) 스타벅스"
        />
      </label>
      {!!tags.length && (
        <fieldset>
          <legend>
            태그 <small>여러 개 선택 가능</small>
          </legend>
          {suggestions
            .filter((s) => !chosen.includes(s.tagId))
            .map((s) => (
              <button key={s.tagId} className="suggest link" type="button" onClick={() => toggle(s.tagId)}>
                <Sparkles size={16} />
                {tags.find((t) => t.id === s.tagId)?.name} 추가 · {s.reason}
              </button>
            ))}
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
      )}
      {type === 'EXPENSE' && !!payments.length && (
        <label>
          정기결제 연결
          <select name="recurringPaymentId" defaultValue={item?.recurringPaymentId || payment?.id || ''}>
            <option value="">일회성 지출</option>
            {payments.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.active ? '' : ' (중지)'}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        메모
        <input name="note" maxLength={500} defaultValue={item?.note} placeholder="선택 사항" />
      </label>
    </>
  )
}

function TagFields({ item, tags }: { item?: Tag; tags: Tag[] }) {
  return (
    <>
      <label>
        태그 이름
        <input name="name" required maxLength={40} defaultValue={item?.name} placeholder="예) 카페" />
      </label>
      <div className="fields">
        <label>
          상위 태그
          <select name="parentId" defaultValue={item?.parentId || ''}>
            <option value="">없음</option>
            {tags
              .filter((t) => t.id !== item?.id)
              .map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          색상
          <input name="color" type="color" defaultValue={item?.color || '#0e8978'} />
        </label>
      </div>
    </>
  )
}

function PaymentFields({ item }: { item?: Payment }) {
  const [anchor, setAnchor] = useState(String(item?.anchorDay || Number(today().slice(-2))))
  return (
    <>
      <label>
        결제 이름
        <input name="name" required maxLength={100} defaultValue={item?.name} placeholder="예) 음악 구독" />
      </label>
      <div className="fields">
        <Amount amount={item?.amount} />
        <label>
          주기
          <select name="cycle" defaultValue={item?.cycle}>
            <option value="MONTHLY">매월</option>
            <option value="YEARLY">매년</option>
          </select>
        </label>
      </div>
      <div className="fields">
        <label>
          시작일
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
          결제 기준일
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
      <small>기준일이 없는 달은 말일에 결제됩니다. 매년 결제는 시작일의 월을 따릅니다.</small>
      <label className="check">
        <input type="checkbox" name="active" defaultChecked={item?.active ?? true} />
        예정에 포함
      </label>
    </>
  )
}
