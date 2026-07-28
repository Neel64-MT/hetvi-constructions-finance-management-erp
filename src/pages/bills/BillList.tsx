import { useMemo, useState, useCallback } from 'react'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { useNavigate } from 'react-router-dom'
import {
  Plus, Eye, Trash2, ArrowDownLeft, ArrowUpRight,
  Receipt, Percent, HandCoins, Clock,
} from 'lucide-react'
import type { Bill, BillDirection } from '../../types'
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
import { formatCurrency, formatDate, todayISO, monthStartISO } from '../../lib/format'
import { billDashboardTotals } from '../../lib/calc'
import { createBill, deleteBillCascade, type BillInput } from '../../lib/bills'
import { isApiEnabled } from '../../config/env'
import BillForm, { type BillFormState } from './BillForm'
import BillListApi from './BillListApi'

const emptyForm = (direction: BillDirection): BillFormState => ({
  direction, date: todayISO(), billNumber: '', reference: '', vendorId: null, siteId: null, itemId: null,
  netAmount: 0, gstPercent: 18, commissionPercent: 0, tdsPercent: 0, billKind: 'purchase', notes: '',
})

const emptyFilters = () => ({
  from: monthStartISO(),
  to: todayISO(),
  vendorId: null as string | null,
  siteId: null as string | null,
  itemId: null as string | null,
  billKind: '' as '' | 'purchase' | 'service',
  status: '' as '' | 'open' | 'partial' | 'closed',
})

type BillFilters = ReturnType<typeof emptyFilters>

