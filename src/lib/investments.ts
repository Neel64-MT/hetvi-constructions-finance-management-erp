import type { Investment, InvestmentTransaction, Investor } from '../types'
import { getById, getCollection, insert, remove, update } from '../data/store'
import { round2 } from './calc'
import {
  foldTransactions,
  investmentStatusFor,
  pendingAmount,
  profitPercent,
} from './investmentCalc'

export interface InvestmentInput {
  investorId: string
  investmentAmount: number
  tentativeDealPercent: number
  notes?: string
  date: string
}

export interface PaymentInput {
  date: string
  amount: number
  remarks?: string
  createdBy?: string
}

export function createInvestment(input: InvestmentInput): Investment {
  const amount = round2(input.investmentAmount)
  return insert('investments', {
    investorId: input.investorId,
    investmentAmount: amount,
    tentativeDealPercent: round2(input.tentativeDealPercent || 0),
    givenAmount: 0,
    pendingAmount: amount,
    profitAmount: 0,
    profitPercent: 0,
    status: 'active',
    notes: input.notes ?? '',
    date: input.date,
  })
}

export function editInvestment(investment: Investment, input: InvestmentInput): { ok: boolean; error?: string } {
  const amount = round2(input.investmentAmount)
  if (amount <= 0) return { ok: false, error: 'Investment amount must be greater than 0' }
  if (!input.investorId) return { ok: false, error: 'Select an investor' }
  if (!input.date) return { ok: false, error: 'Date is required' }

  update('investments', investment.id, {
    investorId: input.investorId,
    investmentAmount: amount,
    tentativeDealPercent: round2(input.tentativeDealPercent || 0),
    notes: input.notes ?? '',
    date: input.date,
  })
  recomputeInvestment(investment.id)
  return { ok: true }
}

export function addInvestmentPayment(
  investment: Investment,
  input: PaymentInput,
): { ok: boolean; error?: string } {
  if (input.amount <= 0) return { ok: false, error: 'Amount must be greater than 0' }
  if (!input.date) return { ok: false, error: 'Date is required' }

  insert('investmentTransactions', {
    investmentId: investment.id,
    date: input.date,
    amount: round2(input.amount),
    remarks: input.remarks ?? '',
    runningGivenAmount: 0,
    runningPendingAmount: 0,
    runningProfitAmount: 0,
    createdBy: input.createdBy ?? '',
  })
  recomputeInvestment(investment.id)
  return { ok: true }
}

export function editInvestmentPayment(
  investment: Investment,
  tx: InvestmentTransaction,
  input: PaymentInput,
): { ok: boolean; error?: string } {
  if (input.amount <= 0) return { ok: false, error: 'Amount must be greater than 0' }
  if (!input.date) return { ok: false, error: 'Date is required' }

  update('investmentTransactions', tx.id, {
    date: input.date,
    amount: round2(input.amount),
    remarks: input.remarks ?? '',
  })
  recomputeInvestment(investment.id)
  return { ok: true }
}

export function deleteInvestmentPayment(tx: InvestmentTransaction): void {
  remove('investmentTransactions', tx.id)
  recomputeInvestment(tx.investmentId)
}

export function recomputeInvestment(investmentId: string): void {
  const investment = getById('investments', investmentId)
  if (!investment) return

  const txs = getCollection('investmentTransactions').filter((t) => t.investmentId === investmentId)
  const folded = foldTransactions(investment.investmentAmount, txs)

  update('investments', investmentId, {
    givenAmount: folded.givenAmount,
    pendingAmount: folded.pendingAmount,
    profitAmount: folded.profitAmount,
    profitPercent: folded.profitPercent,
    status: folded.status,
  })

  for (const row of folded.rows) {
    const cur = txs.find((t) => t.id === row.id)
    if (
      !cur ||
      cur.runningGivenAmount !== row.runningGivenAmount ||
      cur.runningPendingAmount !== row.runningPendingAmount ||
      cur.runningProfitAmount !== row.runningProfitAmount
    ) {
      update('investmentTransactions', row.id, {
        runningGivenAmount: row.runningGivenAmount,
        runningPendingAmount: row.runningPendingAmount,
        runningProfitAmount: row.runningProfitAmount,
      })
    }
  }
}

/** Delete investment and all its payment transactions. */
export function deleteInvestmentCascade(investmentId: string): void {
  const txs = getCollection('investmentTransactions').filter((t) => t.investmentId === investmentId)
  for (const t of txs) remove('investmentTransactions', t.id)
  remove('investments', investmentId)
}

export function investorHasInvestments(investorId: string): boolean {
  return getCollection('investments').some((i) => i.investorId === investorId)
}

export function deleteInvestor(investor: Investor): { ok: boolean; error?: string } {
  if (investorHasInvestments(investor.id)) {
    return { ok: false, error: 'Cannot delete — investor has investments. Remove investments first.' }
  }
  remove('investors', investor.id)
  return { ok: true }
}

/** Reset summary fields when amount changes with no txs (used by create defaults). */
export function emptyInvestmentSummary(investmentAmount: number) {
  const amount = round2(investmentAmount)
  return {
    givenAmount: 0,
    pendingAmount: pendingAmount(amount, 0),
    profitAmount: 0,
    profitPercent: profitPercent(0, amount),
    status: investmentStatusFor(amount, 0),
  }
}
