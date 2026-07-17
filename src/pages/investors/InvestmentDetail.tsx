import { useMemo, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft, Plus, Trash2, Pencil, CheckCircle2, HandCoins,
  IndianRupee, Percent, Wallet, Clock, TrendingUp, PieChart,
  Phone, Mail, UserRound,
} from 'lucide-react'
import type { InvestmentTransaction, SettlementMode } from '../../types'
import { useCollection, useLookups } from '../../data/hooks'
import { useAuth } from '../../context/AuthContext'
import { Field, Badge, EmptyState, RadioGroup } from '../../components/ui'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import CountUp from '../../components/CountUp'
import { useToast } from '../../components/Toast'
import { toOptions, nameMap, nameFrom } from '../../lib/refs'
import { formatCurrency, formatDate, todayISO } from '../../lib/format'
import { blockNegativeNumberKeys, onNonNegativeChange } from '../../lib/numbers'
import { isDirty } from '../../lib/dirty'
import {
  addInvestmentPayment,
  deleteInvestmentPayment,
  editInvestment,
  editInvestmentPayment,
  type InvestmentInput,
  type PaymentInput,
} from '../../lib/investments'

interface PayForm {
  date: string
  amount: number
  paymentMode: SettlementMode
  bankId: string | null
  remarks: string
}

interface HeaderForm {
  investorId: string | null
  investmentAmount: number
  tentativeDealPercent: number
  fundingMode: SettlementMode
  bankId: string | null
  notes: string
  date: string
}

const emptyPay = (): PayForm => ({
  date: todayISO(),
  amount: 0,
  paymentMode: 'cash',
  bankId: null,
  remarks: '',
})

const PAY_EDIT_KEYS = ['date', 'amount', 'paymentMode', 'bankId', 'remarks']
const HEADER_EDIT_KEYS = [
  'investorId',
  'investmentAmount',
  'tentativeDealPercent',
  'fundingMode',
  'bankId',
  'notes',
  'date',
]

