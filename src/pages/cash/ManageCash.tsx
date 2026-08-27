import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, FileUp, Wallet, TrendingUp, TrendingDown } from 'lucide-react'
import type { CashEntry } from '../../types'
import { useCollection, useLookups, useSettings } from '../../data/hooks'
import { insert, update, remove } from '../../data/store'
import { PageHeader, Field, Badge } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import ImportModal, { type MappedResult } from '../../components/ImportModal'
import CollapsibleFilterPanel from '../../components/CollapsibleFilterPanel'
import CountUp from '../../components/CountUp'
import { useToast } from '../../components/Toast'
import { toOptions, nameMap, nameFrom } from '../../lib/refs'
import { formatCurrency, formatDate, todayISO, monthStartISO, patchDateRange } from '../../lib/format'
import {
  registerTotals, runningBalanceById, incomeAmount, expenseAmount,
  openingBeforeDate, balanceAsOf,
} from '../../lib/calc'
import { isDirty } from '../../lib/dirty'
import { norm, resolveByName } from '../../lib/excel'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import CashEntryForm, { type CashForm } from './CashEntryForm'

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

const IMPORT_HEADERS = [
  'Date', 'Title', 'Type', 'Amount', 'Direction', 'Category', 'SubCategory',
  'Site', 'Vendor', 'Receiver', 'PaymentBy', 'CapexOpex', 'Notes',
]

const EXPORT_HEADERS = [
  'Date', 'Particular', 'Income', 'Expense', 'Balance', 'Site', 'Party', 'Class', 'Notes',
]

import { isApiEnabled } from '../../config/env'
import ManageCashApi from '../finance/ManageCashApi'

export default function ManageCash() {
  if (isApiEnabled()) return <ManageCashApi />
  return <ManageCashLocal />
}

