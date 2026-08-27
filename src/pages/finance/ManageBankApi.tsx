import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Pencil, Trash2, FileUp, Wallet, TrendingUp, TrendingDown, History, ArrowLeftRight, RotateCcw } from 'lucide-react'
import type { BankEntry } from '../../types'
import { useCollection, useLookups } from '../../data/hooks'
import { PageHeader, Field, Badge } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import CollapsibleFilterPanel from '../../components/CollapsibleFilterPanel'
import CountUp from '../../components/CountUp'
import BankEntryImportModal from '../../components/BankEntryImportModal'
import FinanceTransferModal from '../../components/FinanceTransferModal'
import ExpenseRefundModal from '../../components/ExpenseRefundModal'
import { canRefundEntry, formatRegisterParticular, isManualEditable, linkedEntryLabel, shouldShowRefundBadge } from '../../lib/financeEntryGuards'
import { useToast } from '../../components/Toast'
import { toOptions, nameMap, nameFrom } from '../../lib/refs'
import { secondarySiteLabel } from '../../lib/secondarySiteLabels'
import { formatCurrency, formatDate, todayISO, monthStartISO, patchDateRange } from '../../lib/format'
import { incomeAmount, expenseAmount } from '../../lib/calc'
import { isDirty } from '../../lib/dirty'
import { downloadFinanceCsv } from '../../lib/serverExport'
import BankEntryForm, { type BankForm } from '../bank/BankEntryForm'
import { useServerRegister, type BankRegisterFilters } from './useServerRegister'
import type { BankEntryRow } from '../../lib/financeMappers'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import * as openingBalancesApi from '../../api/resources/openingBalances'
import * as bankEntriesApi from '../../api/resources/bankEntries'
import * as transfersApi from '../../api/resources/transfers'
import { useAuth } from '../../context/AuthContext'
import { useBankEntryImport } from '../../context/BankEntryImportContext'
import { canImport, canWriteFinance } from '../../lib/permissions'
import { useSyncPageLoading } from '../../context/PageLoadingContext'

const emptyForm = (): BankForm => ({
  date: todayISO(), title: '', entryType: 'credit', amount: 0, paymentMode: 'bank',
  bankId: null, capexOpex: 'other', flowType: 'income', categoryId: null, subCategoryId: null, subCategoryIds: [],
  vendorId: null, siteId: null, paymentByEmployeeId: null, paidByEmployeeId: null,
  reference: '', notes: '', source: 'manual', refundApply: false,
})

const BANK_EDIT_KEYS = [
  'date', 'title', 'entryType', 'amount', 'paymentMode', 'bankId', 'capexOpex', 'flowType',
  'categoryId', 'subCategoryId', 'subCategoryIds', 'vendorId', 'siteId', 'paymentByEmployeeId', 'paidByEmployeeId',
  'reference', 'notes', 'refundApply',
]

const EXPORT_HEADERS = [
  'Date', 'Particular', 'Income', 'Expense', 'Balance', 'Bank', 'Category', 'Site', 'Class', 'Reference', 'Notes',
]

