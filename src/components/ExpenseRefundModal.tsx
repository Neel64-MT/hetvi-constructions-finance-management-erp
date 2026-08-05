import { useEffect, useState } from 'react'
import Modal from './Modal'
import { Field } from './ui'
import { blockNegativeNumberKeys, onNonNegativeChange } from '../lib/numbers'
import { formatCurrency, todayISO } from '../lib/format'
import { messageFromApi } from '../lib/apiErrors'
import { useToast } from './Toast'
import * as expenseRefundsApi from '../api/resources/expenseRefunds'

interface RefundExpense {
  id: string
  title: string
  amount: number
}

interface Props {
  open: boolean
  expense: RefundExpense | null
  onClose: () => void
  onSuccess: () => void
}

export default function ExpenseRefundModal({ open, expense, onClose, onSuccess }: Props) {
  const { toast } = useToast()
  const [date, setDate] = useState(todayISO())
  const [amount, setAmount] = useState<number | ''>('')
  const [title, setTitle] = useState('')
  const [reference, setReference] = useState('')
  const [remarks, setRemarks] = useState('')
  const [remaining, setRemaining] = useState<number | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open || !expense) return
    setDate(todayISO())
    setTitle('')
    setReference('')
    setRemarks('')
    setErrors({})
    setAmount('')
    setRemaining(null)
    void expenseRefundsApi.listExpenseRefunds(expense.id).then((res) => {
      setRemaining(res.remainingRefundable)
      if (res.remainingRefundable > 0) setAmount(res.remainingRefundable)
    }).catch(() => setRemaining(expense.amount))
  }, [open, expense])

  const validate = (): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!date) e.date = 'Required'
    if (!amount || Number(amount) <= 0) e.amount = 'Amount must be greater than 0'
    if (remaining != null && Number(amount) > remaining + 0.0001) {
      e.amount = `Cannot exceed ${formatCurrency(remaining)}`
    }
    return e
  }

  const submit = async () => {
    if (!expense) return
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      await expenseRefundsApi.createExpenseRefund(expense.id, {
        amount: Number(amount),
        date,
        title: title.trim() || undefined,
        reference: reference.trim() || undefined,
        remarks: remarks.trim() || undefined,
      })
      toast('Refund recorded')
      onSuccess()
      onClose()
    } catch (err) {
      toast(messageFromApi(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (!expense) return null

  return (
    <Modal
      open={open}
      title="Record Refund"
      subtitle={expense.title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="btn btn--primary" onClick={() => void submit()} disabled={saving}>
            {saving ? 'Saving…' : 'Record refund'}
          </button>
        </>
      }
    >
      <div className="form-grid">
        {remaining != null && (
          <p className="cell-muted" style={{ gridColumn: '1 / -1', margin: 0 }}>
            Remaining refundable: <strong>{formatCurrency(remaining)}</strong> of {formatCurrency(expense.amount)}
          </p>
        )}
        <Field label="Date" required error={errors.date}>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Refund amount" required error={errors.amount}>
          <input
            className="input"
            type="number"
            min={0}
            step="any"
            value={amount}
            onKeyDown={blockNegativeNumberKeys}
            onChange={(e) => onNonNegativeChange(e.target.value, (n) => setAmount(n))}
          />
        </Field>
        <Field label="Title">
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`Refund — ${expense.title}`}
          />
        </Field>
        <Field label="Reference">
          <input className="input" value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Field label="Remarks" full>
          <textarea className="input" rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}
