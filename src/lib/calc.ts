import type {
  Bank, BankEntry, Bill, BillSettlement, BillStatus, CashEntry, EntryType,
} from '../types'

// ============================================================================
// Business calculations — bill math (Section 7) and register balances (5 & 6).
// ============================================================================

export interface BillMath {
  gstAmount: number
  totalAmount: number
  commissionAmount: number
  tdsAmount: number
  initialDueAmount: number // Receivable (inward) / Payable (outward)
}

/**
 * Bill calculation rules:
 *  - Net base: commission first, then GST and TDS on net − commission.
 *  - Total base: GST on net, commission on total, TDS on net.
 *  - Total = net + calculated GST.
 *  - Receivable = Total − commission − TDS.
 */
export function computeBill(input: {
  netAmount: number
  gstPercent: number
  commissionPercent: number
  tdsPercent: number
  commissionBase?: 'net' | 'total'
}): BillMath {
  const net = round2(input.netAmount || 0)
  const commissionBase = input.commissionBase === 'net' ? 'net' : 'total'
  const commissionRate = input.commissionPercent || 0
  const gstRate = input.gstPercent || 0
  const netCommission = round2((net * commissionRate) / 100)
  const afterCommission = commissionBase === 'net' ? round2(net - netCommission) : net
  const gstAmount = round2((afterCommission * gstRate) / 100)
  const totalAmount = round2(net + gstAmount)
  const commissionAmount = commissionBase === 'net'
    ? netCommission
    : round2((totalAmount * commissionRate) / 100)
  const tdsBase = commissionBase === 'net' ? afterCommission : net
  const tdsAmount = round2((tdsBase * (input.tdsPercent || 0)) / 100)
  const initialDueAmount = round2(totalAmount - commissionAmount - tdsAmount)
  return { gstAmount, totalAmount, commissionAmount, tdsAmount, initialDueAmount }
}

/** Base amount that commission % is applied on (net or total = net + GST). */
export function commissionBaseAmount(
  netAmount: number,
  gstPercent: number,
  commissionBase: 'net' | 'total' = 'total',
): number {
  const net = round2(netAmount || 0)
  if (commissionBase === 'net') return net
  const gstAmount = round2((net * (gstPercent || 0)) / 100)
  return round2(net + gstAmount)
}

/**
 * Convert a commission amount into % of the active commission base.
 * Kept at 4 decimals (the precision percents are stored with) so that turning the
 * % back into an amount lands on the amount that was entered — rounding to 2 here
 * made e.g. 10 on a base of 1,110 come back as 9.99.
 */
export function commissionPercentFromAmount(
  commissionAmount: number,
  netAmount: number,
  gstPercent: number,
  commissionBase: 'net' | 'total' = 'total',
): number {
  const base = commissionBaseAmount(netAmount, gstPercent, commissionBase)
  if (base <= 0) return 0
  return round4(((commissionAmount || 0) / base) * 100)
}

export function billStatusFor(initialDue: number, remaining: number): BillStatus {
  if (remaining <= 0.0001) return 'closed'
  if (remaining >= initialDue - 0.0001) return 'open'
  return 'partial'
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

/** Percent precision: matches Decimal(8, 4) on the bill percent columns. */
export function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000
}

// ---- Register balances -----------------------------------------------------

export function signedAmount(entryType: 'credit' | 'debit', amount: number): number {
  return entryType === 'credit' ? amount : -amount
}

/** Current balance for one bank = opening + credits − debits. */
export function bankBalance(bank: Bank, entries: BankEntry[]): number {
  const movement = entries
    .filter((e) => e.paymentMode === 'bank' && e.bankId === bank.id)
    .reduce((sum, e) => sum + signedAmount(e.entryType, e.amount), 0)
  return round2(bank.openingBalance + movement)
}

/** Total cash balance = opening cash + cash credits − cash debits. */
export function cashBalance(openingCash: number, entries: CashEntry[]): number {
  const movement = entries.reduce((sum, e) => sum + signedAmount(e.entryType, e.amount), 0)
  return round2(openingCash + movement)
}

