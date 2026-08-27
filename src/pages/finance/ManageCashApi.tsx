import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Pencil, Trash2, FileUp, Wallet, TrendingUp, TrendingDown, History, ArrowLeftRight, RotateCcw } from 'lucide-react'
import type { CashEntry } from '../../types'
import { useCollection, useLookups } from '../../data/hooks'
import { PageHeader, Field, Badge } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import CollapsibleFilterPanel from '../../components/CollapsibleFilterPanel'
import CountUp from '../../components/CountUp'
import { useToast } from '../../components/Toast'
import { toOptions, nameMap, nameFrom } from '../../lib/refs'
import { formatCurrency, formatDate, todayISO, monthStartISO, patchDateRange } from '../../lib/format'
import { incomeAmount, expenseAmount } from '../../lib/calc'
import { isDirty } from '../../lib/dirty'
import { downloadFinanceCsv } from '../../lib/serverExport'
import CashEntryForm, { type CashForm } from '../cash/CashEntryForm'
import CashEntryImportModal from '../../components/CashEntryImportModal'
import FinanceTransferModal from '../../components/FinanceTransferModal'
import ExpenseRefundModal from '../../components/ExpenseRefundModal'
import { canRefundEntry, formatRegisterParticular, isManualEditable, linkedEntryLabel, shouldShowRefundBadge } from '../../lib/financeEntryGuards'
import { useServerRegister, type CashRegisterFilters } from './useServerRegister'
import type { CashEntryRow } from '../../lib/financeMappers'
import * as openingBalancesApi from '../../api/resources/openingBalances'
import * as cashEntriesApi from '../../api/resources/cashEntries'
import * as transfersApi from '../../api/resources/transfers'
import { useAuth } from '../../context/AuthContext'
import { useCashEntryImport } from '../../context/CashEntryImportContext'
import { canImport, canWriteFinance } from '../../lib/permissions'
import { useSyncPageLoading } from '../../context/PageLoadingContext'

const emptyForm = (): CashForm => ({
  date: todayISO(), title: '', entryType: 'credit', amount: 0, flowType: 'income',
  categoryId: null, subCategoryId: null, subCategoryIds: [], vendorId: null, siteId: null, refSiteId: null,
  receiverEmployeeId: null, paymentByEmployeeId: null, capexOpex: 'other', notes: '', source: 'manual',
  refundApply: false,
})

const CASH_EDIT_KEYS = [
  'date', 'title', 'entryType', 'amount', 'flowType', 'categoryId', 'subCategoryId', 'subCategoryIds',
  'vendorId', 'siteId', 'refSiteId', 'receiverEmployeeId', 'paymentByEmployeeId', 'capexOpex', 'notes',
  'refundApply',
]

