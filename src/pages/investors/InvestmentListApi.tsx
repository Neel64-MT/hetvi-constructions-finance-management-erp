import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Eye, Trash2 } from 'lucide-react'
import type { InvestmentStatus, SettlementMode } from '../../types'
import { useCollection } from '../../data/hooks'
import { PageHeader, Field, Badge, RadioGroup } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import CollapsibleFilterPanel from '../../components/CollapsibleFilterPanel'
import { useToast } from '../../components/Toast'
import { toOptions } from '../../lib/refs'
import { formatCurrency, formatDate, formatDateDMY, todayISO } from '../../lib/format'
import { blockNegativeNumberKeys, onNonNegativeChange } from '../../lib/numbers'
import { useAuth } from '../../context/AuthContext'
import { useSyncPageLoading } from '../../context/PageLoadingContext'
import type { InvestmentRow, InvestorRow } from '../../lib/investmentMappers'
import { canWriteInvestments } from '../../lib/permissions'
import { useServerInvestments, type InvestmentListFilters } from './useServerInvestments'
import { useServerInvestors } from './useServerInvestors'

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

const emptyFilters = (): InvestmentListFilters => ({
  investorId: null,
  status: '',
})

function statusLabel(s: InvestmentStatus): string {
  if (s === 'profit_running') return 'Profit Running'
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export default function InvestmentListApi() {
  const banks = useCollection('banks')
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const investments = useServerInvestments()
  const investorsApi = useServerInvestors()
  useSyncPageLoading(investments.loading || investments.saving)
  const canWrite = canWriteInvestments(user)

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<InvestmentForm>(emptyForm())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<InvestmentRow | null>(null)
  const [filters, setFilters] = useState(emptyFilters)
  const [investorOptions, setInvestorOptions] = useState<InvestorRow[]>([])
  const [activeInvestors, setActiveInvestors] = useState<InvestorRow[]>([])

  const handleAuthError = async (e: unknown) => {
    const { fieldErrors, message, status } = investments.parseApiError(e)
    if (status === 401) {
      await logout()
      return
    }
    if (status === 403) {
      toast('You do not have permission for this action', 'error')
      return
    }
    setErrors(fieldErrors)
    toast(message, 'error')
  }

  useEffect(() => {
    void investorsApi.loadAllInvestors()
      .then(setInvestorOptions)
      .catch((e) => void handleAuthError(e))
    void investorsApi.loadActiveInvestors()
      .then(setActiveInvestors)
      .catch((e) => void handleAuthError(e))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load dropdowns once
  }, [])

  useEffect(() => {
    investments.setPage(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset page when filters change
  }, [filters.investorId, filters.status])

  useEffect(() => {
    void investments.refresh(filters).catch((e) => {
      void handleAuthError(e)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when list query inputs change
  }, [filters, investments.page, investments.debouncedSearch, investments.refresh])

  const openCreate = async () => {
    if (!canWrite) {
      toast('You do not have permission for this action', 'error')
      return
    }
    setForm(emptyForm())
    setErrors({})
    setModalOpen(true)
    try {
      const active = await investorsApi.loadActiveInvestors()
      setActiveInvestors(active)
    } catch (e) {
      await handleAuthError(e)
    }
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

  const save = async () => {
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return

    try {
      const inv = await investments.createInvestment({
        investorId: form.investorId,
        investmentAmount: form.investmentAmount,
        tentativeDealPercent: form.tentativeDealPercent,
        fundingMode: form.fundingMode,
        bankId: form.bankId,
        notes: form.notes,
        date: form.date,
      })
      toast('Investment created')
      setModalOpen(false)
      navigate(`/investors/investments/${inv.id}`)
    } catch (err) {
      await handleAuthError(err)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await investments.removeInvestment(deleteTarget.id)
      toast('Investment and its transactions deleted', 'info')
      setDeleteTarget(null)
      await investments.refresh(filters)
    } catch (err) {
      await handleAuthError(err)
    }
  }

  const activeFilterCount = [filters.investorId, filters.status].filter(Boolean).length

  const columns: Column<InvestmentRow>[] = useMemo(() => [
    {
      key: 'date',
      header: 'Created Date',
      render: (i) => <span className="nowrap cell-muted">{formatDate(i.date)}</span>,
    },
    {
      key: 'investor',
      header: 'Investor Name',
      render: (i) => (
        <span className="cell-strong">{i.investorName || '—'}</span>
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
            onClick={() => {
              if (!canWrite) {
                toast('You do not have permission for this action', 'error')
                return
              }
              setDeleteTarget(i)
            }}
          >
            <Trash2 size={15} />
          </button>
        </span>
      ),
    },
  ], [canWrite, navigate, toast])

  return (
    <div>
      <PageHeader
        title="Investment"
        actions={
          <button className="btn btn--primary" onClick={() => void openCreate()}>
            <Plus size={16} /> New Investment
          </button>
        }
      />

      <CollapsibleFilterPanel activeFilterCount={activeFilterCount}>
        <div className="filters">
          <Field label="Investor">
            <SearchSelect
              options={toOptions(investorOptions, { selectedId: filters.investorId })}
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
        rows={investments.items}
        rowKey={(i) => i.id}
        searchQuery={investments.search}
        onSearchChange={investments.setSearch}
        searchPlaceholder="Search investor / notes / status…"
        emptyTitle="No investments"
        emptyDesc="Create an investment linked to an investor profile."
        pageSize={investments.limit}
        serverSide
        total={investments.total}
        page={investments.page}
        onPageChange={investments.setPage}
        onPageSizeChange={(size) => { investments.setLimit(size); investments.setPage(1) }}
        loading={investments.loading}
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
            Investor: i.investorName || '',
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
            <button className="btn" onClick={() => setModalOpen(false)} disabled={investments.saving}>
              Cancel
            </button>
            <button
              className="btn btn--primary"
              onClick={() => void save()}
              disabled={investments.saving}
            >
              {investments.saving ? 'Creating…' : 'Create investment'}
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
        message={`This removes the investment for "${deleteTarget?.investorName || 'investor'}" and all payment transactions.`}
        confirmLabel="Delete"
        danger
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
