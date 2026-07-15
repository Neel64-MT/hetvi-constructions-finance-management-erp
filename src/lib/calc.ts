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
 * Bill calculation rules (mandatory, from meeting):
 *  - GST is ALWAYS on the full net amount, never after commission.
 *  - Total = net + GST (this is what we pay the party).
 *  - Commission and TDS both reduce the cash-back / due amount, computed on net.
 *    e.g. net 100, GST 18 -> total 118; comm 4% -> 4; tds 2% -> 2; due = 100-4-2 = 94
 */
export function computeBill(input: {
  netAmount: number
  gstPercent: number
  commissionPercent: number
  tdsPercent: number
}): BillMath {
  const net = round2(input.netAmount || 0)
  const gstAmount = round2((net * (input.gstPercent || 0)) / 100)
  const totalAmount = round2(net + gstAmount)
  const commissionAmount = round2((net * (input.commissionPercent || 0)) / 100)
  const tdsAmount = round2((net * (input.tdsPercent || 0)) / 100)
  const initialDueAmount = round2(net - commissionAmount - tdsAmount)
  return { gstAmount, totalAmount, commissionAmount, tdsAmount, initialDueAmount }
}

export function billStatusFor(initialDue: number, remaining: number): BillStatus {
  if (remaining <= 0.0001) return 'closed'
  if (remaining >= initialDue - 0.0001) return 'open'
  return 'partial'
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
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

/** Single-pass income / expense / balance over pre-filtered register entries. */
export function registerTotals(
  entries: Array<{ entryType: 'credit' | 'debit'; amount: number }>,
  openingBalance = 0,
): RegisterTotals {
  let totalIncome = 0
  let totalExpense = 0
  let incomeCount = 0
  let expenseCount = 0
  for (const e of entries) {
    if (e.entryType === 'credit') {
      totalIncome += e.amount
      incomeCount += 1
    } else {
      totalExpense += e.amount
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
