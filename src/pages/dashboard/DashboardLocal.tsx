import { useMemo, useState } from 'react'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { Link } from 'react-router-dom'
import {
  Landmark, Wallet, ArrowDownLeft, ChevronRight, ArrowLeft, RefreshCw,
} from 'lucide-react'
import { useCollection, useLookups, useSettings } from '../../data/hooks'
import { reloadFromStorage } from '../../data/store'
import { PageHeader, Field } from '../../components/ui'
import CountUp from '../../components/CountUp'
import BalanceSheet from '../../components/BalanceSheet'
import { useToast } from '../../components/Toast'
import { formatCurrency, financialYearStartISO, financialYearEndISO, todayISO } from '../../lib/format'
import { bankBalance, balanceAsOf, openBillTotal, pnlBySiteAndCategory, pnlForSite, buildBalanceSheet } from '../../lib/calc'
import { nameMap } from '../../lib/refs'
import { PnlSheet } from './dashboardPnl'

type ReportTab = 'pnl' | 'balance-sheet'

export default function DashboardLocal() {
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
  const [pnlFrom, setPnlFrom] = useState(() => financialYearStartISO())
  const [pnlTo, setPnlTo] = useState(() => financialYearEndISO())
  const [pnlSiteId, setPnlSiteId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshAnimationKey, setRefreshAnimationKey] = useState(0)

  const pnlRange = useMemo(() => ({ from: pnlFrom, to: pnlTo }), [pnlFrom, pnlTo])
  const debouncedPnlRange = useDebouncedValue(pnlRange)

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
  // Same rule as Manage Cash "Total Balance" (closing as of today — default To date).
  const totalCash = balanceAsOf(cashEntries, settings.openingCashBalance, todayISO())
  const receivable = openBillTotal(bills, 'inward')

  const expenseCategoryNames = useMemo(
    () => ({
      ...nameMap(lookups.expenseCategories),
      ...nameMap(lookups.categories),
    }),
    [lookups.expenseCategories, lookups.categories],
  )
  const incomeCategoryNames = useMemo(
    () => nameMap(lookups.categories),
    [lookups.categories],
  )

  const pnl = useMemo(
    () => pnlBySiteAndCategory(
      bankEntries,
      cashEntries,
      lookups.sites,
      expenseCategoryNames,
      debouncedPnlRange.from,
      debouncedPnlRange.to,
      bills,
      { ...expenseCategoryNames, ...incomeCategoryNames },
      lookups.secondarySites,
    ),
    [bankEntries, cashEntries, lookups.sites, lookups.secondarySites, expenseCategoryNames, incomeCategoryNames, debouncedPnlRange.from, debouncedPnlRange.to, bills],
  )

  const sitePnl = useMemo(
    () => (pnlSiteId
      ? pnlForSite(
        pnlSiteId,
        bankEntries,
        cashEntries,
        expenseCategoryNames,
        incomeCategoryNames,
        debouncedPnlRange.from,
        debouncedPnlRange.to,
        bills,
        lookups.sites,
        lookups.secondarySites,
      )
      : null),
    [pnlSiteId, bankEntries, cashEntries, expenseCategoryNames, incomeCategoryNames, debouncedPnlRange.from, debouncedPnlRange.to, bills, lookups.sites, lookups.secondarySites],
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
      from: debouncedPnlRange.from,
      to: debouncedPnlRange.to,
      bills,
      incomeCategoryNames,
      secondarySites: lookups.secondarySites,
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
      lookups.secondarySites,
      lookups.investors,
      lookups.vendors,
      debouncedPnlRange.from,
      debouncedPnlRange.to,
      bills,
      incomeCategoryNames,
    ],
  )

  const kpis = [
    { label: 'Total Bank Balance', num: totalBank, icon: <Landmark size={20} />, color: 'var(--orange)', to: '/bank', foot: `${banks.length} accounts` },
    { label: 'Total Cash Balance', num: totalCash, icon: <Wallet size={20} />, color: 'var(--lime)', to: '/cash', foot: `${cashEntries.length} entries` },
    { label: 'Open Bill Receivable', num: receivable, icon: <ArrowDownLeft size={20} />, color: 'var(--blue)', to: '/bills/inward', foot: `${bills.filter((b) => b.direction === 'inward' && b.status !== 'closed').length} open` },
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

      <div className="card" style={{ marginTop: 14 }}>
        {reportTab === 'pnl' && pnlSiteId ? (
          <div className="pnl-back-wrap">
            <button type="button" className="btn btn--ghost" onClick={() => setPnlSiteId(null)}>
              <ArrowLeft size={14} /> Back to Profit & Loss
            </button>
          </div>
        ) : null}
        <div className="card__head card__head--report">
          <div className="card__head-main">
            <div className="report-tabs" role="tablist" aria-label="Dashboard reports">
              <button
                type="button"
                role="tab"
                aria-selected={reportTab === 'pnl'}
                className={`btn${reportTab === 'pnl' ? '' : ' btn--ghost'}`}
                onClick={() => setReportTab('pnl')}
              >
                Profit & Loss
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={reportTab === 'balance-sheet'}
                className={`btn${reportTab === 'balance-sheet' ? '' : ' btn--ghost'}`}
                onClick={() => { setReportTab('balance-sheet'); setPnlSiteId(null) }}
              >
                Balance Sheet
              </button>
            </div>
            <div className="card__title" style={{ marginTop: 8 }}>
              {reportTab === 'balance-sheet'
                ? 'Balance Sheet'
                : pnlSiteName
                  ? pnlSiteName
                  : 'Profit & Loss'}
            </div>
            <div className="card__subtitle">
              {reportTab === 'balance-sheet'
                ? 'Liabilities and assets for the selected financial year'
                : pnlSiteName
                  ? `Expense and income by category — ${pnlSiteName} only`
                  : 'Expense and income by site'}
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
              from={debouncedPnlRange.from}
              to={debouncedPnlRange.to}
              data={balanceSheet}
            />
          ) : pnlSiteId && sitePnl ? (
            <PnlSheet
              from={debouncedPnlRange.from}
              to={debouncedPnlRange.to}
              expenseRows={sitePnl.expenseByCategory}
              incomeRows={sitePnl.incomeByCategory}
              totalExpense={sitePnl.totalExpense}
              totalIncome={sitePnl.totalIncome}
              profit={sitePnl.profit}
              nameColumnLabel="Category"
            />
          ) : (
            <PnlSheet
              from={debouncedPnlRange.from}
              to={debouncedPnlRange.to}
              expenseRows={pnl.expenseBySite}
              incomeRows={pnl.incomeBySite}
              totalExpense={pnl.totalExpense}
              totalIncome={pnl.totalIncome}
              profit={pnl.profit}
              nameColumnLabel="Site"
              onSiteRowClick={(siteId) => setPnlSiteId(siteId)}
            />
          )}
        </div>
      </div>
    </div>
  )
}