/** Balance as of the start of a day = base opening + all movements strictly before that date. */
export function openingBeforeDate(
  entries: Array<{ date: string; entryType: 'credit' | 'debit'; amount: number }>,
  baseOpening: number,
  beforeDate?: string | null,
): number {
  if (!beforeDate) return round2(baseOpening)
  let bal = baseOpening
  for (const e of entries) {
    if (e.date < beforeDate) bal += signedAmount(e.entryType, e.amount)
  }
  return round2(bal)
}

/**
 * Closing balance as of an inclusive end date.
 * If `asOfDate` is empty, includes all entries (current balance).
 */
export function balanceAsOf(
  entries: Array<{ date: string; entryType: 'credit' | 'debit'; amount: number }>,
  baseOpening: number,
  asOfDate?: string | null,
): number {
  let bal = baseOpening
  for (const e of entries) {
    if (!asOfDate || e.date <= asOfDate) bal += signedAmount(e.entryType, e.amount)
  }
  return round2(bal)
}

export interface RegisterTotals {
  totalIncome: number
  totalExpense: number
  totalBalance: number
  incomeCount: number
  expenseCount: number
}

/** Single-pass income / expense / balance over pre-filtered register entries.
 * Refund rows keep the notebook trail but net out of KPI amounts:
 * expense refunds reduce expense; income refunds reduce income.
 */
export function registerTotals(
  entries: Array<{
    id?: string
    entryType: 'credit' | 'debit'
    amount: number
    source?: string
    refundOfEntryId?: string | null
  }>,
  openingBalance = 0,
  /** Optional wider set used only to resolve refunds (e.g. outside the date filter). */
  refundLookupEntries?: Array<{
    amount: number
    source?: string
    refundOfEntryId?: string | null
  }>,
): RegisterTotals {
  const refundedByOriginalId = new Map<string, number>()
  for (const e of refundLookupEntries ?? entries) {
    if (e.source !== 'refund' && !e.refundOfEntryId) continue
    const originalId = e.refundOfEntryId
    if (!originalId) continue
    refundedByOriginalId.set(
      originalId,
      round2((refundedByOriginalId.get(originalId) ?? 0) + e.amount),
    )
  }

  let totalIncome = 0
  let totalExpense = 0
  let incomeCount = 0
  let expenseCount = 0
  for (const e of entries) {
    if (e.source === 'refund' || e.refundOfEntryId) continue
    const refunded = e.id ? (refundedByOriginalId.get(e.id) ?? 0) : 0
    const remaining = round2(e.amount - refunded)
    if (remaining <= 0.0001) continue
    if (e.entryType === 'credit') {
      totalIncome += remaining
      incomeCount += 1
    } else {
      totalExpense += remaining
      expenseCount += 1
    }
  }
  return {
    totalIncome: round2(totalIncome),
    totalExpense: round2(totalExpense),
    totalBalance: round2(openingBalance + totalIncome - totalExpense),
    incomeCount,
    expenseCount,
  }
}

/** Chronological running balance keyed by entry id. */
export function runningBalanceById<T extends {
  id: string
  date: string
  entryType: EntryType
  amount: number
}>(
  entries: T[],
  openingBalance: number,
): Record<string, number> {
  const chronological = entries.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const map: Record<string, number> = {}
  let bal = openingBalance
  for (const e of chronological) {
    bal += signedAmount(e.entryType, e.amount)
    map[e.id] = round2(bal)
  }
  return map
}

/**
 * Per-bank running balances for bank register rows.
 * Only paymentMode==='bank' entries contribute; cash-mode rows keep the bank's opening.
 */
export function bankRunningBalanceById(
  entries: BankEntry[],
  banks: Bank[],
): Record<string, number> {
  const openingByBank: Record<string, number> = {}
  for (const b of banks) openingByBank[b.id] = b.openingBalance

  const byBank: Record<string, BankEntry[]> = {}
  for (const e of entries) {
    if (e.paymentMode !== 'bank' || !e.bankId) continue
    ;(byBank[e.bankId] ??= []).push(e)
  }

  const map: Record<string, number> = {}
  for (const [bankId, list] of Object.entries(byBank)) {
    const opening = openingByBank[bankId] ?? 0
    Object.assign(map, runningBalanceById(list, opening))
  }

  // Cash-mode bank entries: show opening of linked bank (or 0)
  for (const e of entries) {
    if (map[e.id] !== undefined) continue
    map[e.id] = round2(e.bankId ? (openingByBank[e.bankId] ?? 0) : 0)
  }
  return map
}

