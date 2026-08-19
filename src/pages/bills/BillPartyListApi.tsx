import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowDownLeft,
  ChevronRight,
  Clock,
  FileUp,
  HandCoins,
  History,
  Percent,
  Plus,
  Receipt,
} from 'lucide-react'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { PageHeader, Field } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import CollapsibleFilterPanel from '../../components/CollapsibleFilterPanel'
import CountUp from '../../components/CountUp'
import BillImportModal from '../../components/BillImportModal'
import SearchSelect from '../../components/SearchSelect'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useSyncPageLoading } from '../../context/PageLoadingContext'
import { useBillImport } from '../../context/BillImportContext'
import { useLookups } from '../../data/hooks'
import { canImport, canWriteBills } from '../../lib/permissions'
import { formatCurrency, todayISO, monthStartISO, patchDateRange } from '../../lib/format'
import { nameFrom, nameMap, toOptions } from '../../lib/refs'
import { ApiError } from '../../api/client'
import { fieldErrorsFromApi, messageFromApi } from '../../lib/apiErrors'
import { apiFormToCreateBody } from '../../lib/billMappers'
import type { AgencyBillGroup, BillReportSummary } from '../../api/billTypes'
import * as billsApi from '../../api/resources/bills'
import BillForm, { type BillFormState } from './BillForm'

type PartyFilters = {
  from: string
  to: string
  agencyId: string | null
  siteId: string | null
}

const emptyFilters = (): PartyFilters => ({
  from: monthStartISO(),
  to: todayISO(),
  agencyId: null,
  siteId: null,
})

const emptyForm = (): BillFormState => ({
  direction: 'inward',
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
  commissionBase: 'total',
  tdsPercent: 0,
  billKind: 'purchase',
  refundApply: false,
  notes: '',
})

