import { useMemo, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Plus, Trash2, Pencil, Wallet, Landmark, CheckCircle2 } from 'lucide-react'
import type { BillDirection, BillSettlement, SettlementMode } from '../../types'
import { useCollection, useLookups } from '../../data/hooks'
import { Field, Badge, InfoRow, EmptyState, RadioGroup } from '../../components/ui'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import { useToast } from '../../components/Toast'
import { toOptions, nameMap, nameFrom } from '../../lib/refs'
import { formatCurrency, formatDate, todayISO } from '../../lib/format'
import { blockNegativeNumberKeys, onNonNegativeChange } from '../../lib/numbers'
import {
  addSettlement, editSettlement, deleteSettlement, editBill,
  type BillInput, type SettlementInput,
} from '../../lib/bills'
import { isDirty } from '../../lib/dirty'
import { isApiEnabled } from '../../config/env'
import BillForm, { type BillFormState } from './BillForm'
import BillDetailApi from './BillDetailApi'

interface SettleForm { date: string; title: string; amount: number; mode: SettlementMode; bankId: string | null; notes: string }

const BILL_EDIT_KEYS = [
  'billNumber', 'reference', 'vendorId', 'siteId', 'itemId',
  'netAmount', 'gstPercent', 'commissionPercent', 'commissionBase', 'tdsPercent', 'billKind', 'refundApply', 'notes',
]

const SETTLE_EDIT_KEYS = ['date', 'title', 'amount', 'mode', 'bankId', 'notes']

const emptySettle = (): SettleForm => ({
  date: todayISO(), title: '', amount: 0, mode: 'cash', bankId: null, notes: '',
})

export default function BillDetail({ direction }: { direction: BillDirection }) {
  if (isApiEnabled()) return <BillDetailApi direction={direction} />
  return (
    <EmptyState
      title="Bill detail"
      desc="Connect to the backend API to view bill details from the database."
    />
  )
}

