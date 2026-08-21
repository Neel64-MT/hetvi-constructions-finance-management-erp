import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Plus,
  Trash2,
  Pencil,
  HandCoins,
  IndianRupee,
  Percent,
  Wallet,
  Clock,
  Building2,
} from 'lucide-react'
import type { SettlementMode } from '../../types'
import type { LoanStatusDto } from '../../api/loanTypes'
import { useCollection } from '../../data/hooks'
import { Field, Badge, EmptyState, RadioGroup } from '../../components/ui'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import CountUp from '../../components/CountUp'
import { useToast } from '../../components/Toast'
import { toOptions } from '../../lib/refs'
import { formatCurrency, formatDate, todayISO } from '../../lib/format'
import { blockNegativeNumberKeys, onNonNegativeChange } from '../../lib/numbers'
import { isDirty } from '../../lib/dirty'
import { useAuth } from '../../context/AuthContext'
import { useSyncPageLoading } from '../../context/PageLoadingContext'
import {
  dtoToLoanRow,
  dtoToRepaymentRow,
  loanToApiForm,
  repaymentToApiForm,
  type ApiLoanForm,
  type ApiRepaymentForm,
  type LoanRepaymentRow,
  type LoanRow,
} from '../../lib/loanMappers'
import { canWriteLoans } from '../../lib/permissions'
import { useServerLoans } from './useServerLoans'

const emptyRepayment = (): ApiRepaymentForm => ({
  date: todayISO(),
  paidAmount: 0,
  principalPaid: 0,
  interestPaid: 0,
  paymentMode: 'bank',
  bankId: null,
  referenceNumber: '',
  remarks: '',
})

const REPAY_EDIT_KEYS = [
  'date',
  'paidAmount',
  'principalPaid',
  'interestPaid',
  'paymentMode',
  'bankId',
  'referenceNumber',
  'remarks',
]

const HEADER_EDIT_KEYS = [
  'loanType',
  'loanSource',
  'partyKind',
  'lenderBankId',
  'agencyId',
  'title',
  'principalAmount',
  'interestType',
  'interestRate',
  'loanDate',
  'dueDate',
  'referenceNumber',
  'notes',
  'fundingMode',
  'fundingBankId',
]

function loanTypeLabel(t: string): string {
  return t === 'taken' ? 'Loan Taken' : 'Loan Given'
}

function statusLabel(s: LoanStatusDto): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** UI copy for repayment direction — taken = paying, given = receiving. */
function repaymentDirectionCopy(loanType: 'taken' | 'given') {
  if (loanType === 'given') {
    return {
      banner: 'You are receiving — reduces loan outstanding (interest first, then principal)',
      addCta: 'Add Receipt',
      modalTitleAdd: 'Add Receipt',
      modalTitleEdit: 'Edit Receipt',
      recordButton: 'Record receipt',
      amountLabel: 'Received Amount',
      principalLabel: 'Principal Received',
      interestLabel: 'Interest Received',
      historyAmountCol: 'Received',
      amountMustBePositive: 'Received amount must be > 0',
      amountsMustMatch: 'Principal + interest must equal received amount',
      emptyTitle: 'No receipts yet',
      emptyDesc: 'Record partial or full receipts until the loan is settled.',
      toastCreated: 'Receipt recorded',
      toastUpdated: 'Receipt updated',
      historyTitle: 'Receipt History',
    }
  }
  return {
    banner: 'You are paying — reduces loan outstanding (interest first, then principal)',
    addCta: 'Add Payment',
    modalTitleAdd: 'Add Payment',
    modalTitleEdit: 'Edit Payment',
    recordButton: 'Record payment',
    amountLabel: 'Paid Amount',
    principalLabel: 'Principal Paid',
    interestLabel: 'Interest Paid',
    historyAmountCol: 'Paid',
    amountMustBePositive: 'Paid amount must be > 0',
    amountsMustMatch: 'Principal + interest must equal paid amount',
    emptyTitle: 'No payments yet',
    emptyDesc: 'Record partial or full payments until the loan is settled.',
    toastCreated: 'Payment recorded',
    toastUpdated: 'Payment updated',
    historyTitle: 'Payment History',
  }
}