/** Income amount for display, or null when not a credit. */
export function incomeAmount(entryType: EntryType, amount: number): number | null {
  return entryType === 'credit' ? amount : null
}

/** Expense amount for display, or null when not a debit. */
export function expenseAmount(entryType: EntryType, amount: number): number | null {
  return entryType === 'debit' ? amount : null
}

// ---- Bill dashboard aggregations -------------------------------------------

export interface BillDashboardTotals {
  totalBillAmount: number
  totalCommissionPaid: number
  netReceivable: number
  totalSettled: number
  pending: number
}

/**
 * Dashboard cards for Bill Inward / Outward.
 * Inward:
 *   Total Bill Amount = Σ net (ex-GST)
 *   Net Receivable    = bill − commission
 *   Pending           = netReceivable − settled + Σ tds
 * Outward:
 *   Total Bill Amount = Σ total (inc-GST)
 *   Payable           = Σ total − commission (inc-GST)
 *   Pending           = payable − settled
 */
export function billDashboardTotals(
  bills: Bill[],
  settlements: BillSettlement[],
  direction: 'inward' | 'outward',
): BillDashboardTotals {
  const settledByBill: Record<string, number> = {}
  for (const s of settlements) {
    settledByBill[s.billId] = (settledByBill[s.billId] ?? 0) + s.amount
  }

  let totalBillAmount = 0
  let totalNet = 0
  let totalWithGst = 0
  let totalCommissionPaid = 0
  let totalTds = 0
  let totalSettled = 0

  for (const b of bills) {
    if (b.direction !== direction) continue
    totalNet += b.netAmount
    totalWithGst += b.totalAmount ?? b.netAmount
    totalBillAmount += direction === 'outward' ? (b.totalAmount ?? b.netAmount) : b.netAmount
    totalCommissionPaid += b.commissionAmount ?? 0
    totalTds += b.tdsAmount ?? 0
    totalSettled += settledByBill[b.id] ?? 0
  }

  // Inward: net − commission; Outward Payable: total (inc-GST) − commission
  const netReceivable = direction === 'outward'
    ? round2(totalWithGst - totalCommissionPaid)
    : round2(totalNet - totalCommissionPaid)
  const pending = direction === 'inward'
    ? round2(netReceivable - totalSettled + totalTds)
    : round2(netReceivable - totalSettled)

  return {
    totalBillAmount: round2(totalBillAmount),
    totalCommissionPaid: round2(totalCommissionPaid),
    netReceivable,
    totalSettled: round2(totalSettled),
    pending,
  }
}

/** Open receivable/payable across bills of one direction. */
export function openBillTotal(bills: Bill[], direction: 'inward' | 'outward'): number {
  return round2(
    bills
      .filter((b) => b.direction === direction && b.status !== 'closed')
      .reduce((sum, b) => sum + b.remainingAmount, 0),
  )
}

// ---- P&L (Dashboard) -------------------------------------------------------

export const PNL_UNCATEGORIZED_INCOME_ID = '__pnl_uncategorized_income__'
export const PNL_UNCATEGORIZED_EXPENSE_ID = '__pnl_uncategorized_expense__'
export const PNL_UNASSIGNED_SITE_ID = '__pnl_unassigned_site__'
export const PNL_MISCELLANEOUS_ID = '__pnl_miscellaneous__'
export const PNL_UNCATEGORIZED_INCOME_NAME = 'Uncategorized Income'
export const PNL_UNCATEGORIZED_EXPENSE_NAME = 'Uncategorized Expense'
export const PNL_UNASSIGNED_SITE_NAME = 'Unassigned'
/** Bill commission + ledger commission category on site drill-down. */
export const PNL_MISCELLANEOUS_NAME = 'Miscellaneous Expense'
export const BS_INVESTMENT_PAYOUTS_TITLE = 'Investment Payouts'

export interface PnlNamedTotal {
  name: string
  value: number
  /** Present on site-wise rows for drill-down. */
  siteId?: string
  /** Stable key for category rows (site drill-down). */
  categoryId?: string
}

type PnlCategoryBucket = { id: string; name: string }