function BillDetailDemo({ direction }: { direction: BillDirection }) {
  const { id } = useParams<{ id: string }>()
  const bills = useCollection('bills')
  const settlements = useCollection('billSettlements')
  const banks = useCollection('banks')
  const lookups = useLookups()
  const navigate = useNavigate()
  const { toast } = useToast()

  const bill = bills.find((b) => b.id === id)
  const maps = useMemo(() => ({ vendor: nameMap(lookups.vendors), site: nameMap(lookups.sites), item: nameMap(lookups.items), bank: nameMap(banks) }), [lookups, banks])

  const [settleOpen, setSettleOpen] = useState(false)
  const [editingSettle, setEditingSettle] = useState<BillSettlement | null>(null)
  const [settleForm, setSettleForm] = useState<SettleForm>(emptySettle())
  const [settleBaseline, setSettleBaseline] = useState<SettleForm | null>(null)
  const [settleError, setSettleError] = useState('')
  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState<BillFormState | null>(null)
  const [editBaseline, setEditBaseline] = useState<BillFormState | null>(null)
  const [editErrors, setEditErrors] = useState<Record<string, string>>({})
  const [deleteSettle, setDeleteSettle] = useState<BillSettlement | null>(null)

  if (!bill) {
    return (
      <div>
        <Link to={`/bills/${direction}`} className="btn btn--sm"><ArrowLeft size={14} /> Back</Link>
        <div style={{ marginTop: 20 }}><EmptyState title="Bill not found" desc="It may have been deleted." /></div>
      </div>
    )
  }

  const isInward = bill.direction === 'inward'
  const dueWord = isInward ? 'Receivable' : 'Payable'
  const billSettlements = settlements
    .filter((s) => s.billId === bill.id)
    .slice()
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1
      return (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)
    })
  const settled = bill.initialDueAmount - bill.remainingAmount
  const progress = bill.initialDueAmount > 0 ? Math.min(100, (settled / bill.initialDueAmount) * 100) : 100

  const settleAvailable = editingSettle
    ? bill.remainingAmount + editingSettle.amount
    : bill.remainingAmount

  const openSettle = () => {
    const initial = { ...emptySettle(), amount: bill.remainingAmount }
    setEditingSettle(null)
    setSettleForm(initial)
    setSettleBaseline(null)
    setSettleError('')
    setSettleOpen(true)
  }

  const openEditSettle = (s: BillSettlement) => {
    const initial: SettleForm = {
      date: s.date,
      title: s.title || '',
      amount: s.amount,
      mode: s.mode,
      bankId: s.bankId ?? null,
      notes: s.notes ?? '',
    }
    setEditingSettle(s)
    setSettleForm(initial)
    setSettleBaseline(initial)
    setSettleError('')
    setSettleOpen(true)
  }

  const closeSettle = () => {
    setSettleOpen(false)
    setEditingSettle(null)
    setSettleBaseline(null)
  }

  const submitSettle = () => {
    if (editingSettle && settleBaseline && !isDirty(settleForm, settleBaseline, SETTLE_EDIT_KEYS)) return
    const res = editingSettle
      ? editSettlement(bill, editingSettle, settleForm as SettlementInput)
      : addSettlement(bill, settleForm as SettlementInput)
    if (!res.ok) { setSettleError(res.error ?? 'Could not save settlement'); return }
    toast(editingSettle
      ? (isInward ? 'Cash receipt updated' : 'Payment updated')
      : (isInward ? 'Cash receipt recorded' : 'Payment recorded'))
    closeSettle()
  }

  const openEdit = () => {
    const initial: BillFormState = {
      direction: bill.direction, date: bill.date, billNumber: bill.billNumber, reference: bill.reference ?? '',
      vendorId: bill.vendorId ?? null, siteId: bill.siteId ?? null, itemId: bill.itemId ?? null,
      netAmount: bill.netAmount, gstPercent: bill.gstPercent, commissionPercent: bill.commissionPercent,
      commissionBase: bill.commissionBase ?? 'total',
      tdsPercent: bill.tdsPercent, billKind: bill.billKind, refundApply: bill.refundApply ?? false, notes: bill.notes ?? '',
    }
    setEditForm(initial)
    setEditBaseline(initial)
    setEditErrors({})
    setEditOpen(true)
  }

  const submitEdit = () => {
    if (!editForm) return
    if (!isDirty(editForm, editBaseline, BILL_EDIT_KEYS)) return
    const e: Record<string, string> = {}
    if (!editForm.billNumber.trim()) e.billNumber = 'Required'
    else if (bills.some((b) => b.id !== bill.id && b.billNumber.trim().toLowerCase() === editForm.billNumber.trim().toLowerCase())) {
      e.billNumber = 'Bill number already exists (inward & outward)'
    }
    if (!editForm.netAmount || editForm.netAmount <= 0) e.netAmount = 'Net amount must be > 0'
    setEditErrors(e)
    if (Object.keys(e).length) return
    editBill(bill, editForm as BillInput)
    toast('Bill updated')
    setEditOpen(false)
  }

  const confirmDeleteSettlement = () => {
    if (!deleteSettle) return
    deleteSettlement(deleteSettle)
    toast('Settlement removed & linked entry reversed', 'info')
    setDeleteSettle(null)
  }

  const settleSaveDisabled = !!editingSettle && !!settleBaseline && !isDirty(settleForm, settleBaseline, SETTLE_EDIT_KEYS)

  return (
    <div>
      <div className="row row--between" style={{ marginBottom: 18 }}>
        <button className="btn btn--sm" onClick={() => navigate(`/bills/${direction}`)}><ArrowLeft size={14} /> Back to {isInward ? 'Bill Register' : 'Outward'}</button>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn--sm" onClick={openEdit}><Pencil size={14} /> Edit bill</button>
          <button className="btn btn--primary btn--sm" disabled={bill.remainingAmount <= 0} onClick={openSettle}>
            <Plus size={14} /> {isInward ? 'Add Cash Receipt' : 'Add Payment'}
          </button>
        </div>
      </div>

      <div className="dash-grid">
        <div className="stack">
          <div className="card">
            <div className="card__head">
              <div>
                <div className="card__title">Bill {bill.billNumber}</div>
                <div className="card__subtitle">{formatDate(bill.date)} · {bill.reference ? `Ref ${bill.reference}` : 'No reference'}</div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <Badge kind={isInward ? 'inward' : 'outward'}>{bill.direction}</Badge>
                <Badge kind={bill.status}>{bill.status}</Badge>
              </div>
            </div>
            <div className="card__body">
              <InfoRow label="Party (Vendor)" value={nameFrom(maps.vendor, bill.vendorId)} />
              <InfoRow label="Site" value={nameFrom(maps.site, bill.siteId)} />
              <InfoRow label="Item" value={nameFrom(maps.item, bill.itemId)} />
              <InfoRow label="Bill Type" value={<span style={{ textTransform: 'capitalize' }}>{bill.billKind}</span>} />
              {bill.notes && <InfoRow label="Notes" value={bill.notes} />}
            </div>
          </div>

          <div className="card">
            <div className="card__head"><div className="card__title">Calculation breakdown</div></div>
            <div className="card__body">
              <InfoRow label="Net Amount" value={formatCurrency(bill.netAmount)} />
              <InfoRow label={`GST (${bill.gstPercent}%) — on full net`} value={formatCurrency(bill.gstAmount)} />
              <InfoRow label="Total (pay to party)" value={<strong>{formatCurrency(bill.totalAmount)}</strong>} />
              <InfoRow label={`Commission (${bill.commissionPercent}% on ${bill.commissionBase === 'net' ? 'Net' : 'Total'})`} value={'− ' + formatCurrency(bill.commissionAmount)} />
              <InfoRow label={`TDS (${bill.tdsPercent}%)`} value={'− ' + formatCurrency(bill.tdsAmount)} />
              <InfoRow label={`${dueWord} (net − commission − TDS)`} value={<strong style={{ color: 'var(--accent)' }}>{formatCurrency(bill.initialDueAmount)}</strong>} />
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card__body">
              <div className="row row--between">
                <div className="kpi__label">{dueWord} remaining</div>
                <Badge kind={bill.status}>{bill.status}</Badge>
              </div>
              <div className="kpi__value" style={{ margin: '6px 0 2px', color: bill.remainingAmount > 0 ? 'var(--text)' : 'var(--green)' }}>
                {formatCurrency(bill.remainingAmount)}
              </div>
              <div className="faint" style={{ fontSize: 12 }}>of {formatCurrency(bill.initialDueAmount)} · {formatCurrency(settled)} settled</div>
              <div style={{ height: 8, background: 'var(--surface-3)', borderRadius: 99, marginTop: 12, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${progress}%`, background: bill.remainingAmount <= 0 ? 'var(--green)' : 'var(--accent)', transition: 'width 0.3s' }} />
              </div>
              {bill.remainingAmount <= 0 && (
                <div className="row" style={{ gap: 6, marginTop: 12, color: 'var(--green)', fontWeight: 700, fontSize: 13 }}>
                  <CheckCircle2 size={16} /> Fully settled
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card__head">
              <div className="card__title">Settlements ({billSettlements.length})</div>
              <button className="btn btn--sm btn--primary" disabled={bill.remainingAmount <= 0} onClick={openSettle}><Plus size={14} /> Add</button>
            </div>
            <div className="card__body card__body--tight">
              {billSettlements.length === 0 ? (
                <EmptyState title="No settlements yet" desc={`Add a ${isInward ? 'cash receipt' : 'payment'} to reduce the ${dueWord.toLowerCase()}.`} icon={<Wallet size={24} />} />
              ) : (
                <div className="table-wrap" style={{ border: 'none' }}>
                  <table className="table" style={{ minWidth: 420 }}>
                    <thead><tr><th>Date</th><th>Title</th><th>Mode</th><th className="num">Amount</th><th></th></tr></thead>
                    <tbody>
                      {billSettlements.map((s) => (
                        <tr key={s.id}>
                          <td className="nowrap cell-muted">{formatDate(s.date)}</td>
                          <td>
                            <div className="cell-strong">{s.title || '—'}</div>
                            {s.notes && <div className="faint" style={{ fontSize: 11 }}>{s.notes}</div>}
                          </td>
                          <td>
                            {s.mode === 'cash'
                              ? <span className="chip"><Wallet size={12} /> Cash</span>
                              : <span className="chip"><Landmark size={12} /> {nameFrom(maps.bank, s.bankId)}</span>}
                          </td>
                          <td className="num amount-pos">{formatCurrency(s.amount)}</td>
                          <td className="actions-cell">
                            <span className="row-actions">
                              <button className="icon-btn" title="Edit" onClick={() => openEditSettle(s)}><Pencil size={14} /></button>
                              <button className="icon-btn icon-btn--danger" title="Remove" onClick={() => setDeleteSettle(s)}><Trash2 size={14} /></button>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={settleOpen}
        title={editingSettle
          ? (isInward ? 'Edit Cash Receipt' : 'Edit Payment')
          : (isInward ? 'Add Cash Receipt' : 'Add Payment')}
        subtitle={`Bill ${bill.billNumber} · available ${formatCurrency(settleAvailable)}`}
        onClose={closeSettle}
        footer={<>
          <button className="btn" onClick={closeSettle}>Cancel</button>
          <button
            className="btn btn--primary"
            onClick={submitSettle}
            disabled={settleSaveDisabled}
          >
            {editingSettle ? 'Save changes' : 'Record settlement'}
          </button>
        </>}
      >
        <div className="form-grid">
          <Field label="Date" required>
            <input
              className="input"
              type="date"
              max={todayISO()}
              value={settleForm.date}
              onChange={(e) => setSettleForm({ ...settleForm, date: e.target.value })}
            />
          </Field>
          <Field label="Amount" required error={settleError}>
            <input
              className="input"
              type="number"
              min={0}
              step="any"
              value={settleForm.amount || ''}
              onKeyDown={blockNegativeNumberKeys}
              onChange={(e) => onNonNegativeChange(e.target.value, (n) => setSettleForm({ ...settleForm, amount: n }))}
            />
          </Field>
          <Field label="Title" full hint='e.g. "Took ₹20 from shop X and gave to person Y"'>
            <input className="input" value={settleForm.title} onChange={(e) => setSettleForm({ ...settleForm, title: e.target.value })} />
          </Field>
          <Field label="Settlement Mode" required hint="Bank posts a bank entry; cash posts a cash entry">
            <RadioGroup<SettlementMode>
              value={settleForm.mode}
              onChange={(v) => setSettleForm({ ...settleForm, mode: v, bankId: v === 'cash' ? null : settleForm.bankId })}
              options={[{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }]}
            />
          </Field>
          <Field label="Bank" required={settleForm.mode === 'bank'}>
            <SearchSelect
              options={toOptions(banks, { selectedId: settleForm.bankId })}
              value={settleForm.bankId}
              onChange={(v) => setSettleForm({ ...settleForm, bankId: v })}
              disabled={settleForm.mode === 'cash'}
              placeholder={settleForm.mode === 'cash' ? 'Not applicable' : 'Select bank…'}
            />
          </Field>
          <Field label="Notes" full>
            <textarea className="textarea" value={settleForm.notes} onChange={(e) => setSettleForm({ ...settleForm, notes: e.target.value })} />
          </Field>
        </div>
        <div className="faint" style={{ fontSize: 12, marginTop: 10 }}>
          A linked {isInward ? 'credit' : 'debit'} entry will be {editingSettle ? 'updated on' : 'posted to'} the {settleForm.mode === 'cash' ? 'Cash' : 'Bank'} register automatically.
        </div>
      </Modal>

      {editForm && (
        <Modal
          open={editOpen}
          title="Edit Bill"
          subtitle={`Bill ${bill.billNumber}`}
          size="lg"
          onClose={() => setEditOpen(false)}
          footer={<>
            <button className="btn" onClick={() => setEditOpen(false)}>Cancel</button>
            <button
              className="btn btn--primary"
              onClick={submitEdit}
              disabled={!isDirty(editForm, editBaseline, BILL_EDIT_KEYS)}
            >
              Save changes
            </button>
          </>}
        >
          <BillForm direction={bill.direction} value={editForm} errors={editErrors} lookups={lookups} disableDate onChange={(patch) => setEditForm((f) => (f ? { ...f, ...patch } : f))} />
          <div className="faint" style={{ fontSize: 12, marginTop: 10 }}>Editing amounts re-derives the {dueWord.toLowerCase()}; existing settlements are preserved.</div>
        </Modal>
      )}

      <ConfirmDialog
        open={!!deleteSettle}
        title="Remove settlement?"
        message={`This removes the ${formatCurrency(deleteSettle?.amount ?? 0)} settlement and reverses its linked ${deleteSettle?.mode} register entry. The ${dueWord.toLowerCase()} will increase again.`}
        confirmLabel="Remove" danger
        onConfirm={confirmDeleteSettlement}
        onCancel={() => setDeleteSettle(null)}
      />
    </div>
  )
}
