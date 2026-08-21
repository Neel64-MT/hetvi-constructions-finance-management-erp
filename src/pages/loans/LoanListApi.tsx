import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Eye, Pencil, Trash2 } from 'lucide-react'
import type { LoanSource, SettlementMode } from '../../types'
import type { InterestTypeDto, LoanStatusDto, LoanTypeDto } from '../../api/loanTypes'
import { useCollection, useLookups } from '../../data/hooks'
import { PageHeader, Field, Badge, RadioGroup } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import CollapsibleFilterPanel from '../../components/CollapsibleFilterPanel'
import { useToast } from '../../components/Toast'
import { toOptions } from '../../lib/refs'
import { formatCurrency, formatDate, formatDateDMY, todayISO, monthStartISO } from '../../lib/format'
import { blockNegativeNumberKeys, onNonNegativeChange } from '../../lib/numbers'
import { useAuth } from '../../context/AuthContext'
import { useSyncPageLoading } from '../../context/PageLoadingContext'
import {
  loanToApiForm,
  type ApiLoanForm,
  type LoanRow,
} from '../../lib/loanMappers'
import { canWriteLoans } from '../../lib/permissions'
import { useServerLoans, type LoanListFilters } from './useServerLoans'

const emptyForm = (): ApiLoanForm => ({
  loanType: 'taken',
  loanSource: 'bank',
  partyKind: 'company',
  lenderBankId: null,
  agencyId: null,
  vendorId: null,
  title: '',
  principalAmount: 0,
  interestType: 'none',
  interestRate: 0,
  loanDate: todayISO(),
  dueDate: '',
  referenceNumber: '',
  notes: '',
  fundingMode: 'bank',
  fundingBankId: null,
})

const emptyFilters = (): LoanListFilters => ({
  loanType: '',
  loanSource: '',
  partyType: '',
  lenderBankId: null,
  agencyId: null,
  status: '',
  fromDate: monthStartISO(),
  toDate: todayISO(),
})

function loanTypeLabel(t: LoanTypeDto): string {
  return t === 'taken' ? 'Loan Taken' : 'Loan Given'
}

function loanSourceLabel(s: LoanSource | null | undefined): string {
  if (s === 'bank') return 'Bank'
  if (s === 'party') return 'Party'
  return '—'
}

function statusLabel(s: LoanStatusDto): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function mapFieldErrors(raw: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = { ...raw }
  if (raw.lenderBankId) out.bankId = raw.lenderBankId
  if (raw.agencyId) out.partyId = raw.agencyId
  if (raw.vendorId) out.partyId = raw.vendorId
  if (raw.principalAmount) out.amount = raw.principalAmount
  if (raw.loanDate) out.date = raw.loanDate
  if (raw.referenceNumber) out.referenceNo = raw.referenceNumber
  if (raw.fundingBankId) out.fundingBankId = raw.fundingBankId
  if (raw.fundingMode) out.paymentMode = raw.fundingMode
  return out
}