function resolveIncomeCategoryBucket(
  categoryId: string | null | undefined,
  incomeCategoryNames: Record<string, string>,
): PnlCategoryBucket {
  if (!categoryId) {
    return { id: PNL_UNCATEGORIZED_INCOME_ID, name: PNL_UNCATEGORIZED_INCOME_NAME }
  }
  const name = incomeCategoryNames[categoryId]
  if (!name) {
    return { id: PNL_UNCATEGORIZED_INCOME_ID, name: PNL_UNCATEGORIZED_INCOME_NAME }
  }
  return { id: categoryId, name }
}

function resolveExpenseCategoryBucket(
  categoryId: string | null | undefined,
  expenseCategoryNames: Record<string, string>,
): PnlCategoryBucket {
  if (!categoryId) {
    return { id: PNL_UNCATEGORIZED_EXPENSE_ID, name: PNL_UNCATEGORIZED_EXPENSE_NAME }
  }
  const name = expenseCategoryNames[categoryId]
  if (!name) {
    return { id: PNL_UNCATEGORIZED_EXPENSE_ID, name: PNL_UNCATEGORIZED_EXPENSE_NAME }
  }
  return { id: categoryId, name }
}

function addCategoryTotal(
  totals: Record<string, { name: string; value: number }>,
  bucket: PnlCategoryBucket,
  amount: number,
) {
  const row = totals[bucket.id] ?? { name: bucket.name, value: 0 }
  row.value += amount
  totals[bucket.id] = row
}

function categoryTotalsToRows(
  totals: Record<string, { name: string; value: number }>,
): PnlNamedTotal[] {
  const sortDesc = (a: PnlNamedTotal, b: PnlNamedTotal) => b.value - a.value
  return Object.entries(totals)
    .map(([categoryId, row]) => ({
      categoryId,
      name: row.name,
      value: round2(row.value),
    }))
    .filter((row) => row.value !== 0)
    .sort(sortDesc)
}

export interface PnlSummary {
  /** Income grouped by site (all sites listed; zero when no income). */
  incomeBySite: PnlNamedTotal[]
  /** Expense grouped by site (same labels/scope as income; zero rows omitted). */
  expenseBySite: PnlNamedTotal[]
  totalIncome: number
  totalExpense: number
  profit: number
}

/** Same shape as P&L summary — income rows are categories when filtered to one site. */
export type PnlSheetData = {
  incomeByCategory: PnlNamedTotal[]
  expenseByCategory: PnlNamedTotal[]
  totalIncome: number
  totalExpense: number
  profit: number
}

type PnlEntry = {
  date: string
  amount: number
  entryType: EntryType
  flowType: 'income' | 'expense'
  siteId?: string | null
  /** Secondary site — expense with this set is excluded; bill commission counts instead. */
  refSiteId?: string | null
  categoryId?: string | null
  /** loan / investment register posts are financing, not operating P&L. */
  source?: string | null
}

function isOperatingPnlEntry(e: PnlEntry): boolean {
  const source = e.source ?? 'manual'
  return source !== 'loan' && source !== 'investment'
}

type PnlSite = { id: string; name: string; status?: string }

/** Secondary site → parent main site for P&L commission rollup. */
type PnlSecondarySite = { name: string; siteId: string }

/** Minimal bill fields for attributing commission into site-wise P&L. */
type PnlBillCommission = {
  date: string
  commissionAmount: number
  siteId?: string | null
  siteName?: string | null
}

function isCommissionCategoryName(name: string | null | undefined): boolean {
  return (name ?? '').trim().toLowerCase() === 'commission'
}

function uniqueNormNameToId(rows: Array<{ name: string; id: string }>): Map<string, string> {
  const seen = new Map<string, { id: string; unique: boolean }>()
  for (const row of rows) {
    const key = row.name.trim().toLowerCase()
    if (!key) continue
    const prev = seen.get(key)
    if (!prev) seen.set(key, { id: row.id, unique: true })
    else if (prev.id !== row.id) prev.unique = false
  }
  const out = new Map<string, string>()
  for (const [key, value] of seen) {
    if (value.unique) out.set(key, value.id)
  }
  return out
}

function resolveBillCommissionSiteId(
  bill: PnlBillCommission,
  siteIdByNormName: Map<string, string>,
  mainSiteIdBySecondaryName: Map<string, string>,
): string {
  if (bill.siteId) return bill.siteId
  const raw = (bill.siteName ?? '').trim()
  if (!raw) return PNL_UNASSIGNED_SITE_ID
  const key = raw.toLowerCase()
  return siteIdByNormName.get(key)
    ?? mainSiteIdBySecondaryName.get(key)
    ?? PNL_UNASSIGNED_SITE_ID
}

