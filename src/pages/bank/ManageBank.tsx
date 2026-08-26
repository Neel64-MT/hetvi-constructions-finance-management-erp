import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, FileUp, Wallet, TrendingUp, TrendingDown } from 'lucide-react'
import type { BankEntry } from '../../types'
import { useCollection, useLookups } from '../../data/hooks'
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
  registerTotals, bankRunningBalanceById, incomeAmount, expenseAmount,
  openingBeforeDate, balanceAsOf,
} from '../../lib/calc'
import { isDirty } from '../../lib/dirty'
import { norm, resolveByName } from '../../lib/excel'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import BankEntryForm, { type BankForm } from './BankEntryForm'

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

const IMPORT_HEADERS = [
  'Date', 'Title', 'Type', 'Amount', 'PaymentMode', 'Bank', 'CapexOpex',
  'Direction', 'Category', 'SubCategory', 'Vendor', 'Site', 'PaymentBy', 'PaidBy', 'Notes',
]

const EXPORT_HEADERS = [
  'Date', 'Particular', 'Income', 'Expense', 'Balance', 'Bank', 'Category', 'Vendor', 'Site', 'Class', 'Reference', 'Notes',
]

import { isApiEnabled } from '../../config/env'
import ManageBankApi from '../finance/ManageBankApi'

export default function ManageBank() {
  if (isApiEnabled()) return <ManageBankApi />
  return <ManageBankLocal />
}

