import type { InvestmentStatus } from '../types'
import { round2 } from './calc'

// ============================================================================
// Investment payment distribution & summary math.
// Pending never goes below 0; overflow payments become profit.
// ============================================================================

export interface InvestmentMoneyState {
  investmentAmount: number
  givenAmount: number
  pendingAmount: number
  profitAmount: number
}

export interface PaymentResult extends InvestmentMoneyState {
  profitPercent: number
  deltaGiven: number
  deltaPending: number
  deltaProfit: number
}

export interface TxLike {
  id: string
  date: string
  createdAt: string
  amount: number
}

export interface FoldedTx {
  id: string
  runningGivenAmount: number
  runningPendingAmount: number
  runningProfitAmount: number
}

export interface FoldResult {
  givenAmount: number
  pendingAmount: number
  profitAmount: number
  profitPercent: number
  status: InvestmentStatus
  rows: FoldedTx[]
}

export function pendingAmount(investmentAmount: number, givenAmount: number): number {
  return Math.max(0, round2(investmentAmount - givenAmount))
}

export function profitPercent(profitAmount: number, investmentAmount: number): number {
  if (investmentAmount <= 0) return 0
  return round2((profitAmount / investmentAmount) * 100)
}

export function investmentStatusFor(pending: number, profit: number): InvestmentStatus {
  if (pending <= 0.0001 && profit > 0.0001) return 'profit_running'
  if (pending <= 0.0001) return 'completed'
  return 'active'
}

/**
 * Apply a single payment against current given/pending/profit.
 * If payment <= pending → increases given, decreases pending.
 * If payment > pending → fills given, overflow becomes profit.
 */
export function applyPayment(state: InvestmentMoneyState, payment: number): PaymentResult {
  const amount = round2(payment)
  const investmentAmount = round2(state.investmentAmount)
  let given = round2(state.givenAmount)
  let pending = pendingAmount(investmentAmount, given)
  let profit = round2(state.profitAmount)

  const beforeGiven = given
  const beforePending = pending
  const beforeProfit = profit

  if (amount <= pending + 0.0001) {
    given = round2(given + amount)
    pending = pendingAmount(investmentAmount, given)
  } else {
    const overflow = round2(amount - pending)
    given = investmentAmount
    pending = 0
    profit = round2(profit + overflow)
  }

  return {
    investmentAmount,
    givenAmount: given,
    pendingAmount: pending,
    profitAmount: profit,
    profitPercent: profitPercent(profit, investmentAmount),
    deltaGiven: round2(given - beforeGiven),
    deltaPending: round2(pending - beforePending),
    deltaProfit: round2(profit - beforeProfit),
  }
}

/** Chronological ascending: date then createdAt. */
export function sortTxsAscending<T extends { date: string; createdAt: string }>(txs: T[]): T[] {
  return txs.slice().sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1
    return 0
  })
}

/** Rebuild summary + running totals from ledger (source of truth). */
export function foldTransactions(investmentAmount: number, txs: TxLike[]): FoldResult {
  const amount = round2(investmentAmount)
  let state: InvestmentMoneyState = {
    investmentAmount: amount,
    givenAmount: 0,
    pendingAmount: amount,
    profitAmount: 0,
  }
  const rows: FoldedTx[] = []

  for (const tx of sortTxsAscending(txs)) {
    state = applyPayment(state, tx.amount)
    rows.push({
      id: tx.id,
      runningGivenAmount: state.givenAmount,
      runningPendingAmount: state.pendingAmount,
      runningProfitAmount: state.profitAmount,
    })
  }

  return {
    givenAmount: state.givenAmount,
    pendingAmount: state.pendingAmount,
    profitAmount: state.profitAmount,
    profitPercent: profitPercent(state.profitAmount, amount),
    status: investmentStatusFor(state.pendingAmount, state.profitAmount),
    rows,
  }
}