function accumulateBillCommissionBySite(
  bills: PnlBillCommission[] | undefined,
  sites: PnlSite[],
  from: string,
  to: string,
  secondarySites: PnlSecondarySite[] = [],
): Map<string, number> {
  const totals = new Map<string, number>()
  if (!bills?.length) return totals
  const siteIdByNormName = new Map(sites.map((s) => [s.name.trim().toLowerCase(), s.id]))
  const mainSiteIdBySecondaryName = uniqueNormNameToId(
    secondarySites.map((s) => ({ name: s.name, id: s.siteId })),
  )
  for (const bill of bills) {
    const date = bill.date ?? ''
    if (from && date < from) continue
    if (to && date > to) continue
    const amt = Number(bill.commissionAmount) || 0
    if (amt <= 0) continue
    const siteKey = resolveBillCommissionSiteId(bill, siteIdByNormName, mainSiteIdBySecondaryName)
    totals.set(siteKey, round2((totals.get(siteKey) ?? 0) + amt))
  }
  return totals
}

/**
 * Single-pass P&L over bank + cash entries for a date range.
 * Income and expense: both grouped by site (same labels / drill-down).
 * Loan/investment register posts are excluded so site drill-downs roll up cleanly.
 * Expenses with Secondary site (refSiteId) are skipped; Bill commission counts as site expense.
 * Ledger "Commission" income is treated as site expense (Miscellaneous Expense on drill-down).
 */
export function pnlBySiteAndCategory(
  bankEntries: PnlEntry[],
  cashEntries: PnlEntry[],
  sites: PnlSite[],
  _expenseCategoryNames: Record<string, string>,
  from: string,
  to: string,
  bills?: PnlBillCommission[],
  categoryNames: Record<string, string> = {},
  secondarySites: PnlSecondarySite[] = [],
): PnlSummary {
  const siteNameById: Record<string, string> = {}
  const incomeTotals: Record<string, number> = {}
  const expenseTotals: Record<string, number> = {}
  for (const s of sites) {
    siteNameById[s.id] = s.name
    if (s.status !== 'inactive') {
      incomeTotals[s.id] = 0
      expenseTotals[s.id] = 0
    }
  }

  let totalIncome = 0
  let totalExpense = 0

  const inRange = (date: string) => {
    if (from && date < from) return false
    if (to && date > to) return false
    return true
  }

  const ensureSite = (siteId: string) => {
    if (!(siteId in incomeTotals)) {
      incomeTotals[siteId] = 0
      if (!siteNameById[siteId]) {
        siteNameById[siteId] = siteId === PNL_UNASSIGNED_SITE_ID ? PNL_UNASSIGNED_SITE_NAME : 'Unassigned'
      }
    }
    if (!(siteId in expenseTotals)) {
      expenseTotals[siteId] = 0
      if (!siteNameById[siteId]) {
        siteNameById[siteId] = siteId === PNL_UNASSIGNED_SITE_ID ? PNL_UNASSIGNED_SITE_NAME : 'Unassigned'
      }
    }
  }

  const visit = (e: PnlEntry) => {
    if (!inRange(e.date ?? '')) return
    if (!isOperatingPnlEntry(e)) return
    const amt = Number.isFinite(e.amount) ? e.amount : 0
    const siteKey = e.siteId || PNL_UNASSIGNED_SITE_ID
    if (e.flowType === 'income' && e.entryType === 'credit') {
      ensureSite(siteKey)
      const catName = e.categoryId ? categoryNames[e.categoryId] : undefined
      if (isCommissionCategoryName(catName)) {
        expenseTotals[siteKey] = (expenseTotals[siteKey] ?? 0) + amt
        totalExpense += amt
      } else {
        incomeTotals[siteKey] = (incomeTotals[siteKey] ?? 0) + amt
        totalIncome += amt
      }
    } else if (e.flowType === 'expense' && e.entryType === 'debit') {
      // Secondary-site ledger expense excluded; Bill commission counts instead.
      if (e.refSiteId) return
      ensureSite(siteKey)
      expenseTotals[siteKey] = (expenseTotals[siteKey] ?? 0) + amt
      totalExpense += amt
    }
  }

  for (const e of bankEntries) visit(e)
  for (const e of cashEntries) visit(e)

  for (const [siteKey, amount] of accumulateBillCommissionBySite(bills, sites, from, to, secondarySites)) {
    if (amount === 0) continue
    ensureSite(siteKey)
    expenseTotals[siteKey] = (expenseTotals[siteKey] ?? 0) + amount
    totalExpense += amount
  }

  const sortDesc = (a: PnlNamedTotal, b: PnlNamedTotal) => b.value - a.value
  const toSiteRows = (totals: Record<string, number>) =>
    Object.entries(totals)
      .map(([siteId, value]) => ({
        siteId,
        name: siteNameById[siteId] ?? 'Unassigned',
        value: round2(value),
      }))
      .sort(sortDesc)

  // Same sites and order on both sides; expense shows 0 when none.
  const incomeBySite = toSiteRows(incomeTotals)
  const expenseBySite = incomeBySite.map((row) => ({
    siteId: row.siteId,
    name: row.name,
    value: round2(expenseTotals[row.siteId!] ?? 0),
  }))

  totalIncome = round2(totalIncome)
  totalExpense = round2(totalExpense)
  return {
    incomeBySite,
    expenseBySite,
    totalIncome,
    totalExpense,
    profit: round2(totalIncome - totalExpense),
  }
}

