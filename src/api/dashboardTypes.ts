/** Response `data` from GET /dashboard/summary (and /dashboard/cards alias). */
export interface DashboardSummary {
  totalBankBalance: number
  bankAccountCount: number
  totalCashBalance: number
  cashEntryCount: number
  openBillReceivable: number
  openReceivableCount: number
}