function ManageCashLocal() {
  const entries = useCollection('cashEntries')
  const lookups = useLookups()
  const settings = useSettings()
  const { toast } = useToast()

  const [modalOpen, setModalOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editing, setEditing] = useState<CashEntry | null>(null)
  const [form, setForm] = useState<CashForm>(emptyForm())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<CashEntry | null>(null)

  const [filters, setFilters] = useState({
    siteId: null as string | null, vendorId: null as string | null,
    receiverEmployeeId: null as string | null, paymentByEmployeeId: null as string | null,
    flowType: '' as '' | 'income' | 'expense', subCategoryId: null as string | null,
    capexOpex: '' as '' | 'capex' | 'opex' | 'other',
    from: monthStartISO(), to: todayISO(),
  })
  const debouncedFilters = useDebouncedValue(filters)

  const maps = useMemo(() => ({
    site: nameMap(lookups.sites), refSite: nameMap(lookups.secondarySites), vendor: nameMap(lookups.vendors), emp: nameMap(lookups.employees),
    exp: nameMap(lookups.expenseCategories),
    expSub: nameMap(lookups.expenseSubCategories),
  }), [lookups])

  const catName = (e: CashEntry) =>
    e.flowType === 'expense' ? nameFrom(maps.exp, e.categoryId) : ''

  const filtered = useMemo(() => {
    return entries
      .filter((e) => !debouncedFilters.siteId || e.siteId === debouncedFilters.siteId)
      .filter((e) => !debouncedFilters.vendorId || e.vendorId === debouncedFilters.vendorId)
      .filter((e) => !debouncedFilters.receiverEmployeeId || e.receiverEmployeeId === debouncedFilters.receiverEmployeeId)
      .filter((e) => !debouncedFilters.paymentByEmployeeId || e.paymentByEmployeeId === debouncedFilters.paymentByEmployeeId)
      .filter((e) => !debouncedFilters.flowType || e.flowType === debouncedFilters.flowType)
      .filter((e) =>
        !debouncedFilters.subCategoryId ||
        e.subCategoryId === debouncedFilters.subCategoryId ||
        e.subCategoryIds?.includes(debouncedFilters.subCategoryId),
      )
      .filter((e) => !debouncedFilters.capexOpex || e.capexOpex === debouncedFilters.capexOpex)
      .filter((e) => !debouncedFilters.from || e.date >= debouncedFilters.from)
      .filter((e) => !debouncedFilters.to || e.date <= debouncedFilters.to)
      .slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
  }, [entries, debouncedFilters])

  const runningById = useMemo(
    () => runningBalanceById(entries, settings.openingCashBalance),
    [entries, settings.openingCashBalance],
  )

  /** Opening for the selected From date = seed opening + all prior days (carry-forward). */
  const periodOpening = useMemo(
    () => openingBeforeDate(entries, settings.openingCashBalance, debouncedFilters.from || null),
    [entries, settings.openingCashBalance, debouncedFilters.from],
  )

  const flowTotals = useMemo(() => registerTotals(filtered, 0, entries), [filtered, entries])

  /** Closing balance as of To date (carry-forward of the full cash book). */
  const closingBalance = useMemo(
    () => balanceAsOf(entries, settings.openingCashBalance, debouncedFilters.to || null),
    [entries, settings.openingCashBalance, debouncedFilters.to],
  )

  const totals = useMemo(() => ({
    totalIncome: flowTotals.totalIncome,
    totalExpense: flowTotals.totalExpense,
    totalBalance: closingBalance,
    incomeCount: flowTotals.incomeCount,
    expenseCount: flowTotals.expenseCount,
  }), [flowTotals, closingBalance])

  const activeFilterCount = [
    filters.siteId, filters.vendorId, filters.receiverEmployeeId, filters.paymentByEmployeeId,
    filters.flowType, filters.subCategoryId, filters.capexOpex,
    filters.from !== monthStartISO() ? filters.from : null,
    filters.to !== todayISO() ? filters.to : null,
  ].filter(Boolean).length

  const openCreate = () => { setForm(emptyForm()); setEditing(null); setErrors({}); setModalOpen(true) }
  const openEdit = (e: CashEntry) => { setForm({ ...e }); setEditing(e); setErrors({}); setModalOpen(true) }

  const validate = (f: CashForm): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.date) e.date = 'Required'
    if (!f.entryType) e.entryType = 'Required'
    if (!f.amount || Number(f.amount) <= 0) e.amount = 'Amount must be greater than 0'
    if (!f.capexOpex) e.capexOpex = 'Required'
    return e
  }

  const save = () => {
    if (editing && !isDirty(form, editing, CASH_EDIT_KEYS)) return
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return
    const payload = { ...form, source: form.source ?? 'manual' } as Omit<CashEntry, 'id' | 'createdAt'>
    if (editing) { update('cashEntries', editing.id, payload); toast('Cash entry updated') }
    else { insert('cashEntries', payload); toast('Cash entry added') }
    setModalOpen(false)
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    remove('cashEntries', deleteTarget.id)
    toast('Cash entry deleted', 'info')
    setDeleteTarget(null)
  }

  const mapRow = (raw: Record<string, string>): MappedResult<Omit<CashEntry, 'id' | 'createdAt'>> => {
    const errs: string[] = []
    const type = norm(raw.Type).toLowerCase()
    if (type !== 'credit' && type !== 'debit') errs.push('Type must be credit/debit')
    const amount = Number(norm(raw.Amount))
    if (!amount || amount <= 0) errs.push('Amount must be > 0')
    const dir = norm(raw.Direction).toLowerCase() === 'income' ? 'income' : 'expense'
    const capex = ['capex', 'opex', 'other'].includes(norm(raw.CapexOpex).toLowerCase())
      ? (norm(raw.CapexOpex).toLowerCase() as 'capex' | 'opex' | 'other') : 'other'
    let categoryId: string | null = null
    let subCategoryId: string | null = null
    if (dir === 'expense') {
      const cat = resolveByName(lookups.expenseCategories, raw.Category)
      if (cat.error) errs.push(cat.error)
      categoryId = cat.id ?? null
      const sub = resolveByName(lookups.expenseSubCategories, raw.SubCategory)
      if (sub.error) errs.push(sub.error)
      subCategoryId = sub.id ?? null
    }
    const site = resolveByName(lookups.sites, raw.Site); if (site.error) errs.push(site.error)
    const vendor = resolveByName(lookups.vendors, raw.Vendor); if (vendor.error) errs.push(vendor.error)
    const recv = resolveByName(lookups.employees, raw.Receiver); if (recv.error) errs.push(recv.error)
    const payBy = resolveByName(lookups.employees, raw.PaymentBy); if (payBy.error) errs.push(payBy.error)
    if (!norm(raw.Date)) errs.push('Date required')
    if (errs.length) return { errors: errs }
    return {
      errors: [],
      data: {
        date: norm(raw.Date), title: norm(raw.Title), entryType: type as 'credit' | 'debit', amount, flowType: dir,
        categoryId,
        subCategoryId, siteId: site.id ?? null, vendorId: vendor.id ?? null,
        receiverEmployeeId: recv.id ?? null, paymentByEmployeeId: payBy.id ?? null, capexOpex: capex,
        notes: norm(raw.Notes), source: 'manual', refundApply: false, billId: null,
      },
    }
  }
  const commitImport = (rows: Omit<CashEntry, 'id' | 'createdAt'>[]) => rows.forEach((r) => insert('cashEntries', r))

  const fmtCell = (n: number | null) => (n == null ? '—' : formatCurrency(n))

  const columns: Column<CashEntry>[] = [
    { key: 'date', header: 'Date', sortable: true, sortValue: (e) => e.date, render: (e) => <span className="nowrap cell-muted">{formatDate(e.date)}</span> },
    { key: 'title', header: 'Particular', sortable: true, sortValue: (e) => (e.title ?? '').toLowerCase(), render: (e) => {
      const cat = e.categoryId ? catName(e) : ''
      const catLabel = cat && cat !== '—' ? cat : ''
      return (
        <div>
          <div className="cell-strong">
            {e.title || '—'}
            {e.refundApply && e.source !== 'loan' && e.source !== 'transfer' && e.source !== 'investment' && e.source !== 'refund' && (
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
      <span className="mono cell-strong">{formatCurrency(runningById[e.id] ?? 0)}</span>
    ) },
    { key: 'site', header: 'Site', sortable: true, sortValue: (e) => nameFrom(maps.site, e.siteId), render: (e) => <span className="cell-muted">{nameFrom(maps.site, e.siteId)}</span> },
    { key: 'refSite', header: 'Ref Site', sortable: true, sortValue: (e) => nameFrom(maps.refSite, e.refSiteId), render: (e) => <span className="cell-muted">{nameFrom(maps.refSite, e.refSiteId)}</span> },
    { key: 'vendor', header: 'Party/Vendor', render: (e) => <span className="cell-strong">{nameFrom(maps.vendor, e.vendorId)}</span> },
    { key: 'class', header: 'Class', render: (e) => <Badge kind={e.capexOpex}>{e.capexOpex === 'capex' ? 'CapEx' : e.capexOpex === 'opex' ? 'OpEx' : 'Other'}</Badge> },
    { key: 'actions', header: '', align: 'right', render: (e) => (
      <span className="row-actions">
        {e.source === 'manual' && (
          <>
            <button className="icon-btn" title="Edit" onClick={() => openEdit(e)}><Pencil size={15} /></button>
            <button className="icon-btn icon-btn--danger" title="Delete" onClick={() => setDeleteTarget(e)}><Trash2 size={15} /></button>
          </>
        )}
      </span>
    ) },
  ]

  return (
    <div>
      <PageHeader
        title="Cash Register"
        actions={
          <>
            <button className="btn" onClick={() => setImportOpen(true)}><FileUp size={16} /> Excel Import</button>
            <button className="btn btn--primary" onClick={openCreate}><Plus size={16} /> Add Entry</button>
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
         
          {filters.flowType === 'expense' && (
            <Field label="Expense Sub Category">
              <SearchSelect
                options={toOptions(lookups.expenseSubCategories, { selectedId: filters.subCategoryId })}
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
        rows={filtered}
        rowKey={(e) => e.id}
        searchText={(e) => `${e.title ?? ''}`}
        searchPlaceholder="Search particular / title…"
        emptyTitle="No cash entries"
        emptyDesc="Add an entry or adjust filters."
        pageSize={10}
        exportConfig={{
          filename: 'cash-entries.xlsx',
          headers: EXPORT_HEADERS,
          mapRow: (e) => ({
            Date: e.date,
            Particular: e.title || '',
            Income: fmtCell(incomeAmount(e.entryType, e.amount)),
            Expense: fmtCell(expenseAmount(e.entryType, e.amount)),
            Balance: formatCurrency(runningById[e.id] ?? 0),
            Site: nameFrom(maps.site, e.siteId),
            Party: nameFrom(maps.vendor, e.vendorId),
            Class: e.capexOpex,
            Notes: e.notes ?? '',
          }),
        }}
      />

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Cash Entry' : 'Add Cash Entry'}
        subtitle="Cash Register"
        size="lg"
        onClose={() => setModalOpen(false)}
        footer={<>
          <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
          <button
            className="btn btn--primary"
            onClick={save}
            disabled={!!editing && !isDirty(form, editing, CASH_EDIT_KEYS)}
          >
            {editing ? 'Save changes' : 'Add entry'}
          </button>
        </>}
      >
        <CashEntryForm value={form} errors={errors} lookups={lookups} onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} />
      </Modal>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Cash Entries"
        templateName="cash-entries-template.xlsx"
        headers={IMPORT_HEADERS}
        sampleRow={{
          Date: '2026-01-15', Title: 'Cash received', Type: 'credit', Amount: '25000', Direction: 'income',
          Category: 'Income', SubCategory: 'Work Income', Site: 'Aurangabad Zone 1', Vendor: '',
          Receiver: 'Ramesh Kadam', PaymentBy: 'Alkesh Patil', CapexOpex: 'other', Notes: '',
        }}
        mapRow={mapRow}
        onCommit={commitImport}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete cash entry?"
        message={`This will remove "${deleteTarget?.title || 'entry'}" of ${formatCurrency(deleteTarget?.amount ?? 0)}.`}
        confirmLabel="Delete" danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
