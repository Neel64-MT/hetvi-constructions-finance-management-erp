import { useEffect, useMemo, useState } from 'react'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { useNavigate } from 'react-router-dom'
import {
  Plus, Eye, Trash2, ArrowDownLeft, ArrowUpRight,
  Receipt, Percent, HandCoins, Clock,
} from 'lucide-react'
import type { BillDirection } from '../../types'
import { useLookups } from '../../data/hooks'
import { PageHeader, Field, Badge } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import CollapsibleFilterPanel from '../../components/CollapsibleFilterPanel'
import CountUp from '../../components/CountUp'
import { useToast } from '../../components/Toast'
import { toOptions } from '../../lib/refs'
import { formatCurrency, formatDate, todayISO, monthStartISO } from '../../lib/format'
import { useAuth } from '../../context/AuthContext'
import { useSyncPageLoading } from '../../context/PageLoadingContext'
import type { BillRow } from '../../lib/billMappers'
import BillForm, { type BillFormState } from './BillForm'
import { useServerBills, type BillListFilters } from './useServerBills'

const emptyForm = (direction: BillDirection): BillFormState => ({
  direction,
  date: todayISO(),
  billNumber: '',
  reference: '',
  vendorId: null,
  siteId: null,
  itemId: null,
  siteName: '',
  itemName: '',
  netAmount: 0,
  gstPercent: 18,
  commissionPercent: 0,
  tdsPercent: 0,
  billKind: 'purchase',
  notes: '',
})

const emptyFilters = (): BillListFilters => ({
  from: monthStartISO(),
  to: todayISO(),
  agencyId: null,
  billKind: '',
  status: '',
})