export default function ManageBankApi() {
  const banks = useCollection('banks')
  const lookups = useLookups()
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const canWrite = canWriteFinance(user)
  const canRunImport = canImport(user) && canWrite
  const { canStartImport, hasActiveJob, subscribeTerminal } = useBankEntryImport()
  const register = useServerRegister('bank')
  useSyncPageLoading(register.loading)

  const [modalOpen, setModalOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [editingTransfer, setEditingTransfer] = useState<transfersApi.TransferDetailDto | null>(null)
  const [refundTarget, setRefundTarget] = useState<BankEntryRow | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [editing, setEditing] = useState<BankEntryRow | null>(null)
  const [form, setForm] = useState<BankForm>(emptyForm())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<BankEntryRow | null>(null)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [allBanksBalance, setAllBanksBalance] = useState<number | null>(null)
  const [periodOpening, setPeriodOpening] = useState(0)

  const [filters, setFilters] = useState({
    bankId: null as string | null,
    siteId: null as string | null,
    refSiteId: null as string | null,
    vendorId: null as string | null,
    categoryId: null as string | null,
    entryType: '' as '' | 'credit' | 'debit',
    capexOpex: '' as '' | 'capex' | 'opex' | 'other',
    from: monthStartISO(),
    to: todayISO(),
  })
  const debouncedFilters = useDebouncedValue(filters)

  const apiFilters: BankRegisterFilters = useMemo(() => ({
    bankId: debouncedFilters.bankId,
    siteId: debouncedFilters.siteId,
    refSiteId: debouncedFilters.refSiteId,
    vendorId: debouncedFilters.vendorId,
    categoryId: debouncedFilters.categoryId,
    entryType: debouncedFilters.entryType,
    capexOpex: debouncedFilters.capexOpex,
    from: debouncedFilters.from,
    to: debouncedFilters.to,
  }), [
    debouncedFilters.bankId,
    debouncedFilters.siteId,
    debouncedFilters.refSiteId,
    debouncedFilters.vendorId,
    debouncedFilters.categoryId,
    debouncedFilters.entryType,
    debouncedFilters.capexOpex,
    debouncedFilters.from,
    debouncedFilters.to,
  ])

  useEffect(() => {
    register.setPage(1)
    setSelectedKeys([])
  }, [
    debouncedFilters.bankId,
    debouncedFilters.siteId,
    debouncedFilters.refSiteId,
    debouncedFilters.vendorId,
    debouncedFilters.categoryId,
    debouncedFilters.entryType,
    debouncedFilters.capexOpex,
    debouncedFilters.from,
    debouncedFilters.to,
    register.setPage,
  ])

  useEffect(() => {
    void register.refresh(apiFilters)
  }, [apiFilters, register.page, register.debouncedSearch, register.sortBy, register.sortOrder, register.refresh])

  useEffect(() => {
    return subscribeTerminal((job) => {
      if (job.successCount > 0 || job.status === 'completed' || job.status === 'partial') {
        void register.refresh(apiFilters)
      }
    })
  }, [subscribeTerminal, register.refresh, apiFilters])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const ob = await openingBalancesApi.getOpeningBalances()
        if (cancelled) return
        if (debouncedFilters.bankId) {
          const row = ob.banks.find((b) => b.bankId === debouncedFilters.bankId)
          setPeriodOpening(row?.openingBalance ?? 0)
        } else {
          setPeriodOpening(ob.banks.reduce((s, b) => s + b.openingBalance, 0))
        }
        setAllBanksBalance(ob.banks.reduce((s, b) => s + b.currentBalance, 0))
      } catch {
        /* KPI fallback uses list summary */
      }
    })()
    return () => { cancelled = true }
  }, [debouncedFilters.bankId, register.items])

  const handleAuthError = async (e: unknown) => {
    const { fieldErrors, message, status } = register.parseApiError(e)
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

  const maps = useMemo(() => ({
    bank: nameMap(banks), site: nameMap(lookups.sites),
    refSite: nameMap(lookups.secondarySites),
    cat: nameMap(lookups.categories), sub: nameMap(lookups.subCategories),
  }), [banks, lookups])

  const secondarySiteFilterOptions = useMemo(() => {
    const list = filters.siteId
      ? lookups.secondarySites.filter((s) => s.siteId === filters.siteId && s.status === 'active')
      : lookups.secondarySites.filter((s) => s.status === 'active')
    return list.map((s) => ({
      value: s.id,
      label: secondarySiteLabel(s, lookups.sites),
    }))
  }, [filters.siteId, lookups.secondarySites, lookups.sites])

  const catName = (e: BankEntry) => (e.flowType === 'expense' ? nameFrom(maps.cat, e.categoryId) : '')

  const rows = register.items as BankEntryRow[]

  const totalBalance = useMemo(() => {
    if (debouncedFilters.bankId && register.summary?.currentBalance != null) {
      return register.summary.currentBalance
    }
    if (allBanksBalance != null) return allBanksBalance
    return register.summary?.currentBalance ?? 0
  }, [debouncedFilters.bankId, register.summary, allBanksBalance])

  const totals = useMemo(() => ({
    totalIncome: register.periodTotals.totalIncome,
    totalExpense: register.periodTotals.totalExpense,
    totalBalance,
    incomeCount: register.periodTotals.incomeCount,
    expenseCount: register.periodTotals.expenseCount,
  }), [register.periodTotals, totalBalance])

  const activeFilterCount = [
    filters.bankId, filters.siteId, filters.refSiteId, filters.vendorId, filters.categoryId, filters.entryType, filters.capexOpex,
    filters.from !== monthStartISO() ? filters.from : null,
    filters.to !== todayISO() ? filters.to : null,
  ].filter(Boolean).length

  const openCreate = () => { setForm(emptyForm()); setEditing(null); setErrors({}); setModalOpen(true) }
  const openEdit = async (e: BankEntryRow) => {
    if (e.transferId) {
      try {
        const transfer = await transfersApi.getTransfer(e.transferId)
        setEditingTransfer(transfer)
        setTransferOpen(true)
      } catch (err) {
        await handleAuthError(err)
      }
      return
    }
    if (!isManualEditable(e.source)) {
      toast('This entry is linked to a bill, loan, transfer, or refund and cannot be edited here', 'error')
      return
    }
    setForm({ ...e }); setEditing(e); setErrors({}); setModalOpen(true)
  }

  const validate = (f: BankForm): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.date) e.date = 'Required'
    if (!f.entryType) e.entryType = 'Required'
    if (!f.amount || Number(f.amount) <= 0) e.amount = 'Amount must be greater than 0'
    if (!f.bankId) e.bankId = 'Bank required'
    if (!f.capexOpex) e.capexOpex = 'Required'
    if (!f.title?.trim()) e.title = 'Required'
    return e
  }

  const save = async () => {
    if (editing && !isDirty(form, editing, BANK_EDIT_KEYS)) return
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return
    try {
      if (editing) {
        await register.updateEntry(editing.id, form)
        toast('Bank entry updated')
      } else {
        await register.createEntry(form)
        toast('Bank entry added')
      }
      setModalOpen(false)
      await register.refresh(apiFilters)
    } catch (err) {
      await handleAuthError(err)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    if (!isManualEditable(deleteTarget.source) && !deleteTarget.transferId) {
      toast('This entry is linked to a bill, loan, transfer, or refund and cannot be deleted here', 'error')
      setDeleteTarget(null)
      return
    }
    try {
      if (deleteTarget.transferId) {
        await transfersApi.deleteTransfer(deleteTarget.transferId)
        toast('Transfer deleted and linked balances reversed', 'info')
      } else {
        await register.removeEntry(deleteTarget.id)
        toast('Bank entry deleted', 'info')
      }
      setSelectedKeys((prev) => prev.filter((k) => k !== deleteTarget.id))
      setDeleteTarget(null)
      await register.refresh(apiFilters)
    } catch (err) {
      await handleAuthError(err)
    }
  }

  const confirmBulkDelete = async () => {
    if (selectedKeys.length === 0) return
    setBulkDeleting(true)
    try {
      const result = await bankEntriesApi.deleteBankEntriesBulk({ ids: selectedKeys })
      if (result.deleted > 0) {
        toast(`${result.deleted} entr${result.deleted === 1 ? 'y' : 'ies'} deleted`, 'info')
      }
      if (result.failed.length > 0) {
        toast(`${result.failed.length} entr${result.failed.length === 1 ? 'y' : 'ies'} could not be deleted`, 'error')
      }
      setSelectedKeys([])
      setBulkConfirmOpen(false)
      await register.refresh(apiFilters)
    } catch (err) {
      await handleAuthError(err)
    } finally {
      setBulkDeleting(false)
    }
  }

  const fmtCell = (n: number | null) => (n == null ? '—' : formatCurrency(n))

  const columns: Column<BankEntryRow>[] = [
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      sortValue: (e) => e.date,
      render: (e) => <span className="nowrap cell-muted">{formatDate(e.date)}</span>,
    },
    {
      key: 'title',
      header: 'Particular',
      sortable: true,
      sortValue: (e) => (e.title ?? '').toLowerCase(),
      render: (e) => {
      const sub =
        e.subCategoryNames?.length
          ? e.subCategoryNames.join(', ')
          : e.subCategoryIds?.length
            ? e.subCategoryIds.map((id) => nameFrom(maps.sub, id)).filter((n) => n && n !== '—').join(', ')
            : e.subCategoryId
              ? nameFrom(maps.sub, e.subCategoryId)
              : ''
      const subLabel = sub && sub !== '—' ? sub : ''
      const link = linkedEntryLabel(e)
      const showRefundBadge = shouldShowRefundBadge(e)
      return (
        <div>
          <div className="cell-strong">
            <span style={e.source === 'import' && !e.vendorId ? { color: 'var(--red)' } : undefined}>
              {formatRegisterParticular(e.title)}
            </span>
            {link && (
              <span className="faint" style={{ marginLeft: 6, fontSize: 11 }}>[{link}]</span>
            )}
            {showRefundBadge && (
              <span style={{ marginLeft: 6 }}><Badge kind="closed">Refund</Badge></span>
            )}
          </div>
          {subLabel && <div className="faint" style={{ fontSize: 11 }}>{subLabel}</div>}
        </div>
      )
    } },
    { key: 'income', header: 'Income', align: 'right', render: (e) => {
      const v = incomeAmount(e.entryType, e.amount)
      return v == null ? <span className="faint">—</span> : <span className="amount-pos">{formatCurrency(v)}</span>
    } },
    { key: 'expense', header: 'Expense', align: 'right', render: (e) => {
      const v = expenseAmount(e.entryType, e.amount)
      return v == null ? <span className="faint">—</span> : <span className="amount-neg">{formatCurrency(v)}</span>
    } },
    { key: 'balance', header: 'Balance', align: 'right', render: (e) => (
      <span className="mono cell-strong">{formatCurrency(e.balanceAfter ?? 0)}</span>
    ) },
    { key: 'bank', header: 'Bank', render: (e) => <span className="cell-muted">{nameFrom(maps.bank, e.bankId)}</span> },
    { key: 'cat', header: 'Category', render: (e) => <span className="cell-muted">{catName(e)}</span> },
    {
      key: 'site',
      header: 'Site',
      sortable: true,
      clientSortOnly: true,
      sortValue: (e) => {
        const fromMap = e.siteId ? maps.site[e.siteId] : undefined
        return fromMap || e.siteName || ''
      },
      render: (e) => {
        const fromMap = e.siteId ? maps.site[e.siteId] : undefined
        const label = fromMap || e.siteName
        return <span className="cell-muted">{label || '—'}</span>
      },
    },
    { key: 'capex', header: 'Class', render: (e) => <Badge kind={e.capexOpex}>{e.capexOpex}</Badge> },
    { key: 'actions', header: '', align: 'right', render: (e) => (
      <span className="row-actions">
        {canWrite && canRefundEntry(e) && (
          <button
            type="button"
            className="icon-btn"
            title="Record refund"
            onClick={() => setRefundTarget(e)}
          >
            <RotateCcw size={15} />
          </button>
        )}
        {canWrite && (isManualEditable(e.source) || Boolean(e.transferId)) && (
          <>
            <button
              type="button"
              className="icon-btn"
              title="Edit"
              onClick={() => void openEdit(e)}
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--danger"
              title="Delete"
              onClick={() => setDeleteTarget(e)}
            >
              <Trash2 size={15} />
            </button>
          </>
        )}
      </span>
    ) },
  ]

  const onImportClick = () => {
    if (!canStartImport) {
      toast(hasActiveJob ? 'An import is already in progress' : 'You cannot start an import right now', 'info')
      return
    }
    setImportOpen(true)
  }

  return (
    <div>
      <PageHeader
        title="Bank Register"
        actions={
          <>
            {canImport(user) && (
              <Link to="/bank/imports" className="btn">
                <History size={16} /> Import history
              </Link>
            )}
            {canRunImport && (
              <button
                className="btn"
                onClick={onImportClick}
                disabled={!canStartImport}
                title={hasActiveJob ? 'Import already running' : undefined}
              >
                <FileUp size={16} /> Excel Import
              </button>
            )}
            {canWrite && (
              <button className="btn" onClick={() => { setEditingTransfer(null); setTransferOpen(true) }}>
                <ArrowLeftRight size={16} /> Transfer
              </button>
            )}
            {canWrite && (
              <button className="btn btn--primary" onClick={openCreate}><Plus size={16} /> Add Entry</button>
            )}
          </>
        }
      />

      <CollapsibleFilterPanel activeFilterCount={activeFilterCount}>
        <div className="filters">
          <Field label="From date"><input className="input" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, ...patchDateRange(filters, { from: e.target.value }) })} /></Field>
          <Field label="To date"><input className="input" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, ...patchDateRange(filters, { to: e.target.value }) })} /></Field>
          <Field label="Bank"><SearchSelect options={toOptions(banks, { selectedId: filters.bankId })} value={filters.bankId} onChange={(v) => setFilters({ ...filters, bankId: v })} placeholder="All banks" /></Field>
          <Field label="Site">
            <SearchSelect
              options={toOptions(lookups.sites, { selectedId: filters.siteId })}
              value={filters.siteId}
              onChange={(v) => setFilters({ ...filters, siteId: v, refSiteId: null })}
              placeholder="All sites"
            />
          </Field>
          <Field label="Secondary Site">
            <SearchSelect
              options={secondarySiteFilterOptions}
              value={filters.refSiteId}
              onChange={(v) => setFilters({ ...filters, refSiteId: v })}
              placeholder="All secondary sites"
            />
          </Field>
          <Field label="Party/Vendor"><SearchSelect options={toOptions(lookups.vendors, { selectedId: filters.vendorId })} value={filters.vendorId} onChange={(v) => setFilters({ ...filters, vendorId: v })} placeholder="All vendors" /></Field>
          <Field label="Category">
            <SearchSelect
              options={toOptions(lookups.categories, { selectedId: filters.categoryId })}
              value={filters.categoryId}
              onChange={(v) => setFilters({ ...filters, categoryId: v })}
              placeholder="All categories"
            />
          </Field>
          <Field label="Type">
            <select className="select" value={filters.entryType} onChange={(e) => setFilters({ ...filters, entryType: e.target.value as '' | 'credit' | 'debit' })}>
              <option value="">All</option><option value="credit">Income</option><option value="debit">Expense</option>
            </select>
          </Field>
          <Field label="Class">
            <select className="select" value={filters.capexOpex} onChange={(e) => setFilters({ ...filters, capexOpex: e.target.value as '' | 'capex' | 'opex' | 'other' })}>
              <option value="">All</option><option value="capex">CapEx</option><option value="opex">OpEx</option><option value="other">Other</option>
            </select>
          </Field>
          <div style={{ display: 'flex', alignItems: 'end' }}>
            {activeFilterCount > 0 && (
              <button className="btn btn--block" onClick={() => setFilters({ bankId: null, siteId: null, refSiteId: null, vendorId: null, categoryId: null, entryType: '', capexOpex: '', from: monthStartISO(), to: todayISO() })}>Clear filters</button>
            )}
          </div>
        </div>
      </CollapsibleFilterPanel>

      <div className="kpi-grid">
        <div className="kpi">
          <div className="kpi__top">
            <div><div className="kpi__label">Total Income</div><div className="kpi__value" style={{ fontSize: 22 }}><CountUp value={totals.totalIncome} format={formatCurrency} /></div></div>
            <div className="kpi__icon" style={{ background: 'var(--green)' }}><TrendingUp size={20} /></div>
          </div>
          <div className="kpi__foot">{totals.incomeCount} credit entries</div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div><div className="kpi__label">Total Expense</div><div className="kpi__value" style={{ fontSize: 22 }}><CountUp value={totals.totalExpense} format={formatCurrency} /></div></div>
            <div className="kpi__icon" style={{ background: 'var(--red)' }}><TrendingDown size={20} /></div>
          </div>
          <div className="kpi__foot">{totals.expenseCount} debit entries</div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div><div className="kpi__label">Total Balance</div><div className="kpi__value"><CountUp value={totals.totalBalance} format={formatCurrency} /></div></div>
            <div className="kpi__icon" style={{ background: 'var(--orange)' }}><Wallet size={20} /></div>
          </div>
          <div className="kpi__foot">Opening {formatCurrency(periodOpening)}</div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(e) => e.id}
        searchPlaceholder="Search particular / reference…"
        searchQuery={register.search}
        onSearchChange={(q) => { register.setSearch(q); setSelectedKeys([]) }}
        emptyTitle="No bank entries"
        emptyDesc="Add an entry or adjust filters."
        pageSize={register.limit}
        onPageSizeChange={(size) => { register.setLimit(size); register.setPage(1) }}
        serverSide
        total={register.total}
        page={register.page}
        onPageChange={register.setPage}
        loading={false}
        sortBy={register.sortBy}
        sortOrder={register.sortOrder}
        onSortChange={register.setSort}
        selectable={canWrite}
        selectedKeys={selectedKeys}
        onSelectedKeysChange={setSelectedKeys}
        isRowSelectable={(e) => isManualEditable(e.source) && !e.transferId}
        toolbarRight={canWrite ? (
          <button
            type="button"
            className="btn btn--danger"
            disabled={selectedKeys.length === 0}
            onClick={() => setBulkConfirmOpen(true)}
          >
            <Trash2 size={16} /> Delete{selectedKeys.length > 0 ? ` (${selectedKeys.length})` : ''}
          </button>
        ) : undefined}
        exportConfig={{
          filename: 'bank-entries',
          headers: EXPORT_HEADERS,
          mapRow: () => ({}),
        }}
        onExport={async () => {
          const dto = await bankEntriesApi.exportBankEntriesCsv({
            search: register.debouncedSearch || undefined,
            fromDate: debouncedFilters.from || undefined,
            toDate: debouncedFilters.to || undefined,
            bankId: debouncedFilters.bankId ?? undefined,
            siteId: debouncedFilters.siteId ?? undefined,
            refSiteId: debouncedFilters.refSiteId ?? undefined,
            vendorId: debouncedFilters.vendorId ?? undefined,
            categoryId: debouncedFilters.categoryId ?? undefined,
            entryType: debouncedFilters.entryType || undefined,
            capexOpex: debouncedFilters.capexOpex || undefined,
            sortBy: register.sortBy === 'title' ? 'title' : register.sortBy === 'createdAt' ? 'createdAt' : 'date',
            sortOrder: register.sortOrder,
          })
          downloadFinanceCsv(dto)
        }}
      />

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Bank Entry' : 'Add Bank Entry'}
        subtitle="Bank Register"
        size="lg"
        onClose={() => setModalOpen(false)}
        footer={<>
          <button className="btn" onClick={() => setModalOpen(false)} disabled={register.saving}>Cancel</button>
          <button
            className="btn btn--primary"
            onClick={() => void save()}
            disabled={register.saving || (!!editing && !isDirty(form, editing, BANK_EDIT_KEYS))}
          >
            {register.saving ? 'Saving…' : editing ? 'Save changes' : 'Add entry'}
          </button>
        </>}
      >
        <BankEntryForm value={form} errors={errors} lookups={lookups} onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} />
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title={deleteTarget?.transferId ? 'Delete transfer?' : 'Delete bank entry?'}
        message={deleteTarget?.transferId
          ? `This will remove both linked transfer entries and reverse ${formatCurrency(deleteTarget.amount)} in every affected balance.`
          : `This will remove "${deleteTarget?.title || 'entry'}" of ${formatCurrency(deleteTarget?.amount ?? 0)}.`}
        confirmLabel="Delete" danger
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={bulkConfirmOpen}
        title={`Delete ${selectedKeys.length} bank entr${selectedKeys.length === 1 ? 'y' : 'ies'}?`}
        message="This will permanently remove the selected manual/import entries and recalculate bank balances."
        confirmLabel="Delete" danger
        busy={bulkDeleting}
        onConfirm={() => void confirmBulkDelete()}
        onCancel={() => { if (!bulkDeleting) setBulkConfirmOpen(false) }}
      />

      {canRunImport && (
        <BankEntryImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      )}

      <FinanceTransferModal
        open={transferOpen}
        onClose={() => { setTransferOpen(false); setEditingTransfer(null) }}
        onSuccess={() => void register.refresh(apiFilters)}
        banks={banks}
        lookups={lookups}
        defaultBankId={debouncedFilters.bankId}
        editingTransfer={editingTransfer}
      />

      <ExpenseRefundModal
        open={!!refundTarget}
        expense={refundTarget}
        onClose={() => setRefundTarget(null)}
        onSuccess={() => void register.refresh(apiFilters)}
      />
    </div>
  )
}