export default function BillPartyListApi() {
  const navigate = useNavigate()
  const lookups = useLookups()
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const { canStartImport, hasActiveJob, subscribeTerminal } = useBillImport()
  const canWrite = canWriteBills(user)
  const canRunImport = canImport(user) && canWrite
  const siteMap = useMemo(() => nameMap(lookups.sites), [lookups.sites])

  const [filters, setFilters] = useState<PartyFilters>(emptyFilters)
  const debouncedFilters = useDebouncedValue(filters)
  const siteFilterName = useMemo(() => {
    const name = nameFrom(siteMap, debouncedFilters.siteId)
    return name === '—' ? undefined : name
  }, [debouncedFilters.siteId, siteMap])
  const [items, setItems] = useState<AgencyBillGroup[]>([])
  const [kpi, setKpi] = useState<BillReportSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState<BillFormState>(emptyForm)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  useSyncPageLoading(loading)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const params = {
        direction: 'inward' as const,
        fromDate: debouncedFilters.from || undefined,
        toDate: debouncedFilters.to || undefined,
        agencyId: debouncedFilters.agencyId ?? undefined,
        siteName: siteFilterName,
      }
      const [byAgency, summary] = await Promise.all([
        billsApi.getBillReportByAgency(params),
        billsApi.getBillReportSummary(params),
      ])
      setItems(byAgency.items)
      setKpi(summary)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await logout()
        return
      }
      toast(messageFromApi(e), 'error')
    } finally {
      setLoading(false)
    }
  }, [debouncedFilters.from, debouncedFilters.to, debouncedFilters.agencyId, siteFilterName, logout, toast])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    return subscribeTerminal(() => {
      void refresh()
    })
  }, [subscribeTerminal, refresh])

  const dash = kpi ?? {
    totalBillAmount: 0,
    totalCommissionPaid: 0,
    netReceivable: 0,
    totalSettled: 0,
    pending: 0,
    count: 0,
    direction: 'inward' as const,
    outstandingAmount: 0,
  }

  const activeFilterCount = [
    filters.from !== monthStartISO() ? filters.from : null,
    filters.to !== todayISO() ? filters.to : null,
    filters.agencyId,
    filters.siteId,
  ].filter(Boolean).length

  const onImportClick = () => {
    if (!canStartImport) {
      toast('An import is already running', 'warning')
      return
    }
    setImportOpen(true)
  }

  const openCreate = () => {
    setForm(emptyForm())
    setErrors({})
    setModalOpen(true)
  }

  const save = async () => {
    const payload = { ...form, billKind: 'purchase' as const }
    const e: Record<string, string> = {}
    if (!payload.date) e.date = 'Required'
    if (!payload.netAmount || payload.netAmount <= 0) e.netAmount = 'Net amount must be > 0'
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      await billsApi.createBill(apiFormToCreateBody(payload))
      toast('Bill created')
      setModalOpen(false)
      await refresh()
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await logout()
        return
      }
      if (err instanceof ApiError && err.status === 403) {
        toast('You do not have permission for this action', 'error')
        return
      }
      setErrors(fieldErrorsFromApi(err))
      toast(messageFromApi(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const columns: Column<AgencyBillGroup>[] = useMemo(() => [
    {
      key: 'party',
      header: 'Party',
      render: (row) => (
        <div>
          {row.agencyId ? (
            <button
              type="button"
              className="linkish"
              onClick={() => navigate(`/bills/inward/party/${row.agencyId}`)}
            >
              {row.agencyName || '—'}
            </button>
          ) : (
            <div className="cell-strong">{row.agencyName || '—'}</div>
          )}
          <div className="faint" style={{ fontSize: 11 }}>{row.count} bill{row.count === 1 ? '' : 's'}</div>
        </div>
      ),
    },
    { key: 'net', header: 'Net', align: 'right', render: (r) => formatCurrency(r.netAmount) },
    { key: 'total', header: 'Total (Inc. GST)', align: 'right', render: (r) => formatCurrency(r.totalAmount) },
    { key: 'commission', header: 'Commission', align: 'right', render: (r) => formatCurrency(r.commissionAmount) },
    { key: 'receivable', header: 'Receivable', align: 'right', render: (r) => formatCurrency(r.initialDueAmount) },
    { key: 'settled', header: 'Received', align: 'right', render: (r) => formatCurrency(r.settledAmount) },
    {
      key: 'remaining',
      header: 'Remaining',
      align: 'right',
      render: (r) => (
        <span className="amount-neg">
          {formatCurrency(r.remainingAmount)}
        </span>
      ),
    },
    {
      key: 'site',
      header: 'Site',
      render: (r) => <span className="cell-muted">{r.siteName || '—'}</span>,
    },
    {
      key: 'go',
      header: '',
      align: 'right',
      render: (r) => r.agencyId ? <ChevronRight size={16} className="cell-muted" /> : null,
    },
  ], [navigate])

  return (
    <div>
      <PageHeader
        title="Bill Register"
        desc="One row per party — click a party to view bills"
        actions={
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {canImport(user) && (
              <Link to="/bills/imports" className="btn">
                <History size={16} /> Import history
              </Link>
            )}
            {canRunImport && (
              <button
                type="button"
                className="btn"
                onClick={onImportClick}
                disabled={!canStartImport}
                title={hasActiveJob ? 'Import already running' : undefined}
              >
                <FileUp size={16} /> Excel Import
              </button>
            )}
            {canWrite && (
              <button type="button" className="btn btn--primary" onClick={openCreate}>
                <Plus size={16} /> New Bill
              </button>
            )}
          </div>
        }
      />

      <CollapsibleFilterPanel activeFilterCount={activeFilterCount}>
        <div className="filters">
          <Field label="From date">
            <input
              className="input"
              type="date"
              value={filters.from}
              onChange={(e) => setFilters({ ...filters, ...patchDateRange(filters, { from: e.target.value }) })}
            />
          </Field>
          <Field label="To date">
            <input
              className="input"
              type="date"
              value={filters.to}
              onChange={(e) => setFilters({ ...filters, ...patchDateRange(filters, { to: e.target.value }) })}
            />
          </Field>
          <Field label="Party">
            <SearchSelect
              options={toOptions(lookups.agencies, { selectedId: filters.agencyId })}
              value={filters.agencyId}
              onChange={(v) => setFilters({ ...filters, agencyId: v })}
              placeholder="All parties"
            />
          </Field>
          <Field label="Site">
            <SearchSelect
              options={toOptions(lookups.sites, { selectedId: filters.siteId })}
              value={filters.siteId}
              onChange={(v) => setFilters({ ...filters, siteId: v })}
              placeholder="All sites"
            />
          </Field>
          <div style={{ display: 'flex', alignItems: 'end' }}>
            {activeFilterCount > 0 && (
              <button className="btn btn--block" onClick={() => setFilters(emptyFilters())}>
                Clear filters
              </button>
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
          <div className="kpi__foot">Without GST · {dash.count} bill{dash.count === 1 ? '' : 's'}</div>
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
              <div className="kpi__label">Net Receivable</div>
              <div className="kpi__value"><CountUp value={dash.netReceivable} format={formatCurrency} /></div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--lime)' }}><ArrowDownLeft size={20} /></div>
          </div>
          <div className="kpi__foot">Bill − Commission</div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Total Amount Received</div>
              <div className="kpi__value"><CountUp value={dash.totalSettled} format={formatCurrency} /></div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--green)' }}><HandCoins size={20} /></div>
          </div>
          <div className="kpi__foot">Cash receipts</div>
        </div>
        <div className="kpi">
          <div className="kpi__top">
            <div>
              <div className="kpi__label">Total Receivable Pending</div>
              <div className="kpi__value"><CountUp value={dash.pending} format={formatCurrency} /></div>
            </div>
            <div className="kpi__icon" style={{ background: 'var(--red)' }}><Clock size={20} /></div>
          </div>
          <div className="kpi__foot">Net − Received + TDS</div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={items}
        rowKey={(r) => r.agencyId ?? `unknown-${r.agencyName}`}
        emptyTitle="No parties"
        emptyDesc="Import bills or create a bill to start tracking."
        loading={loading}
      />

      {canRunImport && (
        <BillImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      )}

      <Modal
        open={modalOpen}
        title="New Bill"
        subtitle="Bill Register — Receivable"
        size="lg"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={saving}>
              {saving ? 'Saving…' : 'Create bill'}
            </button>
          </>
        }
      >
        <BillForm
          apiMode
          direction="inward"
          value={form}
          errors={errors}
          lookups={lookups}
          onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
        />
      </Modal>

    </div>
  )
}
