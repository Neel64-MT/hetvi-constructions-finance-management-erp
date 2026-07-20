import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import {
  Landmark, Wallet, ArrowDownLeft, ArrowUpRight, TrendingUp, MapPin, ChevronRight, ArrowLeft, RefreshCw,
} from 'lucide-react'
import { useCollection, useLookups, useSettings } from '../data/hooks'
import { reloadFromStorage } from '../data/store'
import { PageHeader, Field } from '../components/ui'
import CountUp from '../components/CountUp'
import BalanceSheet from '../components/BalanceSheet'
import { useToast } from '../components/Toast'
import { formatCurrency, formatNumber, formatPnlDateShort, financialYearStartISO, financialYearEndISO } from '../lib/format'
import { bankBalance, cashBalance, openBillTotal, pnlBySiteAndCategory, pnlForSite, buildBalanceSheet } from '../lib/calc'
import { nameMap, nameFrom } from '../lib/refs'
import { extendedReportsEnabled } from '../config/features'

const CHART_COLORS = ['#f97316', '#ef4444', '#eab308', '#84cc16', '#3b82f6', '#8b5cf6', '#f59e0b', '#16a34a']

/** Set true to show trend / category / bank / district chart cards. */
const SHOW_DASHBOARD_CHARTS = false

type ReportTab = 'pnl' | 'balance-sheet'

