import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Eye, Trash2 } from 'lucide-react'
import type { Investment, InvestmentStatus, SettlementMode } from '../../types'
import { useCollection, useLookups } from '../../data/hooks'
import { PageHeader, Field, Badge, RadioGroup } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import CollapsibleFilterPanel from '../../components/CollapsibleFilterPanel'
import { useToast } from '../../components/Toast'
import { toOptions, nameMap, nameFrom } from '../../lib/refs'
import { formatCurrency, formatDate, formatDateDMY, todayISO } from '../../lib/format'
import { blockNegativeNumberKeys, onNonNegativeChange } from '../../lib/numbers'
import {
  createInvestment,
  deleteInvestmentCascade,
  type InvestmentInput,
} from '../../lib/investments'
import { isApiEnabled } from '../../config/env'
import InvestmentListApi from './InvestmentListApi'

interface InvestmentForm {
  investorId: string | null
  investmentAmount: number
  tentativeDealPercent: number
  fundingMode: SettlementMode
  bankId: string | null
  notes: string
  date: string
}

const emptyForm = (): InvestmentForm => ({
  investorId: null,
  investmentAmount: 0,
  tentativeDealPercent: 0,
  fundingMode: 'cash',
  bankId: null,
  notes: '',
  date: todayISO(),
})

const emptyFilters = () => ({
  investorId: null as string | null,
  status: '' as '' | InvestmentStatus,
})