export default function LoanListApi() {
  const banks = useCollection('banks')
  const lookups = useLookups()
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const loans = useServerLoans()
  useSyncPageLoading(loans.loading || loans.saving)
  const canWrite = canWriteLoans(user)

  const [modalOpen, setModalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<LoanRow | null>(null)
  const [form, setForm] = useState<ApiLoanForm>(emptyForm())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<LoanRow | null>(null)
  const [filters, setFilters] = useState(emptyFilters)

  const activeBanks = useMemo(() => banks.filter((b) => b.status === 'active'), [banks])
  const activeAgencies = useMemo(
    () => lookups.agencies.filter((a) => a.status === 'active'),
    [lookups.agencies],
  )
  const activeVendors = useMemo(
    () => lookups.vendors.filter((v) => v.status === 'active'),
    [lookups.vendors],
  )

  const handleAuthError = async (e: unknown) => {
    const { fieldErrors, message, status } = loans.parseApiError(e)
    if (status === 401) {
      await logout()
      return
    }
    if (status === 403) {
      toast('You do not have permission for this action', 'error')
      return
    }
    setErrors(mapFieldErrors(fieldErrors))
    toast(message, 'error')
  }

  useEffect(() => {
    loans.setPage(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset page when filters change
  }, [
    filters.loanType,
    filters.loanSource,
    filters.partyType,
    filters.lenderBankId,
    filters.agencyId,
    filters.status,
    filters.fromDate,
    filters.toDate,
  ])

  useEffect(() => {
    void loans.refresh(filters).catch((e) => {
      void handleAuthError(e)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when list query inputs change
  }, [filters, loans.page, loans.debouncedSearch, loans.refresh])

  const openCreate = () => {
    if (!canWrite) {
      toast('You do not have permission for this action', 'error')
      return
    }
    setEditTarget(null)
    setForm(emptyForm())
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (loan: LoanRow) => {
    if (!canWrite) {
      toast('You do not have permission for this action', 'error')
      return
    }
    setEditTarget(loan)
    setForm(loanToApiForm(loan))
    setErrors({})
    setModalOpen(true)
  }

  const validate = (f: ApiLoanForm): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.title.trim()) e.title = 'Required'
    if (!f.loanDate) e.date = 'Required'
    if (!f.principalAmount || f.principalAmount <= 0) e.amount = 'Amount must be > 0'
    if (f.loanType === 'taken' && !f.loanSource) e.loanSource = 'Required'
    if (f.loanType === 'taken' && f.loanSource === 'bank' && !f.lenderBankId) e.bankId = 'Required'
    if (
      (f.loanType === 'given' || (f.loanType === 'taken' && f.loanSource === 'party')) &&
      ((f.partyKind === 'company' && !f.agencyId) ||
        (f.partyKind === 'individual' && !f.vendorId))
    ) {
      e.partyId = 'Required'
    }
    const fundingMode =
      f.loanType === 'taken' && f.loanSource === 'bank' ? 'bank' : f.fundingMode
    if (fundingMode === 'bank' && !f.fundingBankId) e.fundingBankId = 'Required'
    if (f.dueDate && f.loanDate && f.dueDate < f.loanDate) {
      e.dueDate = 'Due date must be on or after loan date'
    }
    if (f.interestRate < 0) e.interestRate = 'Cannot be negative'
    return e
  }

  const save = async () => {
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return

    try {
      if (editTarget) {
        await loans.updateLoan(editTarget.id, form)
        toast('Loan updated')
        setModalOpen(false)
        await loans.refresh(filters)
      } else {
        await loans.createLoan(form)
        toast('Loan created')
        setModalOpen(false)
        await loans.refresh(filters)
      }
    } catch (err) {
      await handleAuthError(err)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await loans.removeLoan(deleteTarget.id)
      toast('Loan deleted', 'info')
      setDeleteTarget(null)
      await loans.refresh(filters)
    } catch (err) {
      await handleAuthError(err)
    }
  }

  const activeFilterCount = [
    filters.loanType,
    filters.loanSource,
    filters.lenderBankId,
    filters.agencyId,
    filters.status,
    filters.fromDate !== monthStartISO() ? filters.fromDate : '',
    filters.toDate !== todayISO() ? filters.toDate : '',
  ].filter(Boolean).length

  const columns: Column<LoanRow>[] = useMemo(
    () => [
      {
        key: 'date',
        header: 'Date',
        render: (l) => <span className="nowrap cell-muted">{formatDate(l.loanDate)}</span>,
      },
      {
        key: 'type',
        header: 'Loan Type',
        render: (l) => <Badge kind={l.loanType}>{loanTypeLabel(l.loanType)}</Badge>,
      },
      {
        key: 'source',
        header: 'Source',
        render: (l) => (
          <span className="cell-muted">
            {l.loanType === 'taken' ? loanSourceLabel(l.loanSource) : 'Party'}
          </span>
        ),
      },
      {
        key: 'party',
        header: 'Party',
        render: (l) => <span>{l.vendorName || l.agencyName || '—'}</span>,
      },
      {
        key: 'bank',
        header: 'Bank',
        render: (l) => (
          <span>{l.lenderBankName || l.fundingBankName || '—'}</span>
        ),
      },
      {
        key: 'title',
        header: 'Title',
        className: 'cell-link',
        render: (l) => <span className="cell-strong">{l.title}</span>,
      },
      {
        key: 'ref',
        header: 'Reference',
        render: (l) => <span className="cell-muted">{l.referenceNumber || '—'}</span>,
      },
      {
        key: 'amount',
        header: 'Principal',
        align: 'right',
        render: (l) => formatCurrency(l.principalAmount),
      },
      {
        key: 'outstanding',
        header: 'Outstanding',
        align: 'right',
        render: (l) => formatCurrency(l.totalOutstanding),
      },
      {
        key: 'status',
        header: 'Status',
        render: (l) => <Badge kind={l.status}>{statusLabel(l.status)}</Badge>,
      },
      {
        key: 'actions',
        header: '',
        align: 'right',
        className: 'actions-cell',
        render: (l) => (
          <span className="row-actions" onClick={(e) => e.stopPropagation()}>
            <button
              className="icon-btn"
              title="View"
              onClick={(e) => {
                e.stopPropagation()
                navigate(`/loans/${l.id}`)
              }}
            >
              <Eye size={15} />
            </button>
            {canWrite ? (
              <>
                <button
                  className="icon-btn"
                  title="Edit"
                  onClick={(e) => {
                    e.stopPropagation()
                    openEdit(l)
                  }}
                >
                  <Pencil size={15} />
                </button>
                <button
                  className="icon-btn icon-btn--danger"
                  title="Delete"
                  onClick={(e) => {
                    e.stopPropagation()
                    setDeleteTarget(l)
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </>
            ) : null}
          </span>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openEdit/canWrite stable enough for columns
    [canWrite, navigate],
  )

  const onLoanTypeChange = (loanType: LoanTypeDto) => {
    const nextSource = loanType === 'taken' ? (form.loanSource ?? 'bank') : null
    setForm({
      ...form,
      loanType,
      loanSource: nextSource,
      lenderBankId: loanType === 'given' ? null : form.lenderBankId,
      agencyId: loanType === 'taken' && nextSource === 'bank' ? null : form.agencyId,
      vendorId: loanType === 'taken' && nextSource === 'bank' ? null : form.vendorId,
      fundingMode: nextSource === 'bank' ? 'bank' : form.fundingMode,
      fundingBankId:
        nextSource === 'bank'
          ? (form.fundingBankId ?? form.lenderBankId)
          : form.fundingMode === 'cash'
            ? null
            : form.fundingBankId,
    })
  }

  const onLoanSourceChange = (loanSource: LoanSource) => {
    setForm({
      ...form,
      loanSource,
      lenderBankId: loanSource === 'bank' ? form.lenderBankId : null,
      agencyId: loanSource === 'party' ? form.agencyId : null,
      vendorId: loanSource === 'party' ? form.vendorId : null,
      fundingMode: loanSource === 'bank' ? 'bank' : form.fundingMode,
      fundingBankId:
        loanSource === 'bank'
          ? (form.fundingBankId ?? form.lenderBankId)
          : form.fundingMode === 'cash'
            ? null
            : form.fundingBankId,
    })
  }

  const showPartyFields =
    form.loanType === 'given' || (form.loanType === 'taken' && form.loanSource === 'party')

  const partyOptions =
    form.partyKind === 'individual' ? activeVendors : activeAgencies
  const partySelectedId =
    form.partyKind === 'individual' ? form.vendorId : form.agencyId
  const partyHint =
    form.partyKind === 'individual'
      ? 'Uses Vendor master — add under Masters → Vendor if missing'
      : 'Uses Agency master (party) — add under Masters → Agency if missing'

  const onPartyKindChange = (partyKind: 'individual' | 'company') => {
    setForm({
      ...form,
      partyKind,
      agencyId: partyKind === 'company' ? form.agencyId : null,
      vendorId: partyKind === 'individual' ? form.vendorId : null,
    })
  }

  const onPartyChange = (id: string | null) => {
    if (form.partyKind === 'individual') {
      setForm({ ...form, vendorId: id, agencyId: null })
    } else {
      setForm({ ...form, agencyId: id, vendorId: null })
    }
  }

  return (
    <div>
      <PageHeader
        title="Loan"
        actions={
          <button className="btn btn--primary" onClick={openCreate} disabled={loans.saving}>
            <Plus size={16} /> New Loan
          </button>
        }
      />

      <CollapsibleFilterPanel activeFilterCount={activeFilterCount}>
        <div className="filters">
          <Field label="From">
            <input
              className="input"
              type="date"
              value={filters.fromDate}
              onChange={(e) => setFilters({ ...filters, fromDate: e.target.value })}
            />
          </Field>
          <Field label="To">
            <input
              className="input"
              type="date"
              value={filters.toDate}
              onChange={(e) => setFilters({ ...filters, toDate: e.target.value })}
            />
          </Field>
          <Field label="Loan Type">
            <select
              className="select"
              value={filters.loanType}
              onChange={(e) =>
                setFilters({ ...filters, loanType: e.target.value as '' | LoanTypeDto })
              }
            >
              <option value="">All</option>
              <option value="taken">Loan Taken</option>
              <option value="given">Loan Given</option>
            </select>
          </Field>
          <Field label="Source">
            <select
              className="select"
              value={filters.loanSource}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  loanSource: e.target.value as '' | LoanSource,
                  partyType: '',
                })
              }
            >
              <option value="">All</option>
              <option value="bank">Bank</option>
              <option value="party">Party</option>
            </select>
          </Field>
          <Field label="Status">
            <select
              className="select"
              value={filters.status}
              onChange={(e) =>
                setFilters({ ...filters, status: e.target.value as '' | LoanStatusDto })
              }
            >
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="closed">Closed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </Field>
          <Field label="Bank">
            <SearchSelect
              options={toOptions(banks, { selectedId: filters.lenderBankId })}
              value={filters.lenderBankId}
              onChange={(v) => setFilters({ ...filters, lenderBankId: v })}
              placeholder="All banks"
            />
          </Field>
          <Field label="Party">
            <SearchSelect
              options={toOptions(lookups.agencies, { selectedId: filters.agencyId })}
              value={filters.agencyId}
              onChange={(v) => setFilters({ ...filters, agencyId: v })}
              placeholder="All parties"
            />
          </Field>
          <div style={{ display: 'flex', alignItems: 'end' }}>
            {activeFilterCount > 0 && (
              <button className="btn" onClick={() => setFilters(emptyFilters())}>
                Clear filters
              </button>
            )}
          </div>
        </div>
      </CollapsibleFilterPanel>

      <DataTable
        columns={columns}
        rows={loans.items}
        rowKey={(l) => l.id}
        onRowClick={(l) => navigate(`/loans/${l.id}`)}
        searchQuery={loans.search}
        onSearchChange={loans.setSearch}
        searchPlaceholder="Search title / reference / party / bank…"
        emptyTitle="No loans"
        emptyDesc="Record a loan taken from a bank or party, or a loan given to a party."
        pageSize={loans.limit}
        serverSide
        total={loans.total}
        page={loans.page}
        onPageChange={loans.setPage}
        onPageSizeChange={(size) => { loans.setLimit(size); loans.setPage(1) }}
        loading={loans.loading}
        exportConfig={{
          filename: 'loans.xlsx',
          headers: [
            'Date',
            'Loan Type',
            'Source',
            'Party',
            'Bank',
            'Title',
            'Reference',
            'Principal',
            'Outstanding',
            'Status',
            'Interest Type',
            'Interest Rate',
            'Note',
          ],
          mapRow: (l) => ({
            Date: formatDateDMY(l.loanDate),
            'Loan Type': loanTypeLabel(l.loanType),
            Source: l.loanType === 'taken' ? loanSourceLabel(l.loanSource) : 'Party',
            Party: l.vendorName || l.agencyName || '',
            Bank: l.lenderBankName || l.fundingBankName || '',
            Title: l.title,
            Reference: l.referenceNumber ?? '',
            Principal: l.principalAmount,
            Outstanding: l.totalOutstanding,
            Status: statusLabel(l.status),
            'Interest Type': l.interestType,
            'Interest Rate': l.interestRate,
            Note: l.notes ?? '',
          }),
        }}
      />

      <Modal
        open={modalOpen}
        title={editTarget ? 'Edit Loan' : 'New Loan'}
        subtitle="Loan"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)} disabled={loans.saving}>
              Cancel
            </button>
            <button
              className="btn btn--primary"
              onClick={() => void save()}
              disabled={loans.saving}
            >
              {loans.saving ? 'Saving…' : editTarget ? 'Save changes' : 'Create loan'}
            </button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Loan Type" required full>
            <RadioGroup<LoanTypeDto>
              value={form.loanType}
              onChange={onLoanTypeChange}
              options={[
                { value: 'taken', label: 'Loan Taken' },
                { value: 'given', label: 'Loan Given' },
              ]}
            />
          </Field>

          {form.loanType === 'taken' ? (
            <Field label="Loan Source" required error={errors.loanSource} full>
              <RadioGroup<LoanSource>
                value={form.loanSource ?? 'bank'}
                onChange={onLoanSourceChange}
                options={[
                  { value: 'bank', label: 'Bank' },
                  { value: 'party', label: 'Party' },
                ]}
              />
            </Field>
          ) : null}

          {form.loanType === 'taken' && form.loanSource === 'bank' ? (
            <Field label="Bank (Lender)" required error={errors.bankId || errors.lenderBankId} full>
              <SearchSelect
                options={toOptions(activeBanks, { selectedId: form.lenderBankId })}
                value={form.lenderBankId}
                onChange={(v) =>
                  setForm({
                    ...form,
                    lenderBankId: v,
                    fundingMode: 'bank',
                    fundingBankId: v,
                  })
                }
                placeholder="Select bank…"
              />
            </Field>
          ) : null}

          {showPartyFields ? (
            <>
              <Field label="Party Type" required full>
                <RadioGroup<'individual' | 'company'>
                  value={form.partyKind}
                  onChange={onPartyKindChange}
                  options={[
                    { value: 'company', label: 'Company' },
                    { value: 'individual', label: 'Individual' },
                  ]}
                />
              </Field>
              <Field
                label="Party"
                required
                error={errors.partyId || errors.agencyId || errors.vendorId}
                hint={partyHint}
                full
              >
                <SearchSelect
                  options={toOptions(partyOptions as Array<{ id: string; name: string; status?: string }>, {
                    selectedId: partySelectedId,
                  })}
                  value={partySelectedId}
                  onChange={onPartyChange}
                  placeholder="Select party…"
                />
              </Field>
            </>
          ) : null}

          <Field label="Loan Date" required error={errors.date || errors.loanDate}>
            <input
              className="input"
              type="date"
              value={form.loanDate}
              onChange={(e) => setForm({ ...form, loanDate: e.target.value })}
            />
          </Field>
          <Field label="Due Date" error={errors.dueDate}>
            <input
              className="input"
              type="date"
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            />
          </Field>
          <Field label="Reference No" error={errors.referenceNo || errors.referenceNumber}>
            <input
              className="input"
              value={form.referenceNumber}
              onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
            />
          </Field>
          <Field label="Title" required error={errors.title} full>
            <input
              className="input"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </Field>
          <Field label="Principal Amount" required error={errors.amount || errors.principalAmount}>
            <input
              className="input"
              type="number"
              min={0}
              step="any"
              value={form.principalAmount || ''}
              onKeyDown={blockNegativeNumberKeys}
              onChange={(e) =>
                onNonNegativeChange(e.target.value, (n) =>
                  setForm({ ...form, principalAmount: n }),
                )
              }
            />
          </Field>
          <Field label="Interest Type" error={errors.interestType}>
            <select
              className="select"
              value={form.interestType}
              onChange={(e) =>
                setForm({
                  ...form,
                  interestType: e.target.value as InterestTypeDto,
                  interestRate:
                    e.target.value === 'none' ? 0 : form.interestRate,
                })
              }
            >
              <option value="none">None</option>
              <option value="simple">Simple</option>
              <option value="compound">Compound</option>
            </select>
          </Field>
          <Field label="Interest Rate (% p.a.)" error={errors.interestRate}>
            <input
              className="input"
              type="number"
              min={0}
              step="any"
              disabled={form.interestType === 'none'}
              value={form.interestType === 'none' ? '' : form.interestRate || ''}
              onKeyDown={blockNegativeNumberKeys}
              onChange={(e) =>
                onNonNegativeChange(e.target.value, (n) =>
                  setForm({ ...form, interestRate: n }),
                )
              }
            />
          </Field>
          <Field
            label="Proceeds / Payment Via"
            required
            error={errors.paymentMode || errors.fundingMode}
            hint={
              form.loanType === 'taken' && form.loanSource === 'bank'
                ? 'Locked to Bank when loan source is Bank'
                : 'Cash or bank account for the money movement'
            }
          >
            <RadioGroup<SettlementMode>
              value={form.fundingMode}
              disabled={form.loanType === 'taken' && form.loanSource === 'bank'}
              onChange={(v) =>
                setForm({
                  ...form,
                  fundingMode: v,
                  fundingBankId: v === 'cash' ? null : form.fundingBankId,
                })
              }
              options={[
                { value: 'bank', label: 'Bank' },
                { value: 'cash', label: 'Cash' },
              ]}
            />
          </Field>
          <Field
            label="Bank Account"
            required={form.fundingMode === 'bank'}
            error={errors.fundingBankId}
            full
          >
            <SearchSelect
              options={toOptions(activeBanks, { selectedId: form.fundingBankId })}
              value={form.fundingBankId}
              onChange={(v) => setForm({ ...form, fundingBankId: v })}
              disabled={form.fundingMode === 'cash'}
              placeholder={form.fundingMode === 'cash' ? 'Not applicable' : 'Select bank…'}
            />
          </Field>
          <Field label="Notes" full>
            <textarea
              className="textarea"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete loan?"
        message={`This removes "${deleteTarget?.title}" and its linked bank/cash entries and repayments.`}
        confirmLabel="Delete"
        danger
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