function BillListDemo({ direction }: { direction: BillDirection }) {
  const bills = useCollection('bills')
  const settlements = useCollection('billSettlements')
  const lookups = useLookups()
  const navigate = useNavigate()
  const { toast } = useToast()

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<BillFormState>(emptyForm(direction))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<Bill | null>(null)

  const [filtersByDir, setFiltersByDir] = useState<Record<BillDirection, BillFilters>>({
    inward: emptyFilters(),
    outward: emptyFilters(),
  })
  const [searchByDir, setSearchByDir] = useState<Record<BillDirection, string>>({
    inward: '',
    outward: '',
  })

  const filters = filtersByDir[direction]
  const searchQuery = searchByDir[direction]
  const debouncedFilters = useDebouncedValue(filters)
  const debouncedSearch = useDebouncedValue(searchQuery)
  const setFilters = (next: BillFilters | ((prev: BillFilters) => BillFilters)) => {
    setFiltersByDir((all) => ({
      ...all,
      [direction]: typeof next === 'function' ? next(all[direction]) : next,
    }))
  }
  const setSearchQuery = (q: string) => {
    setSearchByDir((all) => ({ ...all, [direction]: q }))
  }

  const isInward = direction === 'inward'
  const dueWord = isInward ? 'Receivable' : 'Payable'
  const maps = useMemo(() => ({ vendor: nameMap(lookups.vendors), site: nameMap(lookups.sites), item: nameMap(lookups.items) }), [lookups])

  const billSearchText = useCallback(
    (b: Bill) => `${b.billNumber ?? ''} ${b.reference ?? ''} ${b.notes ?? ''}`,
    [],
  )

  const rows = useMemo(() => bills
    .filter((b) => b.direction === direction)
    .filter((b) => !debouncedFilters.from || b.date >= debouncedFilters.from)
    .filter((b) => !debouncedFilters.to || b.date <= debouncedFilters.to)
    .filter((b) => !debouncedFilters.vendorId || b.vendorId === debouncedFilters.vendorId)
    .filter((b) => !debouncedFilters.siteId || b.siteId === debouncedFilters.siteId)
    .filter((b) => !debouncedFilters.itemId || b.itemId === debouncedFilters.itemId)
    .filter((b) => !debouncedFilters.billKind || b.billKind === debouncedFilters.billKind)
    .filter((b) => !debouncedFilters.status || b.status === debouncedFilters.status)
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : -1)),
  [bills, direction, debouncedFilters])

  const searchedRows = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((b) => billSearchText(b).toLowerCase().includes(q))
  }, [rows, debouncedSearch, billSearchText])

  const dash = useMemo(
    () => billDashboardTotals(searchedRows, settlements, direction),
    [searchedRows, settlements, direction],
  )

  const openCreate = () => { setForm(emptyForm(direction)); setErrors({}); setModalOpen(true) }

  const validate = (f: BillFormState): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.date) e.date = 'Required'
    if (f.billNumber.trim() && bills.some((b) => b.billNumber.trim().toLowerCase() === f.billNumber.trim().toLowerCase())) {
      e.billNumber = 'Bill number already exists (inward & outward)'
    }
    if (!f.netAmount || f.netAmount <= 0) e.netAmount = 'Net amount must be > 0'
    return e
  }

  const save = () => {
    const payload = isInward
      ? { ...form, billKind: 'purchase' as const, tdsPercent: 0 }
      : form
    const e = validate(payload)
    setErrors(e)
    if (Object.keys(e).length) return
    const bill = createBill(payload as BillInput)
    toast(isInward ? 'Bill created' : 'Outward bill created')
    setModalOpen(false)
    navigate(`/bills/${direction}/${bill.id}`)
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    deleteBillCascade(deleteTarget.id)
    toast('Bill and its settlements deleted', 'info')
    setDeleteTarget(null)
  }

  const activeFilterCount = [
    filters.vendorId, filters.siteId, filters.itemId, filters.billKind, filters.status,
    filters.from !== monthStartISO() ? filters.from : null,
    filters.to !== todayISO() ? filters.to : null,
  ].filter(Boolean).length

  const columns: Column<Bill>[] = [
    { key: 'date', header: 'Date', render: (b) => <span className="nowrap cell-muted">{formatDate(b.date)}</span> },
    { key: 'billNumber', header: 'Bill No', render: (b) => (
      <div><div className="cell-strong">{b.billNumber}</div>{b.reference && <div className="faint" style={{ fontSize: 11 }}>Ref: {b.reference}</div>}</div>
    ) },
    { key: 'party', header: 'Party', render: (b) => <span className="cell-muted">{nameFrom(maps.vendor, b.vendorId)}</span> },
    { key: 'item', header: 'Item', render: (b) => <span className="cell-muted">{nameFrom(maps.item, b.itemId)}</span> },
    { key: 'net', header: 'Net', align: 'right', render: (b) => formatCurrency(b.netAmount) },
    { key: 'total', header: 'Total (Inc. GST)', align: 'right', render: (b) => <span className="cell-strong">{formatCurrency(b.totalAmount)}</span> },
    { key: 'due', header: dueWord, align: 'right', render: (b) => <span className="cell-strong">{formatCurrency(b.initialDueAmount)}</span> },
    { key: 'remaining', header: 'Remaining', align: 'right', render: (b) => (
      <span className={b.remainingAmount > 0 ? 'amount-neg' : 'amount-pos'}>{formatCurrency(b.remainingAmount)}</span>
    ) },
    { key: 'status', header: 'Status', render: (b) => <Badge kind={b.status}>{b.status}</Badge> },
    { key: 'actions', header: '', align: 'right', render: (b) => (
      <span className="row-actions">
        <button className="icon-btn" title="Open" onClick={() => navigate(`/bills/${direction}/${b.id}`)}><Eye size={15} /></button>
        <button className="icon-btn icon-btn--danger" title="Delete" onClick={() => setDeleteTarget(b)}><Trash2 size={15} /></button>
      </span>
    ) },
  ]

  return (
    <div>
      <PageHeader
        title={isInward ? 'Bill Register' : 'Bill Outward'}
        actions={<button className="btn btn--primary" onClick={openCreate}><Plus size={16} /> New {isInward ? 'Bill' : 'Outward Bill'}</button>}
      />

      <CollapsibleFilterPanel activeFilterCount={activeFilterCount}>
        <div className="filters">
          <Field label="From date"><input className="input" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} /></Field>
          <Field label="To date"><input className="input" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} /></Field>
          <Field label="Party/Vendor"><SearchSelect options={toOptions(lookups.vendors, { selectedId: filters.vendorId })} value={filters.vendorId} onChange={(v) => setFilters({ ...filters, vendorId: v })} placeholder="All parties" /></Field>
          <Field label="Site"><SearchSelect options={toOptions(lookups.sites, { selectedId: filters.siteId })} value={filters.siteId} onChange={(v) => setFilters({ ...filters, siteId: v })} placeholder="All sites" /></Field>
          <Field label="Item"><SearchSelect options={toOptions(lookups.items, { selectedId: filters.itemId, hint: (it) => it.unit ?? '' })} value={filters.itemId} onChange={(v) => setFilters({ ...filters, itemId: v })} placeholder="All items" /></Field>
          <Field label="Bill Type">
            <select className="select" value={filters.billKind} onChange={(e) => setFilters({ ...filters, billKind: e.target.value as '' | 'purchase' | 'service' })}>
              <option value="">All</option><option value="purchase">Purchase</option><option value="service">Service</option>
            </select>
          </Field>
          <Field label="Status">
            <select className="select" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as '' | 'open' | 'partial' | 'closed' })}>
              <option value="">All</option><option value="open">Open</option><option value="partial">Partial</option><option value="closed">Closed</option>
            </select>
          </Field>
          <div style={{ display: 'flex', alignItems: 'end' }}>
            {activeFilterCount > 0 && (
              <button className="btn btn--block" onClick={() => setFilters(emptyFilters())}>Clear filters</button>
            )}
          </div>
        </div>
      </CollapsibleFilterPanel>

      <div className="kpi-grid kpi-grid--5">
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Total Bill Amount</div>
              <div className="kpi__value"><CountUp value={dash.totalBillAmount} format={formatCurrency} /></div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--blue)' }}><Receipt size={20} /></div>
          </div>
          <div className="kpi__foot">{isInward ? 'Without GST' : 'Including GST'} · {searchedRows.length} bill{searchedRows.length === 1 ? '' : 's'}</div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Total Commission Paid</div>
              <div className="kpi__value"><CountUp value={dash.totalCommissionPaid} format={formatCurrency} /></div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--violet)' }}><Percent size={20} /></div>
          </div>
          <div className="kpi__foot">Stored commission amounts</div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">{isInward ? 'Net Receivable' : 'Payable'}</div>
              <div className="kpi__value"><CountUp value={dash.netReceivable} format={formatCurrency} /></div>
            </div>
            <div className="kpi__icon" style={{ background: isInward ? 'var(--lime)' : 'var(--orange)' }}>
              {isInward ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
            </div>
          </div>
          <div className="kpi__foot">{isInward ? 'Bill − Commission' : 'Total (inc. GST) − Commission'}</div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">{isInward ? 'Total Amount Received' : 'Total Amount Paid'}</div>
              <div className="kpi__value"><CountUp value={dash.totalSettled} format={formatCurrency} /></div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--green)' }}><HandCoins size={20} /></div>
          </div>
          <div className="kpi__foot">{isInward ? 'Cash receipts' : 'Payments made'}</div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">{isInward ? 'Total Receivable Pending' : 'Total Payable Pending'}</div>
              <div className="kpi__value"><CountUp value={dash.pending} format={formatCurrency} /></div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--red)' }}><Clock size={20} /></div>
          </div>
          <div className="kpi__foot">
            {isInward ? 'Net − Received + TDS' : 'Payable − Paid'}
          </div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(b) => b.id}
        searchText={billSearchText}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search bill no / reference / notes…"
        emptyTitle={isInward ? 'No bills' : `No ${direction} bills`}
        emptyDesc="Create a bill to start tracking settlements."
        pageSize={10}
      />

      <Modal
        open={modalOpen}
        title={isInward ? 'New Bill' : 'New Outward Bill'}
        subtitle={isInward ? 'Bill Register — Receivable' : 'Bill Outward — Payable'}
        size="lg"
        onClose={() => setModalOpen(false)}
        footer={<>
          <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
          <button className="btn btn--primary" onClick={save}>Create bill</button>
        </>}
      >
        <BillForm direction={direction} value={form} errors={errors} lookups={lookups} onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} />
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete bill?"
        message={`This removes bill "${deleteTarget?.billNumber}" and all its settlements, including any linked cash/bank entries.`}
        confirmLabel="Delete" danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}

export default function BillList({ direction }: { direction: BillDirection }) {
  if (isApiEnabled()) return <BillListApi direction={direction} />
  return <BillListDemo direction={direction} />
}