function statusLabel(s: InvestmentStatus): string {
  if (s === 'profit_running') return 'Profit Running'
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function InvestmentListDemo() {
  const investments = useCollection('investments')
  const banks = useCollection('banks')
  const lookups = useLookups()
  const navigate = useNavigate()
  const { toast } = useToast()

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<InvestmentForm>(emptyForm())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<Investment | null>(null)
  const [filters, setFilters] = useState(emptyFilters())
  const [searchQuery, setSearchQuery] = useState('')

  const investorMap = useMemo(() => nameMap(lookups.investors), [lookups.investors])
  const activeInvestors = useMemo(
    () => lookups.investors.filter((i) => i.status === 'active'),
    [lookups.investors],
  )

  const rows = useMemo(
    () =>
      investments
        .filter((i) => !filters.investorId || i.investorId === filters.investorId)
        .filter((i) => !filters.status || i.status === filters.status)
        .slice()
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [investments, filters],
  )

  const searchText = (i: Investment) =>
    `${nameFrom(investorMap, i.investorId)} ${i.notes ?? ''} ${i.status}`

  const openCreate = () => {
    setForm(emptyForm())
    setErrors({})
    setModalOpen(true)
  }

  const validate = (f: InvestmentForm): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.investorId) e.investorId = 'Required'
    if (!f.date) e.date = 'Required'
    if (!f.investmentAmount || f.investmentAmount <= 0) e.investmentAmount = 'Amount must be > 0'
    if (f.tentativeDealPercent < 0) e.tentativeDealPercent = 'Cannot be negative'
    if (f.fundingMode === 'bank' && !f.bankId) e.bankId = 'Required'
    return e
  }

  const save = () => {
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return

    const input: InvestmentInput = {
      investorId: form.investorId!,
      investmentAmount: Number(form.investmentAmount),
      tentativeDealPercent: Number(form.tentativeDealPercent) || 0,
      fundingMode: form.fundingMode,
      bankId: form.fundingMode === 'bank' ? form.bankId : null,
      notes: form.notes,
      date: form.date,
    }

    const inv = createInvestment(input)
    toast('Investment created')
    setModalOpen(false)
    navigate(`/investors/investments/${inv.id}`)
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    deleteInvestmentCascade(deleteTarget.id)
    toast('Investment and its transactions deleted', 'info')
    setDeleteTarget(null)
  }

  const activeFilterCount = [filters.investorId, filters.status].filter(Boolean).length

  const columns: Column<Investment>[] = [
    {
      key: 'date',
      header: 'Created Date',
      render: (i) => <span className="nowrap cell-muted">{formatDate(i.date)}</span>,
    },
    {
      key: 'investor',
      header: 'Investor Name',
      render: (i) => (
        <span className="cell-strong">{nameFrom(investorMap, i.investorId)}</span>
      ),
    },
    {
      key: 'amount',
      header: 'Investment Amount',
      align: 'right',
      render: (i) => formatCurrency(i.investmentAmount),
    },
    {
      key: 'tentative',
      header: 'Tentative Deal (%)',
      align: 'right',
      render: (i) => `${i.tentativeDealPercent}%`,
    },
    {
      key: 'given',
      header: 'Given Amount',
      align: 'right',
      render: (i) => formatCurrency(i.givenAmount),
    },
    {
      key: 'pending',
      header: 'Pending Amount',
      align: 'right',
      render: (i) => (
        <span className={i.pendingAmount > 0 ? 'amount-neg' : 'amount-pos'}>
          {formatCurrency(i.pendingAmount)}
        </span>
      ),
    },
    {
      key: 'profit',
      header: 'Profit Amount',
      align: 'right',
      render: (i) => (
        <span className={i.profitAmount > 0 ? 'amount-pos' : ''}>
          {formatCurrency(i.profitAmount)}
        </span>
      ),
    },
    {
      key: 'profitPct',
      header: 'Profit %',
      align: 'right',
      render: (i) => `${i.profitPercent}%`,
    },
    {
      key: 'status',
      header: 'Status',
      render: (i) => <Badge kind={i.status}>{statusLabel(i.status)}</Badge>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (i) => (
        <span className="row-actions">
          <button
            className="icon-btn"
            title="View"
            onClick={() => navigate(`/investors/investments/${i.id}`)}
          >
            <Eye size={15} />
          </button>
          <button
            className="icon-btn icon-btn--danger"
            title="Delete"
            onClick={() => setDeleteTarget(i)}
          >
            <Trash2 size={15} />
          </button>
        </span>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Investment"
        actions={
          <button className="btn btn--primary" onClick={openCreate}>
            <Plus size={16} /> New Investment
          </button>
        }
      />

      <CollapsibleFilterPanel activeFilterCount={activeFilterCount}>
        <div className="filters">
          <Field label="Investor">
            <SearchSelect
              options={toOptions(lookups.investors, { selectedId: filters.investorId })}
              value={filters.investorId}
              onChange={(v) => setFilters({ ...filters, investorId: v })}
              placeholder="All investors"
            />
          </Field>
          <Field label="Status">
            <select
              className="select"
              value={filters.status}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  status: e.target.value as '' | InvestmentStatus,
                })
              }
            >
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="profit_running">Profit Running</option>
            </select>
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
        rowKey={(i) => i.id}
        searchText={searchText}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search investor / notes / status…"
        emptyTitle="No investments"
        emptyDesc="Create an investment linked to an investor profile."
        pageSize={10}
        exportConfig={{
          filename: 'investments.xlsx',
          headers: [
            'Date',
            'Investor',
            'Investment Amount',
            'Tentative Deal %',
            'Given Amount',
            'Pending Amount',
            'Profit Amount',
            'Profit %',
            'Status',
          ],
          mapRow: (i) => ({
            Date: formatDateDMY(i.date),
            Investor: nameFrom(investorMap, i.investorId),
            'Investment Amount': i.investmentAmount,
            'Tentative Deal %': i.tentativeDealPercent,
            'Given Amount': i.givenAmount,
            'Pending Amount': i.pendingAmount,
            'Profit Amount': i.profitAmount,
            'Profit %': i.profitPercent,
            Status: statusLabel(i.status),
          }),
        }}
      />

      <Modal
        open={modalOpen}
        title="New Investment"
        subtitle="Investment"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button className="btn btn--primary" onClick={save}>
              Create investment
            </button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Investor" required error={errors.investorId} full>
            <SearchSelect
              options={toOptions(activeInvestors, { selectedId: form.investorId })}
              value={form.investorId}
              onChange={(v) => setForm({ ...form, investorId: v })}
              placeholder="Select investor…"
            />
          </Field>
          <Field label="Investment Amount" required error={errors.investmentAmount}>
            <input
              className="input"
              type="number"
              min={0}
              step="any"
              value={form.investmentAmount || ''}
              onKeyDown={blockNegativeNumberKeys}
              onChange={(e) =>
                onNonNegativeChange(e.target.value, (n) =>
                  setForm({ ...form, investmentAmount: n }),
                )
              }
            />
          </Field>
          <Field label="Created Date" required error={errors.date}>
            <input
              className="input"
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
          </Field>
          <Field label="Tentative Deal (%)" error={errors.tentativeDealPercent}>
            <input
              className="input"
              type="number"
              min={0}
              step="any"
              value={form.tentativeDealPercent || ''}
              onKeyDown={blockNegativeNumberKeys}
              onChange={(e) =>
                onNonNegativeChange(e.target.value, (n) =>
                  setForm({ ...form, tentativeDealPercent: n }),
                )
              }
            />
          </Field>
          <Field label="Funding Source" required hint="Cash or bank account for this investment">
            <RadioGroup<SettlementMode>
              value={form.fundingMode}
              onChange={(v) => setForm({ ...form, fundingMode: v, bankId: v === 'cash' ? null : form.bankId })}
              options={[{ value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }]}
            />
          </Field>
          <Field label="Bank" required={form.fundingMode === 'bank'} error={errors.bankId} full>
            <SearchSelect
              options={toOptions(banks.filter((b) => b.status === 'active'), { selectedId: form.bankId })}
              value={form.bankId}
              onChange={(v) => setForm({ ...form, bankId: v })}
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
        title="Delete investment?"
        message={`This removes the investment for "${nameFrom(investorMap, deleteTarget?.investorId)}" and all payment transactions.`}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}

export default function InvestmentList() {
  if (isApiEnabled()) return <InvestmentListApi />
  return <InvestmentListDemo />
}