/**
 * P&L for a single site: expense + income both grouped by category,
 * including only entries linked to that site.
 * Secondary-site expenses are skipped; Bill commission + ledger Commission → "Miscellaneous Expense".
 */
export function pnlForSite(
  siteId: string,
  bankEntries: PnlEntry[],
  cashEntries: PnlEntry[],
  expenseCategoryNames: Record<string, string>,
  incomeCategoryNames: Record<string, string>,
  from: string,
  to: string,
  bills?: PnlBillCommission[],
  sites: PnlSite[] = [],
  secondarySites: PnlSecondarySite[] = [],
): PnlSheetData {
  const incomeTotals: Record<string, { name: string; value: number }> = {}
  const expenseTotals: Record<string, { name: string; value: number }> = {}
  let totalIncome = 0
  let totalExpense = 0
  let miscellaneousExpense = 0

  const categoryNames = { ...expenseCategoryNames, ...incomeCategoryNames }

  const inRange = (date: string) => {
    if (from && date < from) return false
    if (to && date > to) return false
    return true
  }

  const visit = (e: PnlEntry) => {
    if (!inRange(e.date ?? '')) return
    if (!isOperatingPnlEntry(e)) return
    const entrySiteKey = e.siteId || PNL_UNASSIGNED_SITE_ID
    if (entrySiteKey !== siteId) return
    const amt = Number.isFinite(e.amount) ? e.amount : 0
    if (e.flowType === 'income' && e.entryType === 'credit') {
      const bucket = resolveIncomeCategoryBucket(e.categoryId, incomeCategoryNames)
      if (isCommissionCategoryName(bucket.name) || isCommissionCategoryName(categoryNames[e.categoryId ?? ''])) {
        miscellaneousExpense += amt
        totalExpense += amt
      } else {
        addCategoryTotal(incomeTotals, bucket, amt)
        totalIncome += amt
      }
    } else if (e.flowType === 'expense' && e.entryType === 'debit') {
      if (e.refSiteId) return
      const bucket = resolveExpenseCategoryBucket(e.categoryId, expenseCategoryNames)
      addCategoryTotal(expenseTotals, bucket, amt)
      totalExpense += amt
    }
  }

  for (const e of bankEntries) visit(e)
  for (const e of cashEntries) visit(e)

  const billCommission = accumulateBillCommissionBySite(bills, sites, from, to, secondarySites).get(siteId) ?? 0
  miscellaneousExpense = round2(miscellaneousExpense + billCommission)
  totalExpense = round2(totalExpense + billCommission)

  if (miscellaneousExpense > 0) {
    addCategoryTotal(
      expenseTotals,
      { id: PNL_MISCELLANEOUS_ID, name: PNL_MISCELLANEOUS_NAME },
      miscellaneousExpense,
    )
  }

  const incomeByCategory = categoryTotalsToRows(incomeTotals)
  const expenseByCategory = categoryTotalsToRows(expenseTotals)

  totalIncome = round2(totalIncome)
  totalExpense = round2(totalExpense)
  return {
    incomeByCategory,
    expenseByCategory,
    totalIncome,
    totalExpense,
    profit: round2(totalIncome - totalExpense),
  }
}

