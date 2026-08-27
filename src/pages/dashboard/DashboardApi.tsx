import { useEffect, useMemo, useState } from 'react'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { Link } from 'react-router-dom'
import {
  Landmark, Wallet, ArrowDownLeft, ChevronRight, ArrowLeft, RefreshCw,
} from 'lucide-react'
import { useLookups } from '../../data/hooks'
import { PageHeader, Field } from '../../components/ui'
import CountUp from '../../components/CountUp'
import BalanceSheet from '../../components/BalanceSheet'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useSyncPageLoading } from '../../context/PageLoadingContext'
import { formatCurrency, financialYearStartISO, financialYearEndISO } from '../../lib/format'
import { PNL_UNASSIGNED_SITE_ID } from '../../api/dashboardTypes'
import { PnlSheet } from './dashboardPnl'
import { useServerDashboard } from './useServerDashboard'
import { useServerDashboardReports } from './useServerDashboardReports'

type ReportTab = 'pnl' | 'balance-sheet'

export default function DashboardApi() {
  const lookups = useLookups()
  const { toast } = useToast()
  const { logout } = useAuth()
  const dashboard = useServerDashboard()

  const [reportTab, setReportTab] = useState<ReportTab>('pnl')
  const [pnlFrom, setPnlFrom] = useState(() => financialYearStartISO())
  const [pnlTo, setPnlTo] = useState(() => financialYearEndISO())
  const [pnlSiteId, setPnlSiteId] = useState<string | null>(null)
  const [refreshAnimationKey, setRefreshAnimationKey] = useState(0)

  const pnlRange = useMemo(() => ({ from: pnlFrom, to: pnlTo }), [pnlFrom, pnlTo])
  const debouncedPnlRange = useDebouncedValue(pnlRange)

  const reports = useServerDashboardReports(debouncedPnlRange.from, debouncedPnlRange.to, pnlSiteId)
  useSyncPageLoading(dashboard.loading || reports.loading)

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

  useEffect(() => {
    if (!reports.error) return
    void handleAuthError(reports.error)
  }, [reports.error])

  const refreshDashboard = async () => {
    if (dashboard.loading || reports.loading) return
    setPnlFrom(financialYearStartISO())
    setPnlTo(financialYearEndISO())
    setPnlSiteId(null)
    try {
      await Promise.all([dashboard.refresh(), reports.refresh()])
      setRefreshAnimationKey((key) => key + 1)
      toast('Dashboard data refreshed')
    } catch (e) {
      await handleAuthError(e)
    }
  }

  const { summary } = dashboard
  const { pnl, sitePnl: sitePnlData, balanceSheet } = reports

  const pnlSiteName = pnlSiteId
    ? (lookups.sites.find((s) => s.id === pnlSiteId)?.name
      ?? (pnlSiteId === PNL_UNASSIGNED_SITE_ID ? 'Unassigned' : 'Site'))
    : null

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
            disabled={dashboard.loading || reports.loading}
            title="Refresh dashboard data"
          >
            <RefreshCw size={16} className={dashboard.loading || reports.loading ? 'spin' : undefined} />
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
          ) : pnlSiteId && sitePnlData ? (
            <PnlSheet
              from={debouncedPnlRange.from}
              to={debouncedPnlRange.to}
              expenseRows={sitePnlData.expenseByCategory}
              incomeRows={sitePnlData.incomeByCategory}
              totalExpense={sitePnlData.totalExpense}
              totalIncome={sitePnlData.totalIncome}
              profit={sitePnlData.profit}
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
