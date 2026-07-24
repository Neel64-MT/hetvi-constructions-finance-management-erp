import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Landmark, Wallet, ArrowDownLeft, ChevronRight, ArrowLeft, RefreshCw,
} from 'lucide-react'
import { useCollection, useLookups, useSettings } from '../../data/hooks'
import { PageHeader, Field } from '../../components/ui'
import CountUp from '../../components/CountUp'
import BalanceSheet from '../../components/BalanceSheet'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useSyncPageLoading } from '../../context/PageLoadingContext'
import { formatCurrency, financialYearStartISO, financialYearEndISO } from '../../lib/format'
import { pnlBySiteAndCategory, pnlForSite, buildBalanceSheet } from '../../lib/calc'
import { nameMap } from '../../lib/refs'
import { PnlSheet } from './dashboardPnl'
import { useServerDashboard } from './useServerDashboard'

type ReportTab = 'pnl' | 'balance-sheet'

export default function DashboardApi() {
  const banks = useCollection('banks')
  const bankEntries = useCollection('bankEntries')
  const cashEntries = useCollection('cashEntries')
  const investors = useCollection('investors')
  const investments = useCollection('investments')
  const investmentTransactions = useCollection('investmentTransactions')
  const loans = useCollection('loans')
  const lookups = useLookups()
  const settings = useSettings()
  const { toast } = useToast()
  const { logout } = useAuth()
  const dashboard = useServerDashboard()
  useSyncPageLoading(dashboard.loading)

  const [reportTab, setReportTab] = useState<ReportTab>('pnl')
  const [pnlFrom, setPnlFrom] = useState(financialYearStartISO)
  const [pnlTo, setPnlTo] = useState(financialYearEndISO)
  const [pnlSiteId, setPnlSiteId] = useState<string | null>(null)
  const [refreshAnimationKey, setRefreshAnimationKey] = useState(0)

  const handleAuthError = async (e: unknown) => {
    const { message, status } = dashboard.parseApiError(e)
    if (status === 401) {
      await logout()
      return
    }
    if (status === 403) {
      toast('You do not have permission to view the dashboard', 'error')
      return
    }
    toast(message, 'error')
  }

  useEffect(() => {
    void dashboard.refresh().catch((e) => {
      void handleAuthError(e)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial summary load
  }, [dashboard.refresh])

  const refreshDashboard = async () => {
    if (dashboard.loading) return
    setPnlFrom(financialYearStartISO())
    setPnlTo(financialYearEndISO())
    setPnlSiteId(null)
    try {
      await dashboard.refresh()
      setRefreshAnimationKey((key) => key + 1)
      toast('Dashboard data refreshed')
    } catch (e) {
      await handleAuthError(e)
    }
  }

  const { summary } = dashboard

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
    {
      label: 'Total Bank Balance',
      num: summary.totalBankBalance,
      icon: <Landmark size={20} />,
      color: 'var(--orange)',
      to: '/bank',
      foot: `${summary.bankAccountCount} accounts`,
    },
    {
      label: 'Total Cash Balance',
      num: summary.totalCashBalance,
      icon: <Wallet size={20} />,
      color: 'var(--lime)',
      to: '/cash',
      foot: `${summary.cashEntryCount} entries`,
    },
    {
      label: 'Open Bill Receivable',
      num: summary.openBillReceivable,
      icon: <ArrowDownLeft size={20} />,
      color: 'var(--blue)',
      to: '/bills/inward',
      foot: `${summary.openReceivableCount} open`,
    },
  ]

  return (
    <div>
      <PageHeader
        title="Financial Overview"
        actions={
          <button
            type="button"
            className="btn"
            onClick={() => { void refreshDashboard() }}
            disabled={dashboard.loading}
            title="Refresh dashboard data"
          >
            <RefreshCw size={16} className={dashboard.loading ? 'spin' : undefined} />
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
              expenseRows={pnl.expenseBySite.map((r) => ({
                siteId: r.siteId,
                name: r.name.endsWith(' Income') ? r.name : `${r.name} Income`,
                value: r.value,
              }))}
              incomeRows={pnl.incomeBySite.map((r) => ({
                siteId: r.siteId,
                name: r.name.endsWith(' Income') ? r.name : `${r.name} Income`,
                value: r.value,
              }))}
              totalExpense={pnl.totalExpense}
              totalIncome={pnl.totalIncome}
              profit={pnl.profit}
              onSiteRowClick={(siteId) => setPnlSiteId(siteId)}
            />
          )}
        </div>
      </div>
    </div>
  )
}