// ---- Balance Sheet (Dashboard) ---------------------------------------------

export interface BalanceSheetLine {
  id?: string
  name: string
  value: number
}

export interface BalanceSheetSection {
  title: string
  lines: BalanceSheetLine[]
  total: number
}

export interface BalanceSheetData {
  capital: BalanceSheetSection
  bankLoans: BalanceSheetSection
  partyLoans: BalanceSheetSection
  profit: number
  totalLiabilities: number
  fixedAssets: BalanceSheetSection
  balances: BalanceSheetSection
  loansGiven: BalanceSheetSection
  totalAssets: number
  balanced: boolean
  difference: number
}

type BalanceSheetInvestor = { id: string; name: string; status?: string }
type BalanceSheetInvestment = { id: string; investorId: string; investmentAmount: number }
type BalanceSheetInvTx = { investmentId: string; date: string; amount: number }
type BalanceSheetLoan = {
  loanType: 'taken' | 'given'
  loanSource?: 'bank' | 'party' | null
  bankId?: string | null
  partyId?: string | null
  amount: number
  status?: string
}

function groupSumByKey(
  items: Array<{ key: string; amount: number }>,
  nameByKey: Record<string, string>,
): BalanceSheetLine[] {
  const totals: Record<string, number> = {}
  for (const item of items) {
    if (!item.key) continue
    totals[item.key] = (totals[item.key] ?? 0) + item.amount
  }
  return Object.entries(totals)
    .map(([key, value]) => ({
      id: key,
      name: nameByKey[key] ?? 'Unassigned',
      value: round2(value),
    }))
    .sort((a, b) => b.value - a.value)
}

function sectionTotal(lines: BalanceSheetLine[]): number {
  return round2(lines.reduce((sum, l) => sum + l.value, 0))
}

/**
 * Build balance sheet from existing collections — single pass per section.
 * Capital: all investment principals. Fixed assets & profit: FY date range.
 * Profit is the same P&L figure (bank + cash operating, bill commission, commission reclass).
 */
