import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import type { Loan, LoanSource, LoanType, SettlementMode } from '../../types'
import { useCollection, useLookups } from '../../data/hooks'
import { PageHeader, Field, Badge, RadioGroup } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import CollapsibleFilterPanel from '../../components/CollapsibleFilterPanel'
import { useToast } from '../../components/Toast'
import { toOptions, nameMap, nameFrom } from '../../lib/refs'
import { formatCurrency, formatDate, formatDateDMY, todayISO, monthStartISO } from '../../lib/format'
import { blockNegativeNumberKeys, onNonNegativeChange } from '../../lib/numbers'
import {
  createLoan,
  deleteLoan,
  editLoan,
  validateLoanInput,
  type LoanInput,
} from '../../lib/loans'
import { isApiEnabled } from '../../config/env'
import LoanListApi from './LoanListApi'

interface LoanForm {
  loanType: LoanType
  loanSource: LoanSource | null
  bankId: string | null
  partyId: string | null
  date: string
  referenceNo: string
  title: string
  amount: number
  note: string
  paymentMode: SettlementMode
  fundingBankId: string | null
}

const emptyForm = (): LoanForm => ({
  loanType: 'taken',
  loanSource: 'bank',
  bankId: null,
  partyId: null,
  date: todayISO(),
  referenceNo: '',
  title: '',
  amount: 0,
  note: '',
  paymentMode: 'bank',
  fundingBankId: null,
})

const emptyFilters = () => ({
  loanType: '' as '' | LoanType,
  loanSource: '' as '' | LoanSource,
  bankId: null as string | null,
  partyId: null as string | null,
  from: monthStartISO(),
  to: todayISO(),
})

function loanTypeLabel(t: LoanType): string {
  return t === 'taken' ? 'Loan Taken' : 'Loan Given'
}

function loanSourceLabel(s: LoanSource | null | undefined): string {
  if (s === 'bank') return 'Bank'
  if (s === 'party') return 'Party'
  return '—'
}

function formFromLoan(loan: Loan): LoanForm {
  const note = [loan.remarks, loan.description].filter(Boolean).join('\n').trim()
  return {
    loanType: loan.loanType,
    loanSource: loan.loanSource ?? null,
    bankId: loan.bankId ?? null,
    partyId: loan.partyId ?? null,
    date: loan.date,
    referenceNo: loan.referenceNo ?? '',
    title: loan.title,
    amount: loan.amount,
    note,
    paymentMode: loan.loanSource === 'bank' ? 'bank' : loan.paymentMode,
    fundingBankId: loan.fundingBankId ?? null,
  }
}

function inputFromForm(form: LoanForm): LoanInput {
  const paymentMode =
    form.loanType === 'taken' && form.loanSource === 'bank' ? 'bank' : form.paymentMode
  return {
    loanType: form.loanType,
    loanSource: form.loanType === 'taken' ? form.loanSource : null,
    bankId: form.loanType === 'taken' && form.loanSource === 'bank' ? form.bankId : null,
    partyId:
      form.loanType === 'given'
        ? form.partyId
        : form.loanSource === 'party'
          ? form.partyId
          : null,
    date: form.date,
    referenceNo: form.referenceNo,
    title: form.title,
    amount: Number(form.amount),
    description: '',
    remarks: form.note,
    paymentMode,
    fundingBankId: paymentMode === 'bank' ? form.fundingBankId : null,
  }
}

