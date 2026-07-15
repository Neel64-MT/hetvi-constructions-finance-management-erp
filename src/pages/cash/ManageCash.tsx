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
import CountUp from '../../components/CountUp'
import { useToast } from '../../components/Toast'
import { toOptions, nameMap, nameFrom } from '../../lib/refs'
import { formatCurrency, formatDate, todayISO, monthStartISO } from '../../lib/format'
import { cashBalance, signedAmount } from '../../lib/calc'
import { norm, resolveByName } from '../../lib/excel'
import CashEntryForm, { type CashForm } from './CashEntryForm'

const emptyForm = (): CashForm => ({
  date: todayISO(), title: '', entryType: 'credit', amount: 0, flowType: 'income',
  categoryId: null, subCategoryId: null, vendorId: null, siteId: null,
  receiverEmployeeId: null, paymentByEmployeeId: null, capexOpex: 'other', notes: '', source: 'manual',
})

const IMPORT_HEADERS = [
  'Date', 'Title', 'Type', 'Amount', 'Direction', 'Category', 'SubCategory',
  'Site', 'Vendor', 'Receiver', 'PaymentBy', 'CapexOpex', 'Notes',
]

export default function ManageCash() {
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
    siteId: null as string | null, vendorId: null as string | null, employeeId: null as string | null,
    flowType: '' as '' | 'income' | 'expense', subCategoryId: null as string | null,
    from: monthStartISO(), to: todayISO(),
  })

  const maps = useMemo(() => ({
    site: nameMap(lookups.sites), vendor: nameMap(lookups.vendors), emp: nameMap(lookups.employees),
    inc: nameMap(lookups.incomeCategories), exp: nameMap(lookups.expenseCategories),
    incSub: nameMap(lookups.incomeSubCategories), expSub: nameMap(lookups.expenseSubCategories),
  }), [lookups])

  const catName = (e: CashEntry) =>
    e.flowType === 'income' ? nameFrom(maps.inc, e.categoryId) : nameFrom(maps.exp, e.categoryId)

  const filtered = useMemo(() => {
    return entries
      .filter((e) => !filters.siteId || e.siteId === filters.siteId)
      .filter((e) => !filters.vendorId || e.vendorId === filters.vendorId)
      .filter((e) => !filters.employeeId || e.receiverEmployeeId === filters.employeeId || e.paymentByEmployeeId === filters.employeeId)
      .filter((e) => !filters.flowType || e.flowType === filters.flowType)
      .filter((e) => !filters.subCategoryId || e.subCategoryId === filters.subCategoryId)
      .filter((e) => !filters.from || e.date >= filters.from)
      .filter((e) => !filters.to || e.date <= filters.to)
      .slice()
      .sort((a, b) => (a.date < b.date ? 1 : -1))
  }, [entries, filters])

  // running balance computed on chronological order (oldest first)
  const chronological = useMemo(() => entries.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)), [entries])
  const runningById = useMemo(() => {
    const map: Record<string, number> = {}
    let bal = settings.openingCashBalance
    for (const e of chronological) { bal += signedAmount(e.entryType, e.amount); map[e.id] = bal }
    return map
  }, [chronological, settings.openingCashBalance])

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
      ? (norm(raw.CapexOpex).toLowerCase() as any) : 'other'
    const cats = dir === 'income' ? lookups.incomeCategories : lookups.expenseCategories
    const subs = dir === 'income' ? lookups.incomeSubCategories : lookups.expenseSubCategories
    const cat = resolveByName(cats, raw.Category); if (cat.error) errs.push(cat.error)
    const sub = resolveByName(subs, raw.SubCategory); if (sub.error) errs.push(sub.error)
    const site = resolveByName(lookups.sites, raw.Site); if (site.error) errs.push(site.error)
    const vendor = resolveByName(lookups.vendors, raw.Vendor); if (vendor.error) errs.push(vendor.error)
    const recv = resolveByName(lookups.employees, raw.Receiver); if (recv.error) errs.push(recv.error)
    const payBy = resolveByName(lookups.employees, raw.PaymentBy); if (payBy.error) errs.push(payBy.error)
    if (!norm(raw.Date)) errs.push('Date required')
    if (errs.length) return { errors: errs }
    return {
      errors: [],
      data: {
        date: norm(raw.Date), title: norm(raw.Title), entryType: type as any, amount, flowType: dir,
        categoryId: cat.id ?? null, subCategoryId: sub.id ?? null, siteId: site.id ?? null, vendorId: vendor.id ?? null,
        receiverEmployeeId: recv.id ?? null, paymentByEmployeeId: payBy.id ?? null, capexOpex: capex,
        notes: norm(raw.Notes), source: 'manual', billId: null,
      },
    }
  }
  const commitImport = (rows: Omit<CashEntry, 'id' | 'createdAt'>[]) => rows.forEach((r) => insert('cashEntries', r))

  const columns: Column<CashEntry>[] = [
    { key: 'date', header: 'Date', render: (e) => <span className="nowrap cell-muted">{formatDate(e.date)}</span> },
    { key: 'title', header: 'Particular', render: (e) => (
      <div>
        <div className="cell-strong">{e.title || '—'}</div>
        <div className="faint" style={{ fontSize: 11 }}>
          {catName(e)}{e.source === 'bill' && ' · from bill'}
        </div>
      </div>
    ) },
    { key: 'amount', header: 'Amount', align: 'right', render: (e) => (
      <span className={e.entryType === 'credit' ? 'amount-pos' : 'amount-neg'}>
        {e.entryType === 'credit' ? '+' : '−'}{formatCurrency(e.amount)}
      </span>
    ) },
    { key: 'balance', header: 'Balance', align: 'right', render: (e) => <span className="mono cell-strong">{formatCurrency(runningById[e.id] ?? 0)}</span> },
    { key: 'site', header: 'Site', render: (e) => <span className="cell-muted">{nameFrom(maps.site, e.siteId)}</span> },
    { key: 'vendor', header: 'Party/Vendor', render: (e) => <span className="cell-strong">{nameFrom(maps.vendor, e.vendorId)}</span> },
    { key: 'class', header: 'Class', render: (e) => <Badge kind={e.capexOpex}>{e.capexOpex === 'capex' ? 'CapEx' : e.capexOpex === 'opex' ? 'OpEx' : 'Other'}</Badge> },
    { key: 'actions', header: '', align: 'right', render: (e) => (
      <span className="row-actions">
        <button className="icon-btn" title="Edit" onClick={() => openEdit(e)}><Pencil size={15} /></button>
        <button className="icon-btn icon-btn--danger" title="Delete" onClick={() => setDeleteTarget(e)}><Trash2 size={15} /></button>
      </span>
    ) },
  ]

  const balance = cashBalance(settings.openingCashBalance, entries)
  const totalIn = entries.filter((e) => e.entryType === 'credit').reduce((s, e) => s + e.amount, 0)
  const totalOut = entries.filter((e) => e.entryType === 'debit').reduce((s, e) => s + e.amount, 0)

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

      <div className="kpi-grid">
        <div className="kpi">
          <div className="kpi__top">
            <div><div className="kpi__label">Total Income</div><div className="kpi__value" style={{ fontSize: 22 }}><CountUp value={totalIn} format={formatCurrency} /></div></div>
            <div className="kpi__icon" style={{ background: 'var(--green)' }}><TrendingUp size={20} /></div>
          </div>
          <div className="kpi__foot">{entries.filter((e) => e.entryType === 'credit').length} credit entries</div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div><div className="kpi__label">Total Expense</div><div className="kpi__value" style={{ fontSize: 22 }}><CountUp value={totalOut} format={formatCurrency} /></div></div>
            <div className="kpi__icon" style={{ background: 'var(--red)' }}><TrendingDown size={20} /></div>
          </div>
          <div className="kpi__foot">{entries.filter((e) => e.entryType === 'debit').length} debit entries</div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div><div className="kpi__label">Total Balance</div><div className="kpi__value"><CountUp value={balance} format={formatCurrency} /></div></div>
            <div className="kpi__icon" style={{ background: 'var(--lime)' }}><Wallet size={20} /></div>
          </div>
          <div className="kpi__foot">Opening {formatCurrency(settings.openingCashBalance)}</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card__body">
          <div className="filters">
            <Field label="From date"><input className="input" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} /></Field>
            <Field label="To date"><input className="input" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} /></Field>
            <Field label="Site"><SearchSelect options={toOptions(lookups.sites, { selectedId: filters.siteId })} value={filters.siteId} onChange={(v) => setFilters({ ...filters, siteId: v })} placeholder="All sites" /></Field>
            <Field label="Party"><SearchSelect options={toOptions(lookups.vendors, { selectedId: filters.vendorId })} value={filters.vendorId} onChange={(v) => setFilters({ ...filters, vendorId: v })} placeholder="All vendors" /></Field>
            <Field label="Employee"><SearchSelect options={toOptions(lookups.employees, { selectedId: filters.employeeId })} value={filters.employeeId} onChange={(v) => setFilters({ ...filters, employeeId: v })} placeholder="All employees" /></Field>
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
            {filters.flowType === 'income' && (
              <Field label="Income Sub Category">
                <SearchSelect
                  options={toOptions(lookups.incomeSubCategories, { selectedId: filters.subCategoryId })}
                  value={filters.subCategoryId}
                  onChange={(v) => setFilters({ ...filters, subCategoryId: v })}
                  placeholder="All sub categories"
                />
              </Field>
            )}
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
              {(filters.siteId || filters.vendorId || filters.employeeId || filters.flowType || filters.subCategoryId || filters.from !== monthStartISO() || filters.to !== todayISO()) && (
                <button className="btn btn--block" onClick={() => setFilters({ siteId: null, vendorId: null, employeeId: null, flowType: '', subCategoryId: null, from: monthStartISO(), to: todayISO() })}>Clear filters</button>
              )}
            </div>
          </div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(e) => e.id}
        searchText={(e) => `${e.title} ${nameFrom(maps.vendor, e.vendorId)}`}
        searchPlaceholder="Search particular / party…"
        emptyTitle="No cash entries"
        emptyDesc="Add an entry or adjust filters."
        pageSize={12}
      />

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Cash Entry' : 'Add Cash Entry'}
        subtitle="Cash Register"
        size="lg"
        onClose={() => setModalOpen(false)}
        footer={<>
          <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
          <button className="btn btn--primary" onClick={save}>{editing ? 'Save changes' : 'Add entry'}</button>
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