function ManageBankLocal() {
  const entries = useCollection('bankEntries')
  const banks = useCollection('banks')
  const lookups = useLookups()
  const { toast } = useToast()

  const [modalOpen, setModalOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editing, setEditing] = useState<BankEntry | null>(null)
  const [form, setForm] = useState<BankForm>(emptyForm())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<BankEntry | null>(null)

  const [filters, setFilters] = useState({
    bankId: null as string | null, siteId: null as string | null, vendorId: null as string | null,
    categoryId: null as string | null,
    entryType: '' as '' | 'credit' | 'debit', capexOpex: '' as '' | 'capex' | 'opex' | 'other',
    from: monthStartISO(), to: todayISO(),
  })
  const debouncedFilters = useDebouncedValue(filters)

  const maps = useMemo(() => ({
    bank: nameMap(banks), site: nameMap(lookups.sites), vendor: nameMap(lookups.vendors),
    exp: nameMap(lookups.expenseCategories),
    expSub: nameMap(lookups.expenseSubCategories),
  }), [banks, lookups])

  const catName = (e: BankEntry) =>
    e.flowType === 'expense' ? nameFrom(maps.exp, e.categoryId) : ''

  const filtered = useMemo(() => {
    return entries
      .filter((e) => !debouncedFilters.bankId || e.bankId === debouncedFilters.bankId)
      .filter((e) => !debouncedFilters.siteId || e.siteId === debouncedFilters.siteId)
      .filter((e) => !debouncedFilters.vendorId || e.vendorId === debouncedFilters.vendorId)
      .filter((e) => !debouncedFilters.categoryId || e.categoryId === debouncedFilters.categoryId)
      .filter((e) => !debouncedFilters.entryType || e.entryType === debouncedFilters.entryType)
      .filter((e) => !debouncedFilters.capexOpex || e.capexOpex === debouncedFilters.capexOpex)
      .filter((e) => !debouncedFilters.from || e.date >= debouncedFilters.from)
      .filter((e) => !debouncedFilters.to || e.date <= debouncedFilters.to)
      .slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
  }, [entries, debouncedFilters])

  const baseOpening = useMemo(() => {
    if (debouncedFilters.bankId) {
      const bank = banks.find((b) => b.id === debouncedFilters.bankId)
      return bank?.openingBalance ?? 0
    }
    return banks.reduce((s, b) => s + b.openingBalance, 0)
  }, [banks, debouncedFilters.bankId])

  const scopeEntries = useMemo(() => {
    if (!debouncedFilters.bankId) {
      return entries.filter((e) => e.paymentMode === 'bank')
    }
    return entries.filter((e) => e.paymentMode === 'bank' && e.bankId === debouncedFilters.bankId)
  }, [entries, debouncedFilters.bankId])

  const periodOpening = useMemo(
    () => openingBeforeDate(scopeEntries, baseOpening, debouncedFilters.from || null),
    [scopeEntries, baseOpening, debouncedFilters.from],
  )

  const flowTotals = useMemo(() => registerTotals(filtered, 0, entries), [filtered, entries])

  const closingBalance = useMemo(
    () => balanceAsOf(scopeEntries, baseOpening, debouncedFilters.to || null),
    [scopeEntries, baseOpening, debouncedFilters.to],
  )

  const totals = useMemo(() => ({
    totalIncome: flowTotals.totalIncome,
    totalExpense: flowTotals.totalExpense,
    totalBalance: closingBalance,
    incomeCount: flowTotals.incomeCount,
    expenseCount: flowTotals.expenseCount,
  }), [flowTotals, closingBalance])

  const runningById = useMemo(
    () => bankRunningBalanceById(entries, banks),
    [entries, banks],
  )

  const activeFilterCount = [
    filters.bankId, filters.siteId, filters.vendorId, filters.categoryId, filters.entryType, filters.capexOpex,
    filters.from !== monthStartISO() ? filters.from : null,
    filters.to !== todayISO() ? filters.to : null,
  ].filter(Boolean).length

  const openCreate = () => { setForm(emptyForm()); setEditing(null); setErrors({}); setModalOpen(true) }
  const openEdit = (e: BankEntry) => { setForm({ ...e }); setEditing(e); setErrors({}); setModalOpen(true) }

  const validate = (f: BankForm): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.date) e.date = 'Required'
    if (!f.entryType) e.entryType = 'Required'
    if (!f.amount || Number(f.amount) <= 0) e.amount = 'Amount must be greater than 0'
    if (!f.bankId) e.bankId = 'Bank required'
    if (!f.capexOpex) e.capexOpex = 'Required'
    return e
  }

  const save = () => {
    if (editing && !isDirty(form, editing, BANK_EDIT_KEYS)) return
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return
    const payload = {
      ...form,
      paymentMode: form.paymentMode ?? 'bank',
      source: form.source ?? 'manual',
    } as Omit<BankEntry, 'id' | 'createdAt'>
    if (editing) { update('bankEntries', editing.id, payload); toast('Bank entry updated') }
    else { insert('bankEntries', payload); toast('Bank entry added') }
    setModalOpen(false)
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    remove('bankEntries', deleteTarget.id)
    toast('Bank entry deleted', 'info')
    setDeleteTarget(null)
  }

  const mapRow = (raw: Record<string, string>, _i: number): MappedResult<Omit<BankEntry, 'id' | 'createdAt'>> => {
    const errs: string[] = []
    const type = norm(raw.Type).toLowerCase()
    if (type !== 'credit' && type !== 'debit') errs.push('Type must be credit/debit')
    const amount = Number(norm(raw.Amount))
    if (!amount || amount <= 0) errs.push('Amount must be > 0')
    const mode = norm(raw.PaymentMode).toLowerCase() === 'cash' ? 'cash' : 'bank'
    const dir = norm(raw.Direction).toLowerCase() === 'income' ? 'income' : 'expense'
    const capex = ['capex', 'opex', 'other'].includes(norm(raw.CapexOpex).toLowerCase())
      ? (norm(raw.CapexOpex).toLowerCase() as 'capex' | 'opex' | 'other') : 'other'

    const bank = resolveByName(banks, raw.Bank)
    if (mode === 'bank') { if (!norm(raw.Bank)) errs.push('Bank required'); else if (bank.error) errs.push(bank.error) }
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
    const vendor = resolveByName(lookups.vendors, raw.Vendor); if (vendor.error) errs.push(vendor.error)
    const site = resolveByName(lookups.sites, raw.Site); if (site.error) errs.push(site.error)
    const payBy = resolveByName(lookups.employees, raw.PaymentBy); if (payBy.error) errs.push(payBy.error)
    const paidBy = resolveByName(lookups.employees, raw.PaidBy); if (paidBy.error) errs.push(paidBy.error)
    if (!norm(raw.Date)) errs.push('Date required')

    if (errs.length) return { errors: errs }
    return {
      errors: [],
      data: {
        date: norm(raw.Date), title: norm(raw.Title), entryType: type as 'credit' | 'debit', amount,
        paymentMode: mode, bankId: bank.id ?? null, capexOpex: capex, flowType: dir,
        categoryId,
        subCategoryId, vendorId: vendor.id ?? null,
        siteId: site.id ?? null, paymentByEmployeeId: payBy.id ?? null, paidByEmployeeId: paidBy.id ?? null,
        notes: norm(raw.Notes), source: 'manual', refundApply: false, billId: null,
      },
    }
  }

  const commitImport = (rows: Omit<BankEntry, 'id' | 'createdAt'>[]) => rows.forEach((r) => insert('bankEntries', r))

  const fmtCell = (n: number | null) => (n == null ? '—' : formatCurrency(n))

  const columns: Column<BankEntry>[] = [
    { key: 'date', header: 'Date', sortable: true, sortValue: (e) => e.date, render: (e) => <span className="nowrap cell-muted">{formatDate(e.date)}</span> },
    { key: 'title', header: 'Particular', sortable: true, sortValue: (e) => (e.title ?? '').toLowerCase(), render: (e) => {
      const sub = e.flowType === 'expense'
        ? (e.subCategoryIds?.length
            ? e.subCategoryIds.map((id) => nameFrom(maps.expSub, id)).filter((n) => n && n !== '—').join(', ')
            : e.subCategoryId
              ? nameFrom(maps.expSub, e.subCategoryId)
              : '')
        : ''
      const subLabel = sub && sub !== '—' ? sub : ''
      return (
        <div>
          <div className="cell-strong">
            {e.title || '—'}
            {e.refundApply && e.source !== 'loan' && e.source !== 'transfer' && e.source !== 'investment' && e.source !== 'refund' && (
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
      <span className="mono cell-strong">{formatCurrency(runningById[e.id] ?? 0)}</span>
    ) },
    { key: 'bank', header: 'Bank', render: (e) => e.paymentMode === 'cash'
      ? <span className="chip">Cash</span> : <span className="cell-muted">{nameFrom(maps.bank, e.bankId)}</span> },
    { key: 'cat', header: 'Category', render: (e) => <span className="cell-muted">{catName(e)}</span> },
    { key: 'vendor', header: 'Vendor', render: (e) => <span className="cell-muted">{nameFrom(maps.vendor, e.vendorId)}</span> },
    { key: 'site', header: 'Site', sortable: true, sortValue: (e) => nameFrom(maps.site, e.siteId), render: (e) => <span className="cell-muted">{nameFrom(maps.site, e.siteId)}</span> },
    { key: 'capex', header: 'Class', render: (e) => <Badge kind={e.capexOpex}>{e.capexOpex}</Badge> },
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
        title="Bank Register"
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
          <Field label="Bank"><SearchSelect options={toOptions(banks, { selectedId: filters.bankId })} value={filters.bankId} onChange={(v) => setFilters({ ...filters, bankId: v })} placeholder="All banks" /></Field>
          <Field label="Site"><SearchSelect options={toOptions(lookups.sites, { selectedId: filters.siteId })} value={filters.siteId} onChange={(v) => setFilters({ ...filters, siteId: v })} placeholder="All sites" /></Field>
          <Field label="Party/Vendor"><SearchSelect options={toOptions(lookups.vendors, { selectedId: filters.vendorId })} value={filters.vendorId} onChange={(v) => setFilters({ ...filters, vendorId: v })} placeholder="All vendors" /></Field>
          <Field label="Category"><SearchSelect options={toOptions(lookups.expenseCategories, { selectedId: filters.categoryId })} value={filters.categoryId} onChange={(v) => setFilters({ ...filters, categoryId: v })} placeholder="All categories" /></Field>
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
              <button className="btn btn--block" onClick={() => setFilters({ bankId: null, siteId: null, vendorId: null, categoryId: null, entryType: '', capexOpex: '', from: monthStartISO(), to: todayISO() })}>Clear filters</button>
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
        rows={filtered}
        rowKey={(e) => e.id}
        searchText={(e) => `${e.title ?? ''} ${e.reference ?? ''}`}
        searchPlaceholder="Search particular / reference…"
        emptyTitle="No bank entries"
        emptyDesc="Add an entry or adjust filters."
        pageSize={10}
        exportConfig={{
          filename: 'bank-entries.xlsx',
          headers: EXPORT_HEADERS,
          mapRow: (e) => ({
            Date: e.date,
            Particular: e.title || '',
            Income: fmtCell(incomeAmount(e.entryType, e.amount)),
            Expense: fmtCell(expenseAmount(e.entryType, e.amount)),
            Balance: formatCurrency(runningById[e.id] ?? 0),
            Bank: e.paymentMode === 'cash' ? 'Cash' : nameFrom(maps.bank, e.bankId),
            Category: catName(e),
            Vendor: nameFrom(maps.vendor, e.vendorId),
            Site: nameFrom(maps.site, e.siteId),
            Class: e.capexOpex,
            Reference: e.reference ?? '',
            Notes: e.notes ?? '',
          }),
        }}
      />

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Bank Entry' : 'Add Bank Entry'}
        subtitle="Bank Register"
        size="lg"
        onClose={() => setModalOpen(false)}
        footer={<>
          <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
          <button
            className="btn btn--primary"
            onClick={save}
            disabled={!!editing && !isDirty(form, editing, BANK_EDIT_KEYS)}
          >
            {editing ? 'Save changes' : 'Add entry'}
          </button>
        </>}
      >
        <BankEntryForm value={form} errors={errors} lookups={lookups} onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} />
      </Modal>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Bank Entries"
        templateName="bank-entries-template.xlsx"
        headers={IMPORT_HEADERS}
        sampleRow={{
          Date: '2026-01-15', Title: 'Payment for work', Type: 'debit', Amount: '50000', PaymentMode: 'bank',
          Bank: 'HDFC Aurangabad', CapexOpex: 'capex', Direction: 'expense', Category: 'Work', SubCategory: 'Sub Work - Laying',
          Vendor: 'Shivaji Constructions', Site: 'Aurangabad Zone 1', PaymentBy: '', PaidBy: 'Suresh Jadhav', Notes: '',
        }}
        mapRow={mapRow}
        onCommit={commitImport}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete bank entry?"
        message={`This will remove "${deleteTarget?.title || 'entry'}" of ${formatCurrency(deleteTarget?.amount ?? 0)}.`}
        confirmLabel="Delete" danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