function LoanListDemo() {
  const loans = useCollection('loans')
  const banks = useCollection('banks')
  const lookups = useLookups()
  const { toast } = useToast()

  const [modalOpen, setModalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Loan | null>(null)
  const [form, setForm] = useState<LoanForm>(emptyForm())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<Loan | null>(null)
  const [filters, setFilters] = useState(emptyFilters())
  const [searchQuery, setSearchQuery] = useState('')

  const bankMap = useMemo(() => nameMap(banks), [banks])
  const partyMap = useMemo(() => nameMap(lookups.vendors), [lookups.vendors])
  const activeBanks = useMemo(() => banks.filter((b) => b.status === 'active'), [banks])
  const activeParties = useMemo(
    () => lookups.vendors.filter((v) => v.status === 'active'),
    [lookups.vendors],
  )

  const rows = useMemo(
    () =>
      loans
        .filter((l) => !filters.loanType || l.loanType === filters.loanType)
        .filter((l) => !filters.loanSource || l.loanSource === filters.loanSource)
        .filter((l) => !filters.bankId || l.bankId === filters.bankId)
        .filter((l) => !filters.partyId || l.partyId === filters.partyId)
        .filter((l) => !filters.from || l.date >= filters.from)
        .filter((l) => !filters.to || l.date <= filters.to)
        .slice()
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [loans, filters],
  )

  const searchText = (l: Loan) =>
    `${l.title} ${l.referenceNo ?? ''} ${loanTypeLabel(l.loanType)} ${loanSourceLabel(l.loanSource)} ${nameFrom(bankMap, l.bankId)} ${nameFrom(partyMap, l.partyId)} ${l.description ?? ''} ${l.remarks ?? ''}`

  const openCreate = () => {
    setEditTarget(null)
    setForm(emptyForm())
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (loan: Loan) => {
    setEditTarget(loan)
    setForm(formFromLoan(loan))
    setErrors({})
    setModalOpen(true)
  }

  const save = () => {
    const input = inputFromForm(form)
    const check = validateLoanInput(input)
    if (!check.ok) {
      setErrors(check.fieldErrors ?? {})
      return
    }

    try {
      if (editTarget) {
        const result = editLoan(editTarget, input)
        if (!result.ok) {
          setErrors(result.fieldErrors ?? {})
          return
        }
        toast('Loan updated')
      } else {
        createLoan(input)
        toast('Loan created')
      }
      setModalOpen(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save loan', 'error')
    }
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    deleteLoan(deleteTarget)
    toast('Loan deleted', 'info')
    setDeleteTarget(null)
  }

  const activeFilterCount = [
    filters.loanType,
    filters.loanSource,
    filters.bankId,
    filters.partyId,
    filters.from !== monthStartISO() ? filters.from : '',
    filters.to !== todayISO() ? filters.to : '',
  ].filter(Boolean).length

  const columns: Column<Loan>[] = [
    {
      key: 'date',
      header: 'Date',
      render: (l) => <span className="nowrap cell-muted">{formatDate(l.date)}</span>,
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
      render: (l) => <span>{nameFrom(partyMap, l.partyId)}</span>,
    },
    {
      key: 'bank',
      header: 'Bank',
      render: (l) => <span>{nameFrom(bankMap, l.bankId ?? l.fundingBankId)}</span>,
    },
    {
      key: 'title',
      header: 'Title',
      render: (l) => <span className="cell-strong">{l.title}</span>,
    },
    {
      key: 'ref',
      header: 'Reference',
      render: (l) => <span className="cell-muted">{l.referenceNo || '—'}</span>,
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (l) => formatCurrency(l.amount),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (l) => (
        <span className="row-actions">
          <button className="icon-btn" title="Edit" onClick={() => openEdit(l)}>
            <Pencil size={15} />
          </button>
          <button className="icon-btn icon-btn--danger" title="Delete" onClick={() => setDeleteTarget(l)}>
            <Trash2 size={15} />
          </button>
        </span>
      ),
    },
  ]

  const onLoanTypeChange = (loanType: LoanType) => {
    const nextSource = loanType === 'taken' ? (form.loanSource ?? 'bank') : null
    setForm({
      ...form,
      loanType,
      loanSource: nextSource,
      bankId: loanType === 'given' ? null : form.bankId,
      partyId: loanType === 'taken' && nextSource === 'bank' ? null : form.partyId,
      paymentMode: nextSource === 'bank' ? 'bank' : form.paymentMode,
      fundingBankId:
        nextSource === 'bank'
          ? (form.fundingBankId ?? form.bankId)
          : form.paymentMode === 'cash'
            ? null
            : form.fundingBankId,
    })
  }

  const onLoanSourceChange = (loanSource: LoanSource) => {
    setForm({
      ...form,
      loanSource,
      bankId: loanSource === 'bank' ? form.bankId : null,
      partyId: loanSource === 'party' ? form.partyId : null,
      paymentMode: loanSource === 'bank' ? 'bank' : form.paymentMode,
      fundingBankId:
        loanSource === 'bank'
          ? (form.fundingBankId ?? form.bankId)
          : form.paymentMode === 'cash'
            ? null
            : form.fundingBankId,
    })
  }

  return (
    <div>
      <PageHeader
        title="Loan"
        actions={
          <button className="btn btn--primary" onClick={openCreate}>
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
              value={filters.from}
              onChange={(e) => setFilters({ ...filters, from: e.target.value })}
            />
          </Field>
          <Field label="To">
            <input
              className="input"
              type="date"
              value={filters.to}
              onChange={(e) => setFilters({ ...filters, to: e.target.value })}
            />
          </Field>
          <Field label="Loan Type">
            <select
              className="select"
              value={filters.loanType}
              onChange={(e) => setFilters({ ...filters, loanType: e.target.value as '' | LoanType })}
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
              onChange={(e) => setFilters({ ...filters, loanSource: e.target.value as '' | LoanSource })}
            >
              <option value="">All</option>
              <option value="bank">Bank</option>
              <option value="party">Party</option>
            </select>
          </Field>
          <Field label="Bank">
            <SearchSelect
              options={toOptions(banks, { selectedId: filters.bankId })}
              value={filters.bankId}
              onChange={(v) => setFilters({ ...filters, bankId: v })}
              placeholder="All banks"
            />
          </Field>
          <Field label="Party">
            <SearchSelect
              options={toOptions(lookups.vendors, { selectedId: filters.partyId })}
              value={filters.partyId}
              onChange={(v) => setFilters({ ...filters, partyId: v })}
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
        rows={rows}
        rowKey={(l) => l.id}
        searchText={searchText}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search title / reference / party / bank…"
        emptyTitle="No loans"
        emptyDesc="Record a loan taken from a bank or party, or a loan given to a party."
        pageSize={10}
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
            'Amount',
            'Payment Mode',
            'Note',
          ],
          mapRow: (l) => ({
            Date: formatDateDMY(l.date),
            'Loan Type': loanTypeLabel(l.loanType),
            Source: l.loanType === 'taken' ? loanSourceLabel(l.loanSource) : 'Party',
            Party: nameFrom(partyMap, l.partyId),
            Bank: nameFrom(bankMap, l.bankId ?? l.fundingBankId),
            Title: l.title,
            Reference: l.referenceNo ?? '',
            Amount: l.amount,
            'Payment Mode': l.paymentMode,
            Note: l.remarks || l.description || '',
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
            <button className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button className="btn btn--primary" onClick={save}>
              {editTarget ? 'Save changes' : 'Create loan'}
            </button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Loan Type" required full>
            <RadioGroup<LoanType>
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
            <Field label="Bank (Lender)" required error={errors.bankId} full>
              <SearchSelect
                options={toOptions(activeBanks, { selectedId: form.bankId })}
                value={form.bankId}
                onChange={(v) =>
                  setForm({
                    ...form,
                    bankId: v,
                    paymentMode: 'bank',
                    fundingBankId: v,
                  })
                }
                placeholder="Select bank…"
              />
            </Field>
          ) : null}

          {(form.loanType === 'given' || (form.loanType === 'taken' && form.loanSource === 'party')) ? (
            <Field
              label="Party"
              required
              error={errors.partyId}
              hint="Uses Vendor master — add parties under Masters → Vendor if missing"
              full
            >
              <SearchSelect
                options={toOptions(activeParties, { selectedId: form.partyId })}
                value={form.partyId}
                onChange={(v) => setForm({ ...form, partyId: v })}
                placeholder="Select party…"
              />
            </Field>
          ) : null}

          <Field label="Date" required error={errors.date}>
            <input
              className="input"
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
          </Field>
          <Field label="Reference No">
            <input
              className="input"
              value={form.referenceNo}
              onChange={(e) => setForm({ ...form, referenceNo: e.target.value })}
            />
          </Field>
          <Field label="Title" required error={errors.title} full>
            <input
              className="input"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </Field>
          <Field label="Amount" required error={errors.amount}>
            <input
              className="input"
              type="number"
              min={0}
              step="any"
              value={form.amount || ''}
              onKeyDown={blockNegativeNumberKeys}
              onChange={(e) =>
                onNonNegativeChange(e.target.value, (n) => setForm({ ...form, amount: n }))
              }
            />
          </Field>
          <Field
            label="Proceeds / Payment Via"
            required
            hint={
              form.loanType === 'taken' && form.loanSource === 'bank'
                ? 'Locked to Bank when loan source is Bank'
                : 'Cash or bank account for the money movement'
            }
          >
            <RadioGroup<SettlementMode>
              value={form.paymentMode}
              disabled={form.loanType === 'taken' && form.loanSource === 'bank'}
              onChange={(v) =>
                setForm({
                  ...form,
                  paymentMode: v,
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
            required={form.paymentMode === 'bank'}
            error={errors.fundingBankId}
            full
          >
            <SearchSelect
              options={toOptions(activeBanks, { selectedId: form.fundingBankId })}
              value={form.fundingBankId}
              onChange={(v) => setForm({ ...form, fundingBankId: v })}
              disabled={form.paymentMode === 'cash'}
              placeholder={form.paymentMode === 'cash' ? 'Not applicable' : 'Select bank…'}
            />
          </Field>
          <Field label="Note" full>
            <textarea
              className="textarea"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete loan?"
        message={`This removes "${deleteTarget?.title}" and its linked bank/cash entry.`}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}

export default function LoanList() {
  if (isApiEnabled()) return <LoanListApi />
  return <LoanListDemo />
}