/** Split a total interest-first, then principal. Caps so a final payment can reach exactly zero. */
function allocateFromPaidAmount(
  paidAmount: number,
  outstandingPrincipal: number,
  outstandingInterest: number,
): { principalPaid: number; interestPaid: number; paidAmount: number } {
  const interestCap = round2(Math.max(0, outstandingInterest))
  const principalCap = round2(Math.max(0, outstandingPrincipal))
  const maxPayable = round2(interestCap + principalCap)
  let paid = round2(Math.max(0, paidAmount))
  if (paid > maxPayable) paid = maxPayable

  if (maxPayable > 0 && paid + 0.0001 >= maxPayable) {
    return {
      paidAmount: maxPayable,
      principalPaid: principalCap,
      interestPaid: interestCap,
    }
  }

  const interestPaid = round2(Math.min(paid, interestCap))
  const principalPaid = round2(Math.min(paid - interestPaid, principalCap))
  return {
    paidAmount: round2(principalPaid + interestPaid),
    principalPaid,
    interestPaid,
  }
}

function sortRepayments(rows: LoanRepaymentRow[]): LoanRepaymentRow[] {
  return rows.slice().sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date)
    const aAt = a.createdAt || ''
    const bAt = b.createdAt || ''
    if (aAt !== bAt) return bAt.localeCompare(aAt)
    return 0
  })
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export default function LoanDetailApi() {
  const { id } = useParams<{ id: string }>()
  const banks = useCollection('banks')
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const canWrite = canWriteLoans(user)
  const {
    getLoan,
    parseApiError,
    saving,
    updateLoan,
    createRepayment,
    updateRepayment,
    removeRepayment,
  } = useServerLoans()

  const [loan, setLoan] = useState<LoanRow | null>(null)
  const [repayments, setRepayments] = useState<LoanRepaymentRow[]>([])
  const [loadError, setLoadError] = useState(false)
  const [loading, setLoading] = useState(true)

  const [payOpen, setPayOpen] = useState(false)
  const [editingPay, setEditingPay] = useState<LoanRepaymentRow | null>(null)
  const [payForm, setPayForm] = useState<ApiRepaymentForm>(emptyRepayment())
  const [payBaseline, setPayBaseline] = useState<ApiRepaymentForm | null>(null)
  const [payErrors, setPayErrors] = useState<Record<string, string>>({})

  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState<ApiLoanForm | null>(null)
  const [editBaseline, setEditBaseline] = useState<ApiLoanForm | null>(null)
  const [editErrors, setEditErrors] = useState<Record<string, string>>({})

  const [deletePay, setDeletePay] = useState<LoanRepaymentRow | null>(null)

  const activeBanks = useMemo(() => banks.filter((b) => b.status === 'active'), [banks])
  const hasRepayments = repayments.length > 0
  const repaymentsLocked = loan?.status === 'closed' || loan?.status === 'cancelled'

  useSyncPageLoading(loading || saving)

  const handleAuthError = useCallback(
    async (e: unknown, setFieldErrors?: (f: Record<string, string>) => void) => {
      const { fieldErrors, message, status } = parseApiError(e)
      if (status === 401) {
        await logout()
        return
      }
      if (status === 403) {
        toast('You do not have permission for this action', 'error')
        return
      }
      if (status === 404) {
        setLoadError(true)
        setLoan(null)
        return
      }
      setFieldErrors?.(fieldErrors)
      toast(message, 'error')
    },
    [parseApiError, logout, toast],
  )

  const applyLoanDto = useCallback((dto: Awaited<ReturnType<typeof getLoan>>) => {
    const row = dtoToLoanRow(dto)
    setLoan(row)
    setRepayments(sortRepayments(row.repayments ?? (dto.repayments ?? []).map(dtoToRepaymentRow)))
  }, [])

  const loadLoan = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setLoadError(false)
    try {
      const dto = await getLoan(id)
      applyLoanDto(dto)
    } catch (e) {
      await handleAuthError(e)
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [id, getLoan, applyLoanDto, handleAuthError])

  useEffect(() => {
    void loadLoan()
  }, [loadLoan])

  if (loading && !loan) {
    return (
      <div>
        <Link to="/loans" className="btn btn--sm">
          <ArrowLeft size={14} /> Back
        </Link>
        <div style={{ marginTop: 20 }}>
          <EmptyState title="Loading loan…" desc="" />
        </div>
      </div>
    )
  }

  if (!loan || loadError) {
    return (
      <div>
        <Link to="/loans" className="btn btn--sm">
          <ArrowLeft size={14} /> Back
        </Link>
        <div style={{ marginTop: 20 }}>
          <EmptyState title="Loan not found" desc="It may have been deleted." />
        </div>
      </div>
    )
  }

  const counterparty =
    loan.loanSource === 'bank'
      ? loan.lenderBankName || '—'
      : loan.vendorName || loan.agencyName || '—'

  const fundingLabel =
    loan.fundingMode === 'bank'
      ? `Bank — ${loan.fundingBankName || '—'}`
      : 'Cash'

  const repayCopy = repaymentDirectionCopy(loan.loanType)

  const openPay = () => {
    if (!canWrite) {
      toast('You do not have permission for this action', 'error')
      return
    }
    if (repaymentsLocked) {
      toast(`Cannot add repayments to a ${loan.status} loan`, 'error')
      return
    }
    const initial: ApiRepaymentForm = {
      ...emptyRepayment(),
      paymentMode: loan.fundingMode ?? 'cash',
      bankId: loan.fundingMode === 'bank' ? (loan.fundingBankId ?? null) : null,
    }
    const principalCap = round2(Math.max(0, loan.outstandingPrincipal))
    const interestCap = round2(
      Math.max(0, loan.outstandingInterest ?? loan.suggestedInterestDue ?? 0),
    )
    const split = allocateFromPaidAmount(
      round2(principalCap + interestCap),
      principalCap,
      interestCap,
    )
    setEditingPay(null)
    setPayForm({ ...initial, ...split })
    setPayBaseline(null)
    setPayErrors({})
    setPayOpen(true)
  }

  const openEditPay = (t: LoanRepaymentRow) => {
    if (!canWrite) {
      toast('You do not have permission for this action', 'error')
      return
    }
    if (loan.status === 'cancelled') {
      toast('Cannot edit repayments on a cancelled loan', 'error')
      return
    }
    const initial = repaymentToApiForm(t)
    setEditingPay(t)
    setPayForm(initial)
    setPayBaseline(initial)
    setPayErrors({})
    setPayOpen(true)
  }

  const closePay = () => {
    setPayOpen(false)
    setEditingPay(null)
    setPayBaseline(null)
  }

  const outstandingPrincipalCap = editingPay
    ? round2(loan.outstandingPrincipal + editingPay.principalPaid)
    : round2(Math.max(0, loan.outstandingPrincipal))

  const outstandingInterestCap = editingPay
    ? round2(
        (loan.outstandingInterest ?? loan.suggestedInterestDue ?? 0) + editingPay.interestPaid,
      )
    : round2(Math.max(0, loan.outstandingInterest ?? loan.suggestedInterestDue ?? 0))

  const totalOutstandingCap = round2(outstandingPrincipalCap + outstandingInterestCap)

  /** Received/Paid amount drives locked principal + interest (interest first). */
  const syncFromPaidAmount = (paidAmount: number) => {
    const split = allocateFromPaidAmount(
      paidAmount,
      outstandingPrincipalCap,
      outstandingInterestCap,
    )
    setPayForm({
      ...payForm,
      ...split,
    })
  }

  const submitPay = async () => {
    if (editingPay && payBaseline && !isDirty(payForm, payBaseline, REPAY_EDIT_KEYS)) return
    const e: Record<string, string> = {}
    if (!payForm.date) e.date = 'Required'
    if (payForm.paidAmount <= 0) e.paidAmount = repayCopy.amountMustBePositive
    if (payForm.principalPaid < 0) e.principalPaid = 'Cannot be negative'
    if (payForm.interestPaid < 0) e.interestPaid = 'Cannot be negative'
    if (round2(payForm.principalPaid + payForm.interestPaid) !== round2(payForm.paidAmount)) {
      e.paidAmount = repayCopy.amountsMustMatch
    }
    if (payForm.principalPaid > outstandingPrincipalCap + 0.001) {
      e.principalPaid = `Cannot exceed outstanding principal (${formatCurrency(outstandingPrincipalCap)})`
    }
    if (payForm.paidAmount > totalOutstandingCap + 0.001) {
      e.paidAmount = `Cannot exceed total outstanding (${formatCurrency(totalOutstandingCap)})`
    }
    if (payForm.paymentMode === 'bank' && !payForm.bankId) e.bankId = 'Select a bank'
    setPayErrors(e)
    if (Object.keys(e).length) return

    try {
      const result = editingPay
        ? await updateRepayment(loan.id, editingPay.id, payForm)
        : await createRepayment(loan.id, payForm)
      applyLoanDto(result.loan)
      toast(editingPay ? repayCopy.toastUpdated : repayCopy.toastCreated)
      closePay()
    } catch (err) {
      await handleAuthError(err, setPayErrors)
    }
  }

  const openEdit = () => {
    if (!canWrite) {
      toast('You do not have permission for this action', 'error')
      return
    }
    const initial = loanToApiForm(loan)
    setEditForm(initial)
    setEditBaseline(initial)
    setEditErrors({})
    setEditOpen(true)
  }

  const submitEdit = async () => {
    if (!editForm) return
    if (!isDirty(editForm, editBaseline, HEADER_EDIT_KEYS)) return
    const e: Record<string, string> = {}
    if (!editForm.title.trim()) e.title = 'Required'
    if (!editForm.loanDate) e.loanDate = 'Required'
    if (!editForm.principalAmount || editForm.principalAmount <= 0) {
      e.principalAmount = 'Amount must be > 0'
    }
    if (editForm.fundingMode === 'bank' && !editForm.fundingBankId) {
      e.fundingBankId = 'Required'
    }
    setEditErrors(e)
    if (Object.keys(e).length) return

    try {
      const updated = await updateLoan(loan.id, editForm)
      setLoan(updated)
      toast('Loan updated')
      setEditOpen(false)
      await loadLoan()
    } catch (err) {
      await handleAuthError(err, setEditErrors)
    }
  }

  const confirmDeletePay = async () => {
    if (!deletePay) return
    try {
      const result = await removeRepayment(loan.id, deletePay.id)
      applyLoanDto(result.loan)
      toast('Repayment removed', 'info')
      setDeletePay(null)
    } catch (e) {
      await handleAuthError(e)
      setDeletePay(null)
    }
  }

  const paySaveDisabled =
    !!editingPay && !!payBaseline && !isDirty(payForm, payBaseline, REPAY_EDIT_KEYS)

  const totalPaid = loan.totalPrincipalPaid + loan.totalInterestPaid

  return (
    <div>
      <div className="row row--between" style={{ marginBottom: 18 }}>
        <button className="btn btn--sm" onClick={() => navigate('/loans')}>
          <ArrowLeft size={14} /> Back to Loans
        </button>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn--sm" onClick={openEdit} disabled={saving}>
            <Pencil size={14} /> Edit loan
          </button>
          <button
            className="btn btn--primary btn--sm"
            onClick={openPay}
            disabled={saving || repaymentsLocked}
          >
            <Plus size={14} /> {repayCopy.addCta}
          </button>
        </div>
      </div>

      <div className="card investor-hero" style={{ marginBottom: 18 }}>
        <div className="investor-hero__inner">
          <div className="investor-hero__avatar" aria-hidden>
            <HandCoins size={28} />
          </div>
          <div className="investor-hero__main">
            <div className="investor-hero__top">
              <div>
                <div className="investor-hero__eyebrow">{loanTypeLabel(loan.loanType)}</div>
                <h2 className="investor-hero__name">{loan.title}</h2>
              </div>
              <Badge kind={loan.status}>{statusLabel(loan.status)}</Badge>
            </div>
            <div className="investor-hero__contacts">
              <div className="investor-hero__contact">
                <span className="investor-hero__contact-icon"><Building2 size={15} /></span>
                <div>
                  <div className="investor-hero__contact-label">
                    {loan.loanSource === 'bank' ? 'Lender Bank' : 'Party'}
                  </div>
                  <div className="investor-hero__contact-value">{counterparty}</div>
                </div>
              </div>
              <div className="investor-hero__contact">
                <span className="investor-hero__contact-icon"><Wallet size={15} /></span>
                <div>
                  <div className="investor-hero__contact-label">Funding</div>
                  <div className="investor-hero__contact-value">{fundingLabel}</div>
                </div>
              </div>
              <div className="investor-hero__contact">
                <span className="investor-hero__contact-icon"><Clock size={15} /></span>
                <div>
                  <div className="investor-hero__contact-label">Loan Date</div>
                  <div className="investor-hero__contact-value">{formatDate(loan.loanDate)}</div>
                </div>
              </div>
              <div className="investor-hero__contact">
                <span className="investor-hero__contact-icon"><Percent size={15} /></span>
                <div>
                  <div className="investor-hero__contact-label">Interest</div>
                  <div className="investor-hero__contact-value">
                    {loan.interestType === 'none'
                      ? 'None'
                      : `${loan.interestType} @ ${loan.interestRate}%`}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="kpi-grid kpi-grid--6">
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Principal</div>
              <div className="kpi__value">
                <CountUp value={loan.principalAmount} format={formatCurrency} />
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
              <div className="kpi__label">Outstanding Principal</div>
              <div className="kpi__value">
                <CountUp value={loan.outstandingPrincipal} format={formatCurrency} />
              </div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--amber)' }}>
              <Wallet size={20} />
            </div>
          </div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Outstanding Interest</div>
              <div className="kpi__value">
                <CountUp value={loan.outstandingInterest} format={formatCurrency} />
              </div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--purple)' }}>
              <Percent size={20} />
            </div>
          </div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Total Outstanding</div>
              <div className="kpi__value">
                <CountUp value={loan.totalOutstanding} format={formatCurrency} />
              </div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--rose)' }}>
              <HandCoins size={20} />
            </div>
          </div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Principal Paid</div>
              <div className="kpi__value">
                <CountUp value={loan.totalPrincipalPaid} format={formatCurrency} />
              </div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--green)' }}>
              <IndianRupee size={20} />
            </div>
          </div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Total Paid</div>
              <div className="kpi__value">
                <CountUp value={totalPaid} format={formatCurrency} />
              </div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--teal)' }}>
              <Wallet size={20} />
            </div>
          </div>
        </div>
      </div>

      {(loan.accruedInterest != null || loan.suggestedInterestDue != null) && (
        <div className="card" style={{ marginTop: 16, marginBottom: 8, padding: '12px 16px' }}>
          <div className="row" style={{ gap: 24, flexWrap: 'wrap' }}>
            {loan.accruedInterest != null ? (
              <div>
                <span className="cell-muted">Accrued interest: </span>
                <span className="cell-strong">{formatCurrency(loan.accruedInterest)}</span>
              </div>
            ) : null}
            {loan.suggestedInterestDue != null ? (
              <div>
                <span className="cell-muted">Suggested interest due: </span>
                <span className="cell-strong">{formatCurrency(loan.suggestedInterestDue)}</span>
              </div>
            ) : null}
            {loan.dueDate ? (
              <div>
                <span className="cell-muted">Due date: </span>
                <span className="cell-strong">{formatDate(loan.dueDate)}</span>
              </div>
            ) : null}
            {loan.referenceNumber ? (
              <div>
                <span className="cell-muted">Reference: </span>
                <span className="cell-strong">{loan.referenceNumber}</span>
              </div>
            ) : null}
            <div>
              <span className="cell-muted">Interest paid: </span>
              <span className="cell-strong">{formatCurrency(loan.totalInterestPaid)}</span>
            </div>
          </div>
          {loan.notes ? (
            <p className="cell-muted" style={{ marginTop: 8, marginBottom: 0 }}>{loan.notes}</p>
          ) : null}
        </div>
      )}

      <div className="card" style={{ marginTop: 18 }}>
        <div className="row row--between" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{repayCopy.historyTitle}</h3>
        </div>
        {repayments.length === 0 ? (
          <EmptyState
            title={repayCopy.emptyTitle}
            desc={repayCopy.emptyDesc}
            action={
              canWrite && !repaymentsLocked ? (
                <button type="button" className="btn btn--primary btn--sm" onClick={openPay}>
                  <Plus size={14} /> {repayCopy.addCta}
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th className="num">{repayCopy.historyAmountCol}</th>
                  <th className="num">Principal</th>
                  <th className="num">Interest</th>
                  <th>Mode</th>
                  <th>Bank</th>
                  <th className="num">Running Outstanding</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {repayments.map((r) => (
                  <tr key={r.id}>
                    <td className="nowrap cell-muted">{formatDate(r.date)}</td>
                    <td className="num">{formatCurrency(r.paidAmount)}</td>
                    <td className="num">{formatCurrency(r.principalPaid)}</td>
                    <td className="num">{formatCurrency(r.interestPaid)}</td>
                    <td className="cell-muted">{r.paymentMode}</td>
                    <td>{r.bankName || '—'}</td>
                    <td className="num">{formatCurrency(r.runningTotalOutstanding)}</td>
                    <td className="num">
                      {canWrite && loan.status !== 'cancelled' ? (
                        <span className="row-actions">
                          <button className="icon-btn" title="Edit" onClick={() => openEditPay(r)}>
                            <Pencil size={15} />
                          </button>
                          <button
                            className="icon-btn icon-btn--danger"
                            title="Delete"
                            onClick={() => setDeletePay(r)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={payOpen}
        title={editingPay ? repayCopy.modalTitleEdit : repayCopy.modalTitleAdd}
        subtitle={loan.title}
        onClose={closePay}
        footer={
          <>
            <button className="btn" onClick={closePay} disabled={saving}>
              Cancel
            </button>
            <button
              className="btn btn--primary"
              onClick={() => void submitPay()}
              disabled={saving || paySaveDisabled}
            >
              {saving ? 'Saving…' : editingPay ? 'Save changes' : repayCopy.recordButton}
            </button>
          </>
        }
      >
        <div className="form-grid">
          <div
            className="cell-muted"
            style={{
              gridColumn: '1 / -1',
              padding: '10px 12px',
              borderRadius: 8,
              background: 'var(--surface-2)',
              fontSize: 13,
              lineHeight: 1.4,
            }}
          >
            {repayCopy.banner}
          </div>
          <Field label="Date" required error={payErrors.date}>
            <input
              className="input"
              type="date"
              value={payForm.date}
              onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
            />
          </Field>
          <Field label="Reference No" error={payErrors.referenceNumber}>
            <input
              className="input"
              value={payForm.referenceNumber}
              onChange={(e) => setPayForm({ ...payForm, referenceNumber: e.target.value })}
            />
          </Field>
          <Field
            label={repayCopy.principalLabel}
            disabled
            hint={!editingPay ? `Max ${formatCurrency(outstandingPrincipalCap)}` : undefined}
          >
            <input
              className="input"
              type="number"
              disabled
              value={payForm.principalPaid || ''}
              readOnly
            />
          </Field>
          <Field
            label={repayCopy.interestLabel}
            disabled
            hint={
              outstandingInterestCap > 0 && !editingPay
                ? `Suggested: ${formatCurrency(outstandingInterestCap)}`
                : undefined
            }
          >
            <input
              className="input"
              type="number"
              disabled
              value={payForm.interestPaid || ''}
              readOnly
            />
          </Field>
          <Field
            label={repayCopy.amountLabel}
            required
            error={payErrors.paidAmount}
            full
            hint={
              !editingPay
                ? `Remaining principal ${formatCurrency(outstandingPrincipalCap)}${
                    outstandingInterestCap > 0
                      ? ` · Interest due ${formatCurrency(outstandingInterestCap)}`
                      : ''
                  }`
                : undefined
            }
          >
            <input
              className="input"
              type="number"
              min={0}
              step="any"
              value={payForm.paidAmount || ''}
              onKeyDown={blockNegativeNumberKeys}
              onChange={(e) =>
                onNonNegativeChange(e.target.value, (n) => syncFromPaidAmount(n))
              }
            />
          </Field>
          <Field label="Payment Mode" required>
            <RadioGroup<SettlementMode>
              value={payForm.paymentMode}
              onChange={(v) =>
                setPayForm({
                  ...payForm,
                  paymentMode: v,
                  bankId: v === 'cash' ? null : payForm.bankId,
                })
              }
              options={[
                { value: 'bank', label: 'Bank' },
                { value: 'cash', label: 'Cash' },
              ]}
            />
          </Field>
          <Field
            label="Bank"
            required={payForm.paymentMode === 'bank'}
            error={payErrors.bankId}
            full
            disabled={payForm.paymentMode === 'cash'}
            hint={payForm.paymentMode === 'cash' ? 'Bank is not used for cash payments' : undefined}
          >
            <SearchSelect
              options={toOptions(activeBanks, { selectedId: payForm.bankId })}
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
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={editOpen && !!editForm}
        title="Edit Loan"
        subtitle={hasRepayments ? 'Structural fields may be locked after repayments' : loan.title}
        onClose={() => setEditOpen(false)}
        footer={
          <>
            <button className="btn" onClick={() => setEditOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button
              className="btn btn--primary"
              onClick={() => void submitEdit()}
              disabled={
                saving ||
                (!!editForm &&
                  !!editBaseline &&
                  !isDirty(editForm, editBaseline, HEADER_EDIT_KEYS))
              }
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </>
        }
      >
        {editForm ? (
          <div className="form-grid">
            <Field label="Title" required error={editErrors.title} full>
              <input
                className="input"
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
              />
            </Field>
            <Field label="Loan Date" required error={editErrors.loanDate} disabled={hasRepayments}>
              <input
                className="input"
                type="date"
                value={editForm.loanDate}
                disabled={hasRepayments}
                onChange={(e) => setEditForm({ ...editForm, loanDate: e.target.value })}
              />
            </Field>
            <Field label="Due Date" error={editErrors.dueDate}>
              <input
                className="input"
                type="date"
                value={editForm.dueDate}
                onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })}
              />
            </Field>
            <Field label="Principal Amount" required error={editErrors.principalAmount} disabled={hasRepayments}>
              <input
                className="input"
                type="number"
                min={0}
                step="any"
                disabled={hasRepayments}
                value={editForm.principalAmount || ''}
                onKeyDown={blockNegativeNumberKeys}
                onChange={(e) =>
                  onNonNegativeChange(e.target.value, (n) =>
                    setEditForm({ ...editForm, principalAmount: n }),
                  )
                }
              />
            </Field>
            <Field label="Reference No">
              <input
                className="input"
                value={editForm.referenceNumber}
                onChange={(e) => setEditForm({ ...editForm, referenceNumber: e.target.value })}
              />
            </Field>
            <Field label="Interest Type" error={editErrors.interestType} disabled={hasRepayments}>
              <select
                className="select"
                value={editForm.interestType}
                disabled={hasRepayments}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    interestType: e.target.value as ApiLoanForm['interestType'],
                  })
                }
              >
                <option value="none">None</option>
                <option value="simple">Simple</option>
                <option value="compound">Compound</option>
              </select>
            </Field>
            <Field
              label="Interest Rate (% p.a.)"
              error={editErrors.interestRate}
              disabled={hasRepayments || editForm.interestType === 'none'}
            >
              <input
                className="input"
                type="number"
                min={0}
                step="any"
                disabled={hasRepayments || editForm.interestType === 'none'}
                value={editForm.interestType === 'none' ? '' : editForm.interestRate || ''}
                onKeyDown={blockNegativeNumberKeys}
                onChange={(e) =>
                  onNonNegativeChange(e.target.value, (n) =>
                    setEditForm({ ...editForm, interestRate: n }),
                  )
                }
              />
            </Field>
            <Field label="Funding Via" error={editErrors.fundingMode} disabled={hasRepayments}>
              <RadioGroup<SettlementMode>
                value={editForm.fundingMode}
                disabled={hasRepayments}
                onChange={(v) =>
                  setEditForm({
                    ...editForm,
                    fundingMode: v,
                    fundingBankId: v === 'cash' ? null : editForm.fundingBankId,
                  })
                }
                options={[
                  { value: 'bank', label: 'Bank' },
                  { value: 'cash', label: 'Cash' },
                ]}
              />
            </Field>
            <Field
              label="Funding Bank"
              required={editForm.fundingMode === 'bank'}
              error={editErrors.fundingBankId}
              full
              disabled={hasRepayments || editForm.fundingMode === 'cash'}
              hint={
                editForm.fundingMode === 'cash'
                  ? 'Bank is not used for cash funding'
                  : hasRepayments
                    ? 'Locked after payments exist'
                    : undefined
              }
            >
              <SearchSelect
                options={toOptions(activeBanks, { selectedId: editForm.fundingBankId })}
                value={editForm.fundingBankId}
                onChange={(v) => setEditForm({ ...editForm, fundingBankId: v })}
                disabled={hasRepayments || editForm.fundingMode === 'cash'}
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
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!deletePay}
        title="Delete repayment?"
        message="This removes the repayment and its linked bank/cash entry, then recalculates outstanding balances."
        confirmLabel="Delete"
        danger
        onConfirm={() => void confirmDeletePay()}
        onCancel={() => setDeletePay(null)}
      />
    </div>
  )
}