function statusLabel(s: string): string {
  if (s === 'profit_running') return 'Profit Running'
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export default function InvestmentDetail() {
  const { id } = useParams<{ id: string }>()
  const investments = useCollection('investments')
  const banks = useCollection('banks')
  const transactions = useCollection('investmentTransactions')
  const lookups = useLookups()
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user } = useAuth()

  const investment = investments.find((i) => i.id === id)
  const investorMap = useMemo(() => nameMap(lookups.investors), [lookups.investors])
  const bankMap = useMemo(() => nameMap(banks), [banks])
  const investor = lookups.investors.find((i) => i.id === investment?.investorId)

  const [payOpen, setPayOpen] = useState(false)
  const [editingPay, setEditingPay] = useState<InvestmentTransaction | null>(null)
  const [payForm, setPayForm] = useState<PayForm>(emptyPay())
  const [payBaseline, setPayBaseline] = useState<PayForm | null>(null)
  const [payError, setPayError] = useState('')

  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState<HeaderForm | null>(null)
  const [editBaseline, setEditBaseline] = useState<HeaderForm | null>(null)
  const [editErrors, setEditErrors] = useState<Record<string, string>>({})

  const [deletePay, setDeletePay] = useState<InvestmentTransaction | null>(null)

  const invTxs = useMemo(() => {
    if (!investment) return []
    return transactions
      .filter((t) => t.investmentId === investment.id)
      .slice()
      .sort((a, b) => {
        // Newest business date first
        if (a.date !== b.date) return b.date.localeCompare(a.date)
        // Same date → newest createdAt first
        const aAt = a.createdAt || ''
        const bAt = b.createdAt || ''
        if (aAt !== bAt) return bAt.localeCompare(aAt)
        return 0
      })
  }, [transactions, investment])

  if (!investment) {
    return (
      <div>
        <Link to="/investors/investments" className="btn btn--sm">
          <ArrowLeft size={14} /> Back
        </Link>
        <div style={{ marginTop: 20 }}>
          <EmptyState title="Investment not found" desc="It may have been deleted." />
        </div>
      </div>
    )
  }

  /** Given portion of investment amount (bar fill). Pending = remainder of bar. */
  const givenProgress =
    investment.investmentAmount > 0
      ? Math.min(100, (investment.givenAmount / investment.investmentAmount) * 100)
      : 100
  const pendingProgress =
    investment.investmentAmount > 0
      ? Math.min(100, (investment.pendingAmount / investment.investmentAmount) * 100)
      : 0

  const openPay = () => {
    const initial = {
      ...emptyPay(),
      amount: investment.pendingAmount > 0 ? investment.pendingAmount : 0,
      paymentMode: investment.fundingMode ?? 'cash',
      bankId: investment.fundingMode === 'bank' ? (investment.bankId ?? null) : null,
    }
    setEditingPay(null)
    setPayForm(initial)
    setPayBaseline(null)
    setPayError('')
    setPayOpen(true)
  }

  const openEditPay = (t: InvestmentTransaction) => {
    const initial: PayForm = {
      date: t.date,
      amount: t.amount,
      paymentMode: t.paymentMode ?? 'cash',
      bankId: t.bankId ?? null,
      remarks: t.remarks ?? '',
    }
    setEditingPay(t)
    setPayForm(initial)
    setPayBaseline(initial)
    setPayError('')
    setPayOpen(true)
  }

  const closePay = () => {
    setPayOpen(false)
    setEditingPay(null)
    setPayBaseline(null)
  }

  const submitPay = () => {
    if (editingPay && payBaseline && !isDirty(payForm, payBaseline, PAY_EDIT_KEYS)) return
    if (payForm.amount <= 0) {
      setPayError('Amount must be greater than 0')
      return
    }
    if (!payForm.date) {
      setPayError('Date is required')
      return
    }
    if (payForm.paymentMode === 'bank' && !payForm.bankId) {
      setPayError('Select a bank for bank payment')
      return
    }

    const input: PaymentInput = {
      date: payForm.date,
      amount: payForm.amount,
      paymentMode: payForm.paymentMode,
      bankId: payForm.paymentMode === 'bank' ? payForm.bankId : null,
      remarks: payForm.remarks,
      createdBy: user?.name,
    }

    const res = editingPay
      ? editInvestmentPayment(investment, editingPay, input)
      : addInvestmentPayment(investment, input)

    if (!res.ok) {
      setPayError(res.error ?? 'Could not save payment')
      return
    }
    toast(editingPay ? 'Payment updated' : 'Payment recorded')
    closePay()
  }

  const openEdit = () => {
    const initial: HeaderForm = {
      investorId: investment.investorId,
      investmentAmount: investment.investmentAmount,
      tentativeDealPercent: investment.tentativeDealPercent,
      fundingMode: investment.fundingMode ?? 'cash',
      bankId: investment.bankId ?? null,
      notes: investment.notes ?? '',
      date: investment.date,
    }
    setEditForm(initial)
    setEditBaseline(initial)
    setEditErrors({})
    setEditOpen(true)
  }

  const submitEdit = () => {
    if (!editForm) return
    if (!isDirty(editForm, editBaseline, HEADER_EDIT_KEYS)) return
    const e: Record<string, string> = {}
    if (!editForm.investorId) e.investorId = 'Required'
    if (!editForm.date) e.date = 'Required'
    if (!editForm.investmentAmount || editForm.investmentAmount <= 0) {
      e.investmentAmount = 'Amount must be > 0'
    }
    if (editForm.tentativeDealPercent < 0) e.tentativeDealPercent = 'Cannot be negative'
    if (editForm.fundingMode === 'bank' && !editForm.bankId) e.bankId = 'Required'
    setEditErrors(e)
    if (Object.keys(e).length) return

    const input: InvestmentInput = {
      investorId: editForm.investorId!,
      investmentAmount: Number(editForm.investmentAmount),
      tentativeDealPercent: Number(editForm.tentativeDealPercent) || 0,
      fundingMode: editForm.fundingMode,
      bankId: editForm.fundingMode === 'bank' ? editForm.bankId : null,
      notes: editForm.notes,
      date: editForm.date,
    }
    const res = editInvestment(investment, input)
    if (!res.ok) {
      toast(res.error ?? 'Could not update', 'error')
      return
    }
    toast('Investment updated')
    setEditOpen(false)
  }

  const confirmDeletePay = () => {
    if (!deletePay) return
    deleteInvestmentPayment(deletePay)
    toast('Payment removed', 'info')
    setDeletePay(null)
  }

  const paySaveDisabled =
    !!editingPay && !!payBaseline && !isDirty(payForm, payBaseline, PAY_EDIT_KEYS)

  const formatPct = (n: number) => `${Number(n.toFixed(2))}%`

  return (
    <div>
      <div className="row row--between" style={{ marginBottom: 18 }}>
        <button className="btn btn--sm" onClick={() => navigate('/investors/investments')}>
          <ArrowLeft size={14} /> Back to Investments
        </button>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn--sm" onClick={openEdit}>
            <Pencil size={14} /> Edit investment
          </button>
          <button className="btn btn--primary btn--sm" onClick={openPay}>
            <Plus size={14} /> Record Payment
          </button>
        </div>
      </div>

      {/* 1. Investor Information — full width */}
      <div className="card investor-hero" style={{ marginBottom: 18 }}>
        <div className="investor-hero__inner">
          <div className="investor-hero__avatar" aria-hidden>
            <UserRound size={28} />
          </div>
          <div className="investor-hero__main">
            <div className="investor-hero__top">
              <div>
                <div className="investor-hero__eyebrow">Investor Information</div>
                <h2 className="investor-hero__name">{investor?.name ?? '—'}</h2>
              </div>
              <Badge kind={investment.status}>{statusLabel(investment.status)}</Badge>
            </div>
            <div className="investor-hero__contacts">
              <div className="investor-hero__contact">
                <span className="investor-hero__contact-icon"><Phone size={15} /></span>
                <div>
                  <div className="investor-hero__contact-label">Phone</div>
                  <div className="investor-hero__contact-value">{investor?.phone || '—'}</div>
                </div>
              </div>
              <div className="investor-hero__contact">
                <span className="investor-hero__contact-icon"><Mail size={15} /></span>
                <div>
                  <div className="investor-hero__contact-label">Email</div>
                  <div className="investor-hero__contact-value">{investor?.email || '—'}</div>
                </div>
              </div>
              <div className="investor-hero__contact">
                <span className="investor-hero__contact-icon"><Wallet size={15} /></span>
                <div>
                  <div className="investor-hero__contact-label">Funding Source</div>
                  <div className="investor-hero__contact-value">
                    {investment.fundingMode === 'bank'
                      ? `Bank — ${nameFrom(bankMap, investment.bankId)}`
                      : 'Cash'}
                  </div>
                </div>
              </div>
              <div className="investor-hero__contact">
                <span className="investor-hero__contact-icon"><Clock size={15} /></span>
                <div>
                  <div className="investor-hero__contact-label">Investment Date</div>
                  <div className="investor-hero__contact-value">{formatDate(investment.date)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Summary KPI cards */}
      <div className="kpi-grid kpi-grid--6">
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Investment Amount</div>
              <div className="kpi__value">
                <CountUp value={investment.investmentAmount} format={formatCurrency} />
              </div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--blue)' }}>
              <IndianRupee size={20} />
            </div>
          </div>
        </div>

        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Tentative Deal</div>
              <div className="kpi__value">
                <CountUp value={investment.tentativeDealPercent} decimals={2} format={formatPct} />
              </div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--violet)' }}>
              <Percent size={20} />
            </div>
          </div>
        </div>

        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Given Amount</div>
              <div className="kpi__value">
                <CountUp value={investment.givenAmount} format={formatCurrency} />
              </div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--green)' }}>
              <Wallet size={20} />
            </div>
          </div>
        </div>

        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Pending Amount</div>
              <div className="kpi__value">
                <CountUp value={investment.pendingAmount} format={formatCurrency} />
              </div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--red)' }}>
              <Clock size={20} />
            </div>
          </div>
        </div>

        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Profit Amount</div>
              <div className="kpi__value">
                <CountUp value={investment.profitAmount} format={formatCurrency} />
              </div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--lime)' }}>
              <TrendingUp size={20} />
            </div>
          </div>
        </div>

        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Profit Percentage</div>
              <div className="kpi__value">
                <CountUp value={investment.profitPercent} decimals={2} format={formatPct} />
              </div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--orange)' }}>
              <PieChart size={20} />
            </div>
          </div>
        </div>
      </div>

      {/* 3. Pending progress vs full investment amount */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card__body">
          <div className="row row--between" style={{ marginBottom: 8 }}>
            <div>
              <div className="kpi__label">Pending vs Investment Amount</div>
              <div className="kpi__value" style={{ marginTop: 4, fontSize: 22 }}>
                {formatCurrency(investment.pendingAmount)}
                <span className="faint" style={{ fontSize: 14, fontWeight: 500, marginLeft: 8 }}>
                  pending of {formatCurrency(investment.investmentAmount)}
                </span>
              </div>
            </div>
            <Badge kind={investment.status}>{statusLabel(investment.status)}</Badge>
          </div>
          <div className="faint" style={{ fontSize: 12, marginBottom: 10 }}>
            Given {formatCurrency(investment.givenAmount)}
            {investment.profitAmount > 0 && ` · Profit ${formatCurrency(investment.profitAmount)}`}
          </div>
          <div
            style={{
              height: 12,
              background: 'var(--surface-3)',
              borderRadius: 99,
              overflow: 'hidden',
              display: 'flex',
            }}
            title={`Given ${givenProgress.toFixed(1)}% · Pending ${pendingProgress.toFixed(1)}%`}
          >
            <div
              style={{
                height: '100%',
                width: `${givenProgress}%`,
                background: investment.pendingAmount <= 0 ? 'var(--green)' : 'var(--accent)',
                transition: 'width 0.3s',
              }}
            />
          </div>
          <div className="row row--between" style={{ marginTop: 8, fontSize: 12 }}>
            <span className="faint">{givenProgress.toFixed(0)}%</span>
            <span className="faint">{pendingProgress.toFixed(0)}%</span>
          </div>
          {investment.pendingAmount <= 0 && (
            <div
              className="row"
              style={{
                gap: 6,
                marginTop: 12,
                color: 'var(--green)',
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              <CheckCircle2 size={16} />{' '}
              {investment.profitAmount > 0
                ? 'Principal complete — profit running'
                : 'Fully completed'}
            </div>
          )}
        </div>
      </div>

      {/* 4. Transaction Activity */}
      <div className="card">
        <div className="card__head">
          <div className="card__title">Transaction Activity ({invTxs.length})</div>
          <button className="btn btn--sm btn--primary" onClick={openPay}>
            <Plus size={14} /> Add
          </button>
        </div>
        <div className="card__body card__body--tight">
          {invTxs.length === 0 ? (
            <EmptyState
              title="No payments yet"
              desc="Record a payment to update given, pending, and profit amounts."
              icon={<HandCoins size={24} />}
            />
          ) : (
            <div className="table-wrap" style={{ border: 'none' }}>
              <table className="table" style={{ minWidth: 560 }}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Mode</th>
                    <th className="num">Amount Entered</th>
                    <th className="num">Running Given</th>
                    <th className="num">Running Pending</th>
                    <th className="num">Running Profit</th>
                    <th>Remarks</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {invTxs.map((t) => (
                    <tr key={t.id}>
                      <td className="nowrap cell-muted">{formatDate(t.date)}</td>
                      <td className="cell-muted">
                        {t.paymentMode === 'bank'
                          ? `Bank — ${nameFrom(bankMap, t.bankId)}`
                          : 'Cash'}
                      </td>
                      <td className="num amount-pos">{formatCurrency(t.amount)}</td>
                      <td className="num">{formatCurrency(t.runningGivenAmount)}</td>
                      <td className="num">{formatCurrency(t.runningPendingAmount)}</td>
                      <td className="num">{formatCurrency(t.runningProfitAmount)}</td>
                      <td>
                        <div className="cell-muted">{t.remarks || '—'}</div>
                      </td>
                      <td className="actions-cell">
                        <span className="row-actions">
                          <button
                            className="icon-btn"
                            title="Edit"
                            onClick={() => openEditPay(t)}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            className="icon-btn icon-btn--danger"
                            title="Remove"
                            onClick={() => setDeletePay(t)}
                          >
                            <Trash2 size={14} />
                          </button>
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

      <Modal
        open={payOpen}
        title={editingPay ? 'Edit Payment' : 'Record Payment'}
        subtitle={`Pending ${formatCurrency(investment.pendingAmount)} · amounts above pending become profit`}
        onClose={closePay}
        footer={
          <>
            <button className="btn" onClick={closePay}>
              Cancel
            </button>
            <button
              className="btn btn--primary"
              onClick={submitPay}
              disabled={paySaveDisabled}
            >
              {editingPay ? 'Save changes' : 'Record payment'}
            </button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Date" required>
            <input
              className="input"
              type="date"
              value={payForm.date}
              onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
            />
          </Field>
          <Field label="Amount" required error={payError}>
            <input
              className="input"
              type="number"
              min={0}
              step="any"
              value={payForm.amount || ''}
              onKeyDown={blockNegativeNumberKeys}
              onChange={(e) => {
                setPayError('')
                onNonNegativeChange(e.target.value, (n) =>
                  setPayForm({ ...payForm, amount: n }),
                )
              }}
            />
          </Field>
          <Field label="Payment Mode" required hint="Cash or bank account used for this payout">
            <RadioGroup<SettlementMode>
              value={payForm.paymentMode}
              onChange={(v) => setPayForm({ ...payForm, paymentMode: v, bankId: v === 'cash' ? null : payForm.bankId })}
              options={[{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }]}
            />
          </Field>
          <Field label="Bank" required={payForm.paymentMode === 'bank'} full>
            <SearchSelect
              options={toOptions(banks.filter((b) => b.status === 'active'), { selectedId: payForm.bankId })}
              value={payForm.bankId}
              onChange={(v) => setPayForm({ ...payForm, bankId: v })}
              disabled={payForm.paymentMode === 'cash'}
              placeholder={payForm.paymentMode === 'cash' ? 'Not applicable' : 'Select bank…'}
            />
          </Field>
          <Field label="Remarks" full>
            <textarea
              className="textarea"
              value={payForm.remarks}
              onChange={(e) => setPayForm({ ...payForm, remarks: e.target.value })}
              placeholder="Optional notes"
            />
          </Field>
        </div>
        <div className="faint" style={{ fontSize: 12, marginTop: 10 }}>
          If payment exceeds pending, the overflow is automatically recorded as profit.
          A linked debit entry will be posted to the {payForm.paymentMode === 'cash' ? 'Cash' : 'Bank'} register.
        </div>
      </Modal>

      {editForm && (
        <Modal
          open={editOpen}
          title="Edit Investment"
          subtitle={nameFrom(investorMap, investment.investorId)}
          onClose={() => setEditOpen(false)}
          footer={
            <>
              <button className="btn" onClick={() => setEditOpen(false)}>
                Cancel
              </button>
              <button
                className="btn btn--primary"
                onClick={submitEdit}
                disabled={!isDirty(editForm, editBaseline, HEADER_EDIT_KEYS)}
              >
                Save changes
              </button>
            </>
          }
        >
          <div className="form-grid">
            <Field label="Investor" required error={editErrors.investorId} full>
              <SearchSelect
                options={toOptions(lookups.investors, { selectedId: editForm.investorId })}
                value={editForm.investorId}
                onChange={(v) => setEditForm({ ...editForm, investorId: v })}
                placeholder="Select investor…"
              />
            </Field>
            <Field label="Investment Amount" required error={editErrors.investmentAmount}>
              <input
                className="input"
                type="number"
                min={0}
                step="any"
                value={editForm.investmentAmount || ''}
                onKeyDown={blockNegativeNumberKeys}
                onChange={(e) =>
                  onNonNegativeChange(e.target.value, (n) =>
                    setEditForm({ ...editForm, investmentAmount: n }),
                  )
                }
              />
            </Field>
            <Field
              label="Created Date"
              required
              error={editErrors.date}
              hint="Investment date cannot be changed after creation"
            >
              <input
                className="input"
                type="date"
                value={editForm.date}
                disabled
              />
            </Field>
            <Field label="Tentative Deal (%)" error={editErrors.tentativeDealPercent}>
              <input
                className="input"
                type="number"
                min={0}
                step="any"
                value={editForm.tentativeDealPercent || ''}
                onKeyDown={blockNegativeNumberKeys}
                onChange={(e) =>
                  onNonNegativeChange(e.target.value, (n) =>
                    setEditForm({
                      ...editForm,
                      tentativeDealPercent: n,
                    }),
                  )
                }
              />
            </Field>
            <Field label="Funding Source" required hint="Cash or bank account for this investment">
              <RadioGroup<SettlementMode>
                value={editForm.fundingMode}
                onChange={(v) => setEditForm({ ...editForm, fundingMode: v, bankId: v === 'cash' ? null : editForm.bankId })}
                options={[{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }]}
              />
            </Field>
            <Field label="Bank" required={editForm.fundingMode === 'bank'} error={editErrors.bankId} full>
              <SearchSelect
                options={toOptions(banks.filter((b) => b.status === 'active'), { selectedId: editForm.bankId })}
                value={editForm.bankId}
                onChange={(v) => setEditForm({ ...editForm, bankId: v })}
                disabled={editForm.fundingMode === 'cash'}
                placeholder={editForm.fundingMode === 'cash' ? 'Not applicable' : 'Select bank…'}
              />
            </Field>
            <Field label="Notes" full>
              <textarea
                className="textarea"
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
              />
            </Field>
          </div>
          <div className="faint" style={{ fontSize: 12, marginTop: 10 }}>
            Changing the investment amount recomputes given, pending, and profit from the
            transaction ledger.
          </div>
        </Modal>
      )}

      <ConfirmDialog
        open={!!deletePay}
        title="Remove payment?"
        message={`This removes the ${formatCurrency(deletePay?.amount ?? 0)} payment and recomputes given, pending, and profit.`}
        confirmLabel="Remove"
        danger
        onConfirm={confirmDeletePay}
        onCancel={() => setDeletePay(null)}
      />
    </div>
  )
}