export function buildBalanceSheet(input: {
  investors: BalanceSheetInvestor[]
  investments: BalanceSheetInvestment[]
  investmentTransactions: BalanceSheetInvTx[]
  loans: BalanceSheetLoan[]
  banks: Bank[]
  bankEntries: BankEntry[]
  cashEntries: CashEntry[]
  openingCash: number
  expenseCategoryNames: Record<string, string>
  sites: PnlSite[]
  investorNames: Record<string, string>
  bankNames: Record<string, string>
  partyNames: Record<string, string>
  from: string
  to: string
  bills?: PnlBillCommission[]
  incomeCategoryNames?: Record<string, string>
  secondarySites?: PnlSecondarySite[]
  /** When set, use server balances instead of recomputing from all ledger entries. */
  balanceOverrides?: {
    bankLines?: BalanceSheetLine[]
    cashBalance?: number
  }
}): BalanceSheetData {
  const {
    investors,
    investments,
    investmentTransactions,
    loans,
    banks,
    bankEntries,
    cashEntries,
    openingCash,
    expenseCategoryNames,
    sites,
    investorNames,
    bankNames,
    partyNames,
    from,
    to,
    bills,
    incomeCategoryNames,
    secondarySites,
    balanceOverrides,
  } = input

  const investmentById: Record<string, BalanceSheetInvestment> = {}
  for (const inv of investments) investmentById[inv.id] = inv

  const inRange = (date: string) => {
    if (from && date < from) return false
    if (to && date > to) return false
    return true
  }

  const activeLoans = loans.filter((l) => l.status !== 'inactive')

  const capitalLines = groupSumByKey(
    investments.map((i) => ({ key: i.investorId, amount: i.investmentAmount })),
    investorNames,
  )
  // Include investors with zero investment for display parity with Excel
  for (const inv of investors) {
    if (inv.status === 'inactive') continue
    if (!capitalLines.some((l) => l.id === inv.id)) {
      capitalLines.push({ id: inv.id, name: inv.name, value: 0 })
    }
  }
  capitalLines.sort((a, b) => b.value - a.value)

  // Display each active bank's configured CC limit, matching the API response.
  const bankCcLines = banks
    .filter((b) => b.status !== 'inactive' && (b.ccLimit ?? 0) > 0)
    .map((b) => ({
      id: b.id,
      name: b.name,
      value: round2(b.ccLimit ?? 0),
    }))
    .sort((a, b) => b.value - a.value)

  const loansTakenLines = groupSumByKey(
    activeLoans
      .filter((l) => l.loanType === 'taken')
      .map((l) => ({
        key: (l.loanSource === 'bank' ? l.bankId : l.partyId) ?? '',
        amount: l.amount,
      })),
    { ...bankNames, ...partyNames },
  )

  const pnl = pnlBySiteAndCategory(
    bankEntries,
    cashEntries,
    sites,
    expenseCategoryNames,
    from,
    to,
    bills,
    { ...expenseCategoryNames, ...incomeCategoryNames },
    secondarySites,
  )

  const fixedAssetLines = groupSumByKey(
    investmentTransactions
      .filter((tx) => inRange(tx.date ?? ''))
      .map((tx) => {
        const inv = investmentById[tx.investmentId]
        return inv ? { key: inv.investorId, amount: tx.amount } : { key: '', amount: 0 }
      })
      .filter((x) => x.key),
    investorNames,
  )
  for (const inv of investors) {
    if (inv.status === 'inactive') continue
    if (!fixedAssetLines.some((l) => l.id === inv.id)) {
      fixedAssetLines.push({ id: inv.id, name: inv.name, value: 0 })
    }
  }
  fixedAssetLines.sort((a, b) => b.value - a.value)

  const balanceLines: BalanceSheetLine[] = balanceOverrides?.bankLines?.length || balanceOverrides?.cashBalance != null
    ? [
      ...(balanceOverrides.bankLines ?? []),
      { id: 'cash', name: 'Cash', value: round2(balanceOverrides.cashBalance ?? balanceAsOf(cashEntries, openingCash, to)) },
    ]
    : [
      ...banks
        .filter((b) => b.status !== 'inactive')
        .map((b) => ({
          id: b.id,
          name: b.name,
          value: balanceAsOf(
            bankEntries.filter((e) => e.paymentMode === 'bank' && e.bankId === b.id),
            b.openingBalance,
            to,
          ),
        }))
        .sort((a, b) => b.value - a.value),
      { id: 'cash', name: 'Cash', value: balanceAsOf(cashEntries, openingCash, to) },
    ]

  const loansGivenLines = groupSumByKey(
    activeLoans
      .filter((l) => l.loanType === 'given' && l.partyId)
      .map((l) => ({ key: l.partyId!, amount: l.amount })),
    partyNames,
  )

  const capitalTotal = sectionTotal(capitalLines)
  const bankLoansTotal = sectionTotal(bankCcLines)
  const partyLoansTotal = sectionTotal(loansTakenLines)
  const fixedAssetsTotal = sectionTotal(fixedAssetLines)
  const balancesTotal = sectionTotal(balanceLines)
  const loansGivenTotal = sectionTotal(loansGivenLines)

  const totalLiabilities = round2(capitalTotal + bankLoansTotal + partyLoansTotal + pnl.profit)
  const totalAssets = round2(fixedAssetsTotal + balancesTotal + loansGivenTotal)
  const difference = round2(totalAssets - totalLiabilities)

  return {
    capital: { title: 'Capital Account', lines: capitalLines, total: capitalTotal },
    bankLoans: { title: 'Bank CC', lines: bankCcLines, total: bankLoansTotal },
    partyLoans: { title: 'Loan Taken A/c', lines: loansTakenLines, total: partyLoansTotal },
    profit: pnl.profit,
    totalLiabilities,
    fixedAssets: { title: BS_INVESTMENT_PAYOUTS_TITLE, lines: fixedAssetLines, total: fixedAssetsTotal },
    balances: { title: 'Balance', lines: balanceLines, total: balancesTotal },
    loansGiven: { title: 'Loan / Advance', lines: loansGivenLines, total: loansGivenTotal },
    totalAssets,
    balanced: Math.abs(difference) < 0.01,
    difference,
  }
}