export default function ManageCashApi() {
  const banks = useCollection('banks')
  const lookups = useLookups()
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const canWrite = canWriteFinance(user)
  const canRunImport = canImport(user) && canWrite
  const { canStartImport, hasActiveJob, subscribeTerminal } = useCashEntryImport()
  const register = useServerRegister('cash')
  useSyncPageLoading(register.loading)

  const [modalOpen, setModalOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [editingTransfer, setEditingTransfer] = useState<transfersApi.TransferDetailDto | null>(null)
  const [refundTarget, setRefundTarget] = useState<CashEntryRow | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [editing, setEditing] = useState<CashEntryRow | null>(null)
  const [form, setForm] = useState<CashForm>(emptyForm())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<CashEntryRow | null>(null)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [periodOpening, setPeriodOpening] = useState(0)

  const [filters, setFilters] = useState({
    siteId: null as string | null, vendorId: null as string | null,
    receiverEmployeeId: null as string | null, paymentByEmployeeId: null as string | null,
    flowType: '' as '' | 'income' | 'expense', subCategoryId: null as string | null,
    capexOpex: '' as '' | 'capex' | 'opex' | 'other',
    from: monthStartISO(), to: todayISO(),
  })

  const apiFilters: CashRegisterFilters = useMemo(() => ({
    flowType: filters.flowType,
    subCategoryId: filters.subCategoryId,
    from: filters.from,
    to: filters.to,
  }), [filters.flowType, filters.subCategoryId, filters.from, filters.to])

  useEffect(() => {
    register.setPage(1)
    setSelectedKeys([])
  }, [filters.flowType, filters.subCategoryId, filters.from, filters.to, register.setPage])

  useEffect(() => {
    void register.refresh(apiFilters)
  }, [apiFilters, register.page, register.debouncedSearch, register.refresh])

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
        if (!cancelled) setPeriodOpening(ob.openingCashBalance)
      } catch {
        /* ignore */
      }
    })()
    return () => { cancelled = true }
  }, [register.items.length])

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
    site: nameMap(lookups.sites),
    refSite: nameMap(lookups.secondarySites),
    vendor: nameMap(lookups.vendors),
    cat: nameMap(lookups.categories),
    sub: nameMap(lookups.subCategories),
  }), [lookups])

  const catName = (e: CashEntry) => nameFrom(maps.cat, e.categoryId)
  const rows = register.items as CashEntryRow[]

  const totalBalance = register.summary?.currentBalance ?? 0

  const totals = useMemo(() => ({
    totalIncome: register.periodTotals.totalIncome,
    totalExpense: register.periodTotals.totalExpense,
    totalBalance,
    incomeCount: register.periodTotals.incomeCount,
    expenseCount: register.periodTotals.expenseCount,
  }), [register.periodTotals, totalBalance])

  const activeFilterCount = [
    filters.siteId, filters.vendorId, filters.receiverEmployeeId, filters.paymentByEmployeeId,
    filters.flowType, filters.subCategoryId, filters.capexOpex,
    filters.from !== monthStartISO() ? filters.from : null,
    filters.to !== todayISO() ? filters.to : null,
  ].filter(Boolean).length

  const openCreate = () => { setForm(emptyForm()); setEditing(null); setErrors({}); setModalOpen(true) }
  const openEdit = async (e: CashEntryRow) => {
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

  const validate = (f: CashForm): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.date) e.date = 'Required'
    if (!f.entryType) e.entryType = 'Required'
    if (!f.amount || Number(f.amount) <= 0) e.amount = 'Amount must be greater than 0'
    if (!f.capexOpex) e.capexOpex = 'Required'
    if (!f.title?.trim()) e.title = 'Required'
    return e
  }

  const save = async () => {
    if (editing && !isDirty(form, editing, CASH_EDIT_KEYS)) return
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return
    try {
      if (editing) {
        await register.updateEntry(editing.id, form)
        toast('Cash entry updated')
      } else {
        await register.createEntry(form)
        toast('Cash entry added')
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
        toast('Cash entry deleted', 'info')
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
      const result = await cashEntriesApi.deleteCashEntriesBulk({ ids: selectedKeys })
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

  const subCategoryOptions = filters.flowType
    ? toOptions(lookups.subCategories, { selectedId: filters.subCategoryId })
    : toOptions(lookups.subCategories, { selectedId: filters.subCategoryId })

  const columns: Column<CashEntryRow>[] = [
    { key: 'date', header: 'Date', render: (e) => <span className="nowrap cell-muted">{formatDate(e.date)}</span> },
    { key: 'title', header: 'Particular', render: (e) => {
      const cat = e.flowType === 'expense' && e.categoryId ? catName(e) : ''
      const catLabel = cat && cat !== '—' ? cat : ''
      const link = linkedEntryLabel(e)
      const showRefundBadge = shouldShowRefundBadge(e)
      return (
        <div>
          <div className="cell-strong">
            {formatRegisterParticular(e.title)}
            {link && (
              <span className="faint" style={{ marginLeft: 6, fontSize: 11 }}>[{link}]</span>
            )}
            {showRefundBadge && (
              <span style={{ marginLeft: 6 }}><Badge kind="closed">Refund</Badge></span>
            )}
          </div>
          {catLabel && <div className="faint" style={{ fontSize: 11 }}>{catLabel}</div>}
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
    { key: 'site', header: 'Site', render: (e) => <span className="cell-muted">{nameFrom(maps.site, e.siteId)}</span> },
    {
      key: 'refSite',
      header: 'Ref Site',
      render: (e) => <span className="cell-muted">{nameFrom(maps.refSite, e.refSiteId)}</span>,
    },
    { key: 'vendor', header: 'Party/Vendor', render: (e) => <span className="cell-strong">{nameFrom(maps.vendor, e.vendorId)}</span> },
    { key: 'class', header: 'Class', render: (e) => <Badge kind={e.capexOpex}>{e.capexOpex === 'capex' ? 'CapEx' : e.capexOpex === 'opex' ? 'OpEx' : 'Other'}</Badge> },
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
        title="Cash Register"
        actions={
          <>
            {canImport(user) && (
              <Link to="/cash/imports" className="btn">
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
          <Field label="Site"><SearchSelect options={toOptions(lookups.sites, { selectedId: filters.siteId })} value={filters.siteId} onChange={(v) => setFilters({ ...filters, siteId: v })} placeholder="All sites" /></Field>
          <Field label="Party/Vendor"><SearchSelect options={toOptions(lookups.vendors, { selectedId: filters.vendorId })} value={filters.vendorId} onChange={(v) => setFilters({ ...filters, vendorId: v })} placeholder="All vendors" /></Field>
          <Field label="Type">
            <select
              className="select"
              value={filters.flowType}
              onChange={(e) => setFilters({
                ...filters,
                flowType: e.target.value as '' | 'income' | 'expense',
                subCategoryId: null,
              })}
            >
              <option value="">All</option><option value="income">Income</option><option value="expense">Expense</option>
            </select>
          </Field>
          <Field label="Class">
            <select className="select" value={filters.capexOpex} onChange={(e) => setFilters({ ...filters, capexOpex: e.target.value as '' | 'capex' | 'opex' | 'other' })}>
              <option value="">All</option><option value="capex">CapEx</option><option value="opex">OpEx</option><option value="other">Other</option>
            </select>
          </Field>
          <Field label="Receiver (Lenar)"><SearchSelect options={toOptions(lookups.employees, { selectedId: filters.receiverEmployeeId })} value={filters.receiverEmployeeId} onChange={(v) => setFilters({ ...filters, receiverEmployeeId: v })} placeholder="All receivers" /></Field>
          <Field label="Payment From / By"><SearchSelect options={toOptions(lookups.employees, { selectedId: filters.paymentByEmployeeId })} value={filters.paymentByEmployeeId} onChange={(v) => setFilters({ ...filters, paymentByEmployeeId: v })} placeholder="All employees" /></Field>
          {filters.flowType && (
            <Field label="Sub Category">
              <SearchSelect
                options={subCategoryOptions}
                value={filters.subCategoryId}
                onChange={(v) => setFilters({ ...filters, subCategoryId: v })}
                placeholder="All sub categories"
              />
            </Field>
          )}
          <div style={{ display: 'flex', alignItems: 'end' }}>
            {activeFilterCount > 0 && (
              <button className="btn btn--block" onClick={() => setFilters({ siteId: null, vendorId: null, receiverEmployeeId: null, paymentByEmployeeId: null, flowType: '', subCategoryId: null, capexOpex: '', from: monthStartISO(), to: todayISO() })}>Clear filters</button>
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
            <div className="kpi__icon" style={{ background: 'var(--lime)' }}><Wallet size={20} /></div>
          </div>
          <div className="kpi__foot">Opening {formatCurrency(periodOpening)}</div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(e) => e.id}
        searchPlaceholder="Search particular / title…"
        searchQuery={register.search}
        onSearchChange={(q) => { register.setSearch(q); setSelectedKeys([]) }}
        emptyTitle="No cash entries"
        emptyDesc="Add an entry or adjust filters."
        pageSize={register.limit}
        onPageSizeChange={(size) => { register.setLimit(size); register.setPage(1) }}
        serverSide
        total={register.total}
        page={register.page}
        onPageChange={register.setPage}
        loading={false}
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
          filename: 'cash-entries',
          headers: ['Date', 'Particular', 'Income', 'Expense'],
          mapRow: () => ({}),
        }}
        onExport={async () => {
          const dto = await cashEntriesApi.exportCashEntriesCsv({
            search: register.debouncedSearch || undefined,
            fromDate: filters.from || undefined,
            toDate: filters.to || undefined,
            flowType: filters.flowType || undefined,
            subCategoryId: filters.subCategoryId ?? undefined,
            sortBy: register.sortBy === 'title' ? 'title' : register.sortBy === 'createdAt' ? 'createdAt' : 'date',
            sortOrder: register.sortOrder,
          })
          downloadFinanceCsv(dto)
        }}
      />

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Cash Entry' : 'Add Cash Entry'}
        subtitle="Cash Register"
        size="lg"
        onClose={() => setModalOpen(false)}
        footer={<>
          <button className="btn" onClick={() => setModalOpen(false)} disabled={register.saving}>Cancel</button>
          <button
            className="btn btn--primary"
            onClick={() => void save()}
            disabled={register.saving || (!!editing && !isDirty(form, editing, CASH_EDIT_KEYS))}
          >
            {register.saving ? 'Saving…' : editing ? 'Save changes' : 'Add entry'}
          </button>
        </>}
      >
        <CashEntryForm value={form} errors={errors} lookups={lookups} onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} />
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title={deleteTarget?.transferId ? 'Delete transfer?' : 'Delete cash entry?'}
        message={deleteTarget?.transferId
          ? `This will remove both linked transfer entries and reverse ${formatCurrency(deleteTarget.amount)} in every affected balance.`
          : `This will remove "${deleteTarget?.title || 'entry'}" of ${formatCurrency(deleteTarget?.amount ?? 0)}.`}
        confirmLabel="Delete" danger
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={bulkConfirmOpen}
        title={`Delete ${selectedKeys.length} cash entr${selectedKeys.length === 1 ? 'y' : 'ies'}?`}
        message="This will permanently remove the selected manual/import entries and recalculate cash balances."
        confirmLabel="Delete" danger
        busy={bulkDeleting}
        onConfirm={() => void confirmBulkDelete()}
        onCancel={() => { if (!bulkDeleting) setBulkConfirmOpen(false) }}
      />

      {canRunImport && (
        <CashEntryImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      )}

      <FinanceTransferModal
        open={transferOpen}
        onClose={() => { setTransferOpen(false); setEditingTransfer(null) }}
        onSuccess={() => void register.refresh(apiFilters)}
        banks={banks}
        lookups={lookups}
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
