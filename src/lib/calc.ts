import type { Bank, BankEntry, Bill, BillStatus, CashEntry } from '../types'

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

/** Open receivable/payable across bills of one direction. */
export function openBillTotal(bills: Bill[], direction: 'inward' | 'outward'): number {
  return round2(
    bills
      .filter((b) => b.direction === direction && b.status !== 'closed')
      .reduce((sum, b) => sum + b.remainingAmount, 0),
  )
}