export default function Dashboard() {
  const extendedReports = extendedReportsEnabled()
  const banks = useCollection('banks')
  const bankEntries = useCollection('bankEntries')
  const cashEntries = useCollection('cashEntries')
  const bills = useCollection('bills')
  const investors = useCollection('investors')
  const investments = useCollection('investments')
  const investmentTransactions = useCollection('investmentTransactions')
  const loans = useCollection('loans')
  const lookups = useLookups()
  const settings = useSettings()
  const { toast } = useToast()

  const [reportTab, setReportTab] = useState<ReportTab>('pnl')
  const [pnlFrom, setPnlFrom] = useState(financialYearStartISO)
  const [pnlTo, setPnlTo] = useState(financialYearEndISO)
  const [pnlSiteId, setPnlSiteId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshAnimationKey, setRefreshAnimationKey] = useState(0)

  const refreshDashboard = () => {
    if (refreshing) return
    setRefreshing(true)
    reloadFromStorage()
    setPnlFrom(financialYearStartISO())
    setPnlTo(financialYearEndISO())
    setPnlSiteId(null)
    // Remount KPI counters so unchanged values animate again after refresh.
    setRefreshAnimationKey((key) => key + 1)
    toast('Dashboard data refreshed')
    window.setTimeout(() => setRefreshing(false), 400)
  }

  const totalBank = banks.reduce((s, b) => s + bankBalance(b, bankEntries), 0)
  const totalCash = cashBalance(settings.openingCashBalance, cashEntries)
  const receivable = openBillTotal(bills, 'inward')
  const payable = openBillTotal(bills, 'outward')

  // Expense by category (bank + cash debits, expense flow)
  const expenseByCategory = useMemo(() => {
    if (!SHOW_DASHBOARD_CHARTS) return [] as Array<{ name: string; value: number }>
    const expMap = nameMap(lookups.expenseCategories)
    const totals: Record<string, number> = {}
    const add = (catId: string | null | undefined, amt: number) => {
      const name = nameFrom(expMap, catId)
      if (name === '—') return
      totals[name] = (totals[name] ?? 0) + amt
    }
    bankEntries.filter((e) => e.flowType === 'expense' && e.entryType === 'debit').forEach((e) => add(e.categoryId, e.amount))
    cashEntries.filter((e) => e.flowType === 'expense' && e.entryType === 'debit').forEach((e) => add(e.categoryId, e.amount))
    return Object.entries(totals).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  }, [bankEntries, cashEntries, lookups.expenseCategories])

  // Bank-wise balance
  const bankBalances = useMemo(
    () => (SHOW_DASHBOARD_CHARTS
      ? banks.map((b) => ({ name: b.name.split(' ')[0], full: b.name, value: bankBalance(b, bankEntries) }))
      : []),
    [banks, bankEntries],
  )

  // Monthly credit/debit trend (bank + cash combined)
  const trend = useMemo(() => {
    if (!SHOW_DASHBOARD_CHARTS) return [] as Array<{ month: string; credit: number; debit: number; label: string }>
    const buckets: Record<string, { month: string; credit: number; debit: number }> = {}
    const monthKey = (d: string) => (d ?? '').slice(0, 7)
    const push = (date: string, type: string, amount: number) => {
      const k = monthKey(date)
      if (!k) return
      if (!buckets[k]) buckets[k] = { month: k, credit: 0, debit: 0 }
      if (type === 'credit') buckets[k].credit += amount
      else buckets[k].debit += amount
    }
    bankEntries.forEach((e) => push(e.date, e.entryType, e.amount))
    cashEntries.forEach((e) => push(e.date, e.entryType, e.amount))
    return Object.values(buckets).sort((a, b) => (a.month < b.month ? -1 : 1))
      .map((b) => ({ ...b, label: fmtMonth(b.month) }))
  }, [bankEntries, cashEntries])

  // District summary (from sites on cash+bank entries)
  const districtSummary = useMemo(() => {
    if (!SHOW_DASHBOARD_CHARTS) return [] as Array<{ name: string; value: number }>
    const districtNames = nameMap(lookups.districts)
    const siteDistrict: Record<string, string> = {}
    lookups.sites.forEach((s) => {
      const d = s.district || 'Unassigned'
      siteDistrict[s.id] = districtNames[d] ?? d
    })
    const totals: Record<string, number> = {}
    const add = (siteId: string | null | undefined, amt: number) => {
      if (!siteId) return
      const d = siteDistrict[siteId] ?? 'Unassigned'
      totals[d] = (totals[d] ?? 0) + amt
    }
    bankEntries.forEach((e) => add(e.siteId, e.amount))
    cashEntries.forEach((e) => add(e.siteId, e.amount))
    return Object.entries(totals).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6)
  }, [bankEntries, cashEntries, lookups.sites])

  const pnl = useMemo(
    () => pnlBySiteAndCategory(
      bankEntries,
      cashEntries,
      lookups.sites,
      nameMap(lookups.expenseCategories),
      pnlFrom,
      pnlTo,
    ),
    [bankEntries, cashEntries, lookups.sites, lookups.expenseCategories, pnlFrom, pnlTo],
  )

  const sitePnl = useMemo(
    () => (pnlSiteId
      ? pnlForSite(
        pnlSiteId,
        bankEntries,
        cashEntries,
        nameMap(lookups.expenseCategories),
        nameMap(lookups.incomeCategories),
        pnlFrom,
        pnlTo,
      )
      : null),
    [pnlSiteId, bankEntries, cashEntries, lookups.expenseCategories, lookups.incomeCategories, pnlFrom, pnlTo],
  )

  const pnlSiteName = pnlSiteId
    ? (lookups.sites.find((s) => s.id === pnlSiteId)?.name ?? 'Site')
    : null

  const balanceSheet = useMemo(
    () => buildBalanceSheet({
      investors,
      investments,
      investmentTransactions,
      loans,
      banks,
      bankEntries,
      cashEntries,
      openingCash: settings.openingCashBalance,
      expenseCategoryNames: nameMap(lookups.expenseCategories),
      sites: lookups.sites,
      investorNames: nameMap(lookups.investors),
      bankNames: nameMap(banks),
      partyNames: nameMap(lookups.vendors),
      from: pnlFrom,
      to: pnlTo,
    }),
    [
      investors,
      investments,
      investmentTransactions,
      loans,
      banks,
      bankEntries,
      cashEntries,
      settings.openingCashBalance,
      lookups.expenseCategories,
      lookups.sites,
      lookups.investors,
      lookups.vendors,
      pnlFrom,
      pnlTo,
    ],
  )

  const kpis = [
    { label: 'Total Bank Balance', num: totalBank, icon: <Landmark size={20} />, color: 'var(--orange)', to: '/bank', foot: `${banks.length} accounts` },
    { label: 'Total Cash Balance', num: totalCash, icon: <Wallet size={20} />, color: 'var(--lime)', to: '/cash', foot: `${cashEntries.length} entries` },
    { label: 'Open Bill Receivable', num: receivable, icon: <ArrowDownLeft size={20} />, color: 'var(--blue)', to: '/bills/inward', foot: `${bills.filter((b) => b.direction === 'inward' && b.status !== 'closed').length} open` },
    { label: 'Open Bill Payable', num: payable, icon: <ArrowUpRight size={20} />, color: 'var(--violet)', to: '/bills/outward', foot: `${bills.filter((b) => b.direction === 'outward' && b.status !== 'closed').length} open` },
  ]

  return (
    <div>
      <PageHeader
        title="Financial Overview"
        actions={
          <button
            type="button"
            className="btn"
            onClick={refreshDashboard}
            disabled={refreshing}
            title="Refresh dashboard data"
          >
            <RefreshCw size={16} className={refreshing ? 'spin' : undefined} />
            Refresh
          </button>
        }
      />

      <div className="kpi-grid">
        {kpis.map((k) => (
          <Link to={k.to} className="kpi" key={k.label} style={{ textDecoration: 'none', cursor: 'pointer' }}>
            <div className="kpi__top">
              <div>
                <div className="kpi__label">{k.label}</div>
                <div className="kpi__value">
                  <CountUp
                    value={k.num}
                    format={formatCurrency}
                    replayKey={refreshAnimationKey}
                  />
                </div>
              </div>
              <div className="kpi__icon" style={{ background: k.color }}>{k.icon}</div>
            </div>
            <div className="kpi__foot row row--between"><span>{k.foot}</span><ChevronRight size={14} /></div>
          </Link>
        ))}
      </div>

      {SHOW_DASHBOARD_CHARTS && (
      <div className="dash-grid" style={{ marginBottom: 14 }}>
        {/* Monthly trend */}
        <div className="card">
          <div className="card__head">
            <div><div className="card__title">Income vs Expense Trend</div><div className="card__subtitle">Monthly, bank + cash combined</div></div>
            <span className="chip"><TrendingUp size={14} /> Movement</span>
          </div>
          <div className="card__body">
            {trend.length === 0 ? <Placeholder /> : (
              <ResponsiveContainer width="100%" height={260} debounce={150}>
                <LineChart data={trend} margin={{ top: 6, right: 10, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#9aa1af' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#9aa1af' }} axisLine={false} tickLine={false} tickFormatter={compact} />
                  <Tooltip formatter={(v: number) => formatCurrency(v)} contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="credit" name="Income" stroke="#16a34a" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="debit" name="Expense" stroke="#ef4444" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Expense by category */}
        <div className="card">
          <div className="card__head"><div><div className="card__title">Expense by Category</div><div className="card__subtitle">All debit expenses</div></div></div>
          <div className="card__body">
            {expenseByCategory.length === 0 ? <Placeholder /> : (
              <ResponsiveContainer width="100%" height={260} debounce={150}>
                <PieChart>
                  <Pie data={expenseByCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={95} paddingAngle={2}>
                    {expenseByCategory.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => formatCurrency(v)} contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
      )}

      {SHOW_DASHBOARD_CHARTS && (
      <div className="dash-grid">
        {/* Bank-wise balance */}
        <div className="card">
          <div className="card__head"><div><div className="card__title">Bank-wise Balance</div><div className="card__subtitle">Opening ± movements</div></div></div>
          <div className="card__body">
            {bankBalances.length === 0 ? <Placeholder /> : (
              <ResponsiveContainer width="100%" height={250} debounce={150}>
                <BarChart data={bankBalances} margin={{ top: 6, right: 10, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef1f6" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9aa1af' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#9aa1af' }} axisLine={false} tickLine={false} tickFormatter={compact} />
                  <Tooltip formatter={(v: number) => formatCurrency(v)} labelFormatter={(_, p) => (p?.[0]?.payload?.full ?? '')} contentStyle={tooltipStyle} cursor={{ fill: 'rgba(249,115,22,0.06)' }} />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                    {bankBalances.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* District summary (replaces the reference map card with real data) */}
        <div className="card">
          <div className="card__head">
            <div><div className="card__title">Activity by District</div><div className="card__subtitle">Total transaction value</div></div>
            <span className="chip"><MapPin size={14} /> {lookups.sites.length} sites</span>
          </div>
          <div className="card__body card__body--tight" style={{ padding: '14px 20px' }}>
            {districtSummary.length === 0 ? <Placeholder /> : (
              <div className="stack" style={{ gap: 12 }}>
                {districtSummary.map((d, i) => {
                  const max = districtSummary[0].value || 1
                  return (
                    <div key={d.name}>
                      <div className="row row--between" style={{ fontSize: 13, marginBottom: 5 }}>
                        <span className="cell-strong">{d.name}</span>
                        <span className="mono">{formatCurrency(d.value)}</span>
                      </div>
                      <div style={{ height: 8, background: 'var(--surface-3)', borderRadius: 99, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${(d.value / max) * 100}%`, background: CHART_COLORS[i % CHART_COLORS.length], borderRadius: 99 }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {extendedReports ? (
      <div className="card" style={{ marginTop: 14 }}>
        {reportTab === 'pnl' && pnlSiteId ? (
          <div className="pnl-back-wrap">
            <button type="button" className="pnl-back-link" onClick={() => setPnlSiteId(null)}>
              <ArrowLeft size={14} /> Back to Profit & Loss
            </button>
          </div>
        ) : null}
        <div className="card__head card__head--report">
          <div className="card__head-main">
            <div className="report-tabs">
              <button
                type="button"
                className={`report-tab${reportTab === 'pnl' ? ' report-tab--active' : ''}`}
                onClick={() => setReportTab('pnl')}
              >
                Profit & Loss
              </button>
              <button
                type="button"
                className={`report-tab${reportTab === 'balance-sheet' ? ' report-tab--active' : ''}`}
                onClick={() => { setReportTab('balance-sheet'); setPnlSiteId(null) }}
              >
                Balance Sheet
              </button>
            </div>
            <div className="card__title" style={{ marginTop: 8 }}>
              {reportTab === 'balance-sheet'
                ? 'Balance Sheet'
                : pnlSiteName
                  ? `${pnlSiteName} Income`
                  : 'Profit & Loss'}
            </div>
            <div className="card__subtitle">
              {reportTab === 'balance-sheet'
                ? 'Liabilities and assets for the selected financial year'
                : pnlSiteName
                  ? `Expense and income by category — ${pnlSiteName} only`
                  : 'Expense by category, income by site'}
            </div>
          </div>
          <div className="card__head-filters">
            <Field label="From date">
              <input className="input" type="date" value={pnlFrom} onChange={(e) => setPnlFrom(e.target.value)} />
            </Field>
            <Field label="To date">
              <input className="input" type="date" value={pnlTo} onChange={(e) => setPnlTo(e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="card__body card__body--tight" style={{ padding: 0 }}>
          {reportTab === 'balance-sheet' ? (
            <BalanceSheet
              from={pnlFrom}
              to={pnlTo}
              data={balanceSheet}
            />
          ) : pnlSiteId && sitePnl ? (
            <PnlSheet
              from={pnlFrom}
              to={pnlTo}
              expenseRows={sitePnl.expenseByCategory}
              incomeRows={sitePnl.incomeByCategory}
              totalExpense={sitePnl.totalExpense}
              totalIncome={sitePnl.totalIncome}
              profit={sitePnl.profit}
            />
          ) : (
            <PnlSheet
              from={pnlFrom}
              to={pnlTo}
              expenseRows={pnl.expenseByCategory}
              incomeRows={pnl.incomeBySite.map((r) => ({
                siteId: r.siteId,
                name: r.name.endsWith(' Income') ? r.name : `${r.name} Income`,
                value: r.value,
              }))}
              totalExpense={pnl.totalExpense}
              totalIncome={pnl.totalIncome}
              profit={pnl.profit}
              onIncomeRowClick={(siteId) => setPnlSiteId(siteId)}
            />
          )}
        </div>
      </div>
      ) : null}
    </div>
  )
}

type PnlIncomeRow = { name: string; value: number; siteId?: string; categoryId?: string }

function PnlSheet({
  from,
  to,
  expenseRows,
  incomeRows,
  totalExpense,
  totalIncome,
  profit,
  onIncomeRowClick,
}: {
  from: string
  to: string
  expenseRows: PnlIncomeRow[]
  incomeRows: PnlIncomeRow[]
  totalExpense: number
  totalIncome: number
  profit: number
  onIncomeRowClick?: (siteId: string) => void
}) {
  return (
    <div className="pnl-sheet">
      <div className="pnl-sheet__range">
        {formatPnlDateShort(from)} to {formatPnlDateShort(to)}
      </div>
      <div className="pnl-sheet__grid">
        <PnlPanel
          title="Expense"
          total={totalExpense}
          rows={expenseRows}
          emptyLabel="No expense in this period."
        />
        <PnlPanel
          title="Income"
          total={totalIncome}
          rows={incomeRows}
          emptyLabel="No income in this period."
          onRowClick={onIncomeRowClick
            ? (row) => { if (row.siteId) onIncomeRowClick(row.siteId) }
            : undefined}
        />
      </div>
      <div className="pnl-sheet__profit">
        <span>Profit</span>
        <span className="mono">{formatNumber(profit)}</span>
      </div>
    </div>
  )
}

function PnlPanel({
  title,
  total,
  rows,
  emptyLabel,
  onRowClick,
}: {
  title: string
  total: number
  rows: PnlIncomeRow[]
  emptyLabel: string
  onRowClick?: (row: PnlIncomeRow) => void
}) {
  return (
    <div className="pnl-sheet__panel">
      <div className="pnl-sheet__panel-head">
        <span>{title}</span>
        <span className="mono">{formatNumber(total)}</span>
      </div>
      <div className="pnl-sheet__panel-body">
        {rows.length === 0 ? (
          <div className="pnl-sheet__empty">{emptyLabel}</div>
        ) : (
          rows.map((row) => (
            <div
              key={row.siteId ?? row.categoryId ?? row.name}
              className={`pnl-sheet__row${onRowClick && row.siteId ? ' pnl-sheet__row--clickable' : ''}`}
              role={onRowClick && row.siteId ? 'button' : undefined}
              tabIndex={onRowClick && row.siteId ? 0 : undefined}
              onClick={onRowClick && row.siteId ? () => onRowClick(row) : undefined}
              onKeyDown={onRowClick && row.siteId ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRowClick(row) }
              } : undefined}
            >
              <span className={onRowClick && row.siteId ? 'pnl-sheet__link' : undefined}>{row.name}</span>
              <span className="mono">{formatNumber(row.value)}</span>
            </div>
          ))
        )}
      </div>
      <div className="pnl-sheet__panel-foot">
        <span>Total</span>
        <span className="mono">{formatNumber(total)}</span>
      </div>
    </div>
  )
}

const tooltipStyle = { borderRadius: 12, border: '1px solid #e6e9f0', boxShadow: '0 8px 24px rgba(24,30,55,0.12)', fontSize: 12 }

function compact(v: number): string {
  if (Math.abs(v) >= 1e7) return '₹' + (v / 1e7).toFixed(1) + 'Cr'
  if (Math.abs(v) >= 1e5) return '₹' + (v / 1e5).toFixed(1) + 'L'
  if (Math.abs(v) >= 1e3) return '₹' + (v / 1e3).toFixed(0) + 'K'
  return '₹' + v
}

function fmtMonth(key: string): string {
  const [y, m] = key.split('-')
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${months[Number(m) - 1] ?? m} ${y?.slice(2)}`
}

function Placeholder() {
  return <div className="empty-state" style={{ padding: '40px 10px' }}><div className="empty-state__desc">No data yet — post some entries.</div></div>
}
