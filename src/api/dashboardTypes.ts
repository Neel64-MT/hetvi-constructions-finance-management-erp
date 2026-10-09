/** Response `data` from GET /dashboard/summary (and /dashboard/cards alias). */
export interface DashboardSummary {
  totalBankBalance: number
  bankAccountCount: number
  totalCashBalance: number
  cashEntryCount: number
  openBillReceivable: number
  openReceivableCount: number
}

export interface DashboardReportLine {
  id?: string
  name: string
  value: number
  siteId?: string
  categoryId?: string
}

export interface DashboardReportSection {
  title: string
  lines: DashboardReportLine[]
  total: number
}

export interface DashboardPnl {
  incomeBySite: DashboardReportLine[]
  expenseBySite: DashboardReportLine[]
  totalIncome: number
  totalExpense: number
  profit: number
}

export interface DashboardBalanceSheet {
  capital: DashboardReportSection
  bankLoans: DashboardReportSection
  partyLoans: DashboardReportSection
  profit: number
  totalLiabilities: number
  fixedAssets: DashboardReportSection
  balances: DashboardReportSection
  loansGiven: DashboardReportSection
  secondaryAssets: DashboardReportSection
  totalAssets: number
  balanced: boolean
  difference: number
}

export const PNL_UNASSIGNED_SITE_ID = '__pnl_unassigned_site__'
export const PNL_MISCELLANEOUS_ID = '__pnl_miscellaneous__'
