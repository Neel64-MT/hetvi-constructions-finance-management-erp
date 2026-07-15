import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Eye, Trash2, ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import type { Bill, BillDirection } from '../../types'
import { useCollection, useLookups } from '../../data/hooks'
import { PageHeader, Field, Badge } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import CountUp from '../../components/CountUp'
import { useToast } from '../../components/Toast'
import { toOptions, nameMap, nameFrom } from '../../lib/refs'
import { formatCurrency, formatDate, todayISO } from '../../lib/format'
import { openBillTotal } from '../../lib/calc'
import { createBill, deleteBillCascade, type BillInput } from '../../lib/bills'
import BillForm, { type BillFormState } from './BillForm'

const emptyForm = (direction: BillDirection): BillFormState => ({
  direction, date: todayISO(), billNumber: '', reference: '', vendorId: null, siteId: null, itemId: null,
  netAmount: 0, gstPercent: 18, commissionPercent: 0, tdsPercent: 0, billKind: 'purchase', notes: '',
})

export default function BillList({ direction }: { direction: BillDirection }) {
  const bills = useCollection('bills')
  const lookups = useLookups()
  const navigate = useNavigate()
  const { toast } = useToast()

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<BillFormState>(emptyForm(direction))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<Bill | null>(null)
  const [filters, setFilters] = useState({ vendorId: null as string | null, siteId: null as string | null, status: '' as '' | 'open' | 'partial' | 'closed' })

  const isInward = direction === 'inward'
  const dueWord = isInward ? 'Receivable' : 'Payable'
  const maps = useMemo(() => ({ vendor: nameMap(lookups.vendors), site: nameMap(lookups.sites), item: nameMap(lookups.items) }), [lookups])

  const rows = useMemo(() => bills
    .filter((b) => b.direction === direction)
    .filter((b) => !filters.vendorId || b.vendorId === filters.vendorId)
    .filter((b) => !filters.siteId || b.siteId === filters.siteId)
    .filter((b) => !filters.status || b.status === filters.status)
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : -1)),
    [bills, direction, filters])

  const openCreate = () => { setForm(emptyForm(direction)); setErrors({}); setModalOpen(true) }

  const validate = (f: BillFormState): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.date) e.date = 'Required'
    if (!f.billNumber.trim()) e.billNumber = 'Required'
    else if (bills.some((b) => b.billNumber.trim().toLowerCase() === f.billNumber.trim().toLowerCase())) {
      e.billNumber = 'Bill number already exists (inward & outward)'
    }
    if (!f.netAmount || f.netAmount <= 0) e.netAmount = 'Net amount must be > 0'
    return e
  }

  const save = () => {
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return
    const bill = createBill(form as BillInput)
    toast(`${isInward ? 'Inward' : 'Outward'} bill created`)
    setModalOpen(false)
    navigate(`/bills/${direction}/${bill.id}`)
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    deleteBillCascade(deleteTarget.id)
    toast('Bill and its settlements deleted', 'info')
    setDeleteTarget(null)
  }

  const totalDue = openBillTotal(bills.filter((b) => b.direction === direction), direction)
  const openCount = rows.filter((b) => b.status !== 'closed').length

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
        title={isInward ? 'Bill Inward' : 'Bill Outward'}
        actions={<button className="btn btn--primary" onClick={openCreate}><Plus size={16} /> New {isInward ? 'Inward' : 'Outward'} Bill</button>}
      />

      <div className="kpi-grid">
        <div className="kpi">
          <div className="kpi__top">
            <div><div className="kpi__label">Open {dueWord}</div><div className="kpi__value"><CountUp value={totalDue} format={formatCurrency} /></div></div>
            <div className="kpi__icon" style={{ background: isInward ? 'var(--blue)' : 'var(--violet)' }}>
              {isInward ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
            </div>
          </div>
          <div className="kpi__foot">{openCount} open bill{openCount === 1 ? '' : 's'}</div>
        </div>
        <div className="kpi">
          <div className="kpi__top"><div><div className="kpi__label">Total Bills</div><div className="kpi__value" style={{ fontSize: 22 }}><CountUp value={rows.length} /></div></div></div>
          <div className="kpi__foot">{rows.filter((b) => b.status === 'closed').length} closed · {rows.filter((b) => b.status === 'partial').length} partial</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card__body">
          <div className="filters">
            <Field label="Party"><SearchSelect options={toOptions(lookups.vendors, { selectedId: filters.vendorId })} value={filters.vendorId} onChange={(v) => setFilters({ ...filters, vendorId: v })} placeholder="All parties" /></Field>
            <Field label="Site"><SearchSelect options={toOptions(lookups.sites, { selectedId: filters.siteId })} value={filters.siteId} onChange={(v) => setFilters({ ...filters, siteId: v })} placeholder="All sites" /></Field>
            <Field label="Status">
              <select className="select" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as any })}>
                <option value="">All</option><option value="open">Open</option><option value="partial">Partial</option><option value="closed">Closed</option>
              </select>
            </Field>
            <div style={{ display: 'flex', alignItems: 'end' }}>
              {(filters.vendorId || filters.siteId || filters.status) && (
                <button className="btn btn--block" onClick={() => setFilters({ vendorId: null, siteId: null, status: '' })}>Clear filters</button>
              )}
            </div>
          </div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(b) => b.id}
        searchText={(b) => `${b.billNumber} ${b.reference} ${nameFrom(maps.vendor, b.vendorId)}`}
        searchPlaceholder="Search bill no / reference / party…"
        emptyTitle={`No ${isInward ? 'inward' : 'outward'} bills`}
        emptyDesc="Create a bill to start tracking settlements."
        pageSize={10}
      />

      <Modal
        open={modalOpen}
        title={`New ${isInward ? 'Inward' : 'Outward'} Bill`}
        subtitle={isInward ? 'Bill Inward — Receivable' : 'Bill Outward — Payable'}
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