export default function BillListApi({ direction }: { direction: BillDirection }) {
  const lookups = useLookups()
  const navigate = useNavigate()
  const { toast } = useToast()
  const { logout } = useAuth()
  const bills = useServerBills(direction)
  useSyncPageLoading(bills.loading)

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<BillFormState>(emptyForm(direction))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<BillRow | null>(null)
  const [filters, setFilters] = useState<BillListFilters>(emptyFilters)
  const debouncedFilters = useDebouncedValue(filters)

  const isInward = direction === 'inward'
  const dueWord = isInward ? 'Receivable' : 'Payable'

  const handleAuthError = async (e: unknown) => {
    const { fieldErrors, message, status } = bills.parseApiError(e)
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
    setFilters(emptyFilters())
    bills.setPage(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset when direction changes
  }, [direction])

  useEffect(() => {
    bills.setPage(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset page when debounced filters change
  }, [debouncedFilters.from, debouncedFilters.to, debouncedFilters.agencyId, debouncedFilters.billKind, debouncedFilters.status])

  useEffect(() => {
    void bills.refresh(debouncedFilters).catch((e) => {
      void handleAuthError(e)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when list query inputs change
  }, [debouncedFilters, bills.page, bills.debouncedSearch, direction, bills.refresh])

  const dash = bills.kpi ?? {
    totalBillAmount: 0,
    totalCommissionPaid: 0,
    netReceivable: 0,
    totalSettled: 0,
    pending: 0,
    count: 0,
  }

  const openCreate = () => {
    setForm(emptyForm(direction))
    setErrors({})
    setModalOpen(true)
  }

  const validate = (f: BillFormState): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.date) e.date = 'Required'
    if (!f.netAmount || f.netAmount <= 0) e.netAmount = 'Net amount must be > 0'
    return e
  }

  const save = async () => {
    const payload = direction === 'inward'
      ? { ...form, billKind: 'purchase' as const, tdsPercent: 0 }
      : form
    const e = validate(payload)
    setErrors(e)
    if (Object.keys(e).length) return
    try {
      await bills.createBill({
        direction: payload.direction,
        date: payload.date,
        billNumber: payload.billNumber,
        reference: payload.reference,
        vendorId: payload.vendorId,
        siteId: payload.siteId,
        siteName: payload.siteName,
        itemId: payload.itemId,
        itemName: payload.itemName,
        netAmount: payload.netAmount,
        gstPercent: payload.gstPercent,
        commissionPercent: payload.commissionPercent,
        tdsPercent: payload.tdsPercent,
        billKind: payload.billKind,
        notes: payload.notes,
      })
      toast(isInward ? 'Bill created' : 'Outward bill created')
      setModalOpen(false)
      await bills.refresh(filters)
    } catch (err) {
      await handleAuthError(err)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await bills.removeBill(deleteTarget.id)
      toast('Bill and its settlements deleted', 'info')
      setDeleteTarget(null)
      await bills.refresh(filters)
    } catch (err) {
      await handleAuthError(err)
    }
  }

  const activeFilterCount = [
    filters.agencyId,
    filters.billKind,
    filters.status,
    filters.from !== monthStartISO() ? filters.from : null,
    filters.to !== todayISO() ? filters.to : null,
  ].filter(Boolean).length

  const columns: Column<BillRow>[] = useMemo(() => [
    { key: 'date', header: 'Date', render: (b) => <span className="nowrap cell-muted">{formatDate(b.date)}</span> },
    { key: 'billNumber', header: 'Bill No', render: (b) => (
      <div><div className="cell-strong">{b.billNumber}</div>{b.reference && <div className="faint" style={{ fontSize: 11 }}>Ref: {b.reference}</div>}</div>
    ) },
    { key: 'party', header: 'Party', render: (b) => <span className="cell-muted">{b.agencyName || '—'}</span> },
    { key: 'item', header: 'Item', render: (b) => <span className="cell-muted">{b.itemName || '—'}</span> },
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
  ], [direction, dueWord, navigate])

  return (
    <div>
      <PageHeader
        title={isInward ? 'Bill Register' : 'Bill Outward'}
        actions={
          <button className="btn btn--primary" onClick={openCreate}>
            <Plus size={16} /> New {isInward ? 'Bill' : 'Outward Bill'}
          </button>
        }
      />

      <CollapsibleFilterPanel activeFilterCount={activeFilterCount}>
        <div className="filters">
          <Field label="From date"><input className="input" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} /></Field>
          <Field label="To date"><input className="input" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} /></Field>
          <Field label="Party/Vendor">
            <SearchSelect
              options={toOptions(lookups.agencies, { selectedId: filters.agencyId })}
              value={filters.agencyId}
              onChange={(v) => setFilters({ ...filters, agencyId: v })}
              placeholder="All parties"
            />
          </Field>
          <Field label="Bill Type">
            <select className="select" value={filters.billKind} onChange={(e) => setFilters({ ...filters, billKind: e.target.value as BillListFilters['billKind'] })}>
              <option value="">All</option><option value="purchase">Purchase</option><option value="service">Service</option>
            </select>
          </Field>
          <Field label="Status">
            <select className="select" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as BillListFilters['status'] })}>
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
          <div className="kpi__foot">{isInward ? 'Without GST' : 'Including GST'} · {dash.count} bill{dash.count === 1 ? '' : 's'}</div>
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
        rows={bills.items}
        rowKey={(b) => b.id}
        searchQuery={bills.search}
        onSearchChange={bills.setSearch}
        searchPlaceholder="Search bill no / reference / notes…"
        emptyTitle={isInward ? 'No bills' : `No ${direction} bills`}
        emptyDesc="Create a bill to start tracking settlements."
        pageSize={bills.limit}
        serverSide
        total={bills.total}
        page={bills.page}
        onPageChange={bills.setPage}
        onPageSizeChange={(size) => { bills.setLimit(size); bills.setPage(1) }}
        loading={bills.loading}
      />

      <Modal
        open={modalOpen}
        title={isInward ? 'New Bill' : 'New Outward Bill'}
        subtitle={isInward ? 'Bill Register — Receivable' : 'Bill Outward — Payable'}
        size="lg"
        onClose={() => setModalOpen(false)}
        footer={<>
          <button className="btn" onClick={() => setModalOpen(false)} disabled={bills.saving}>Cancel</button>
          <button className="btn btn--primary" onClick={() => void save()} disabled={bills.saving}>
            {bills.saving ? 'Creating…' : 'Create bill'}
          </button>
        </>}
      >
        <BillForm
          apiMode
          direction={direction}
          value={form}
          errors={errors}
          lookups={lookups}
          onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
        />
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete bill?"
        message={`This removes bill "${deleteTarget?.billNumber}" and all its settlements, including any linked cash/bank entries.`}
        confirmLabel="Delete" danger
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
