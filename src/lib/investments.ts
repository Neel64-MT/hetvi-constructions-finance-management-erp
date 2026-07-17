import type { Investment, InvestmentTransaction, Investor, SettlementMode, BankEntry, CashEntry } from '../types'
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
  fundingMode: SettlementMode
  bankId?: string | null
  notes?: string
  date: string
}

export interface PaymentInput {
  date: string
  amount: number
  paymentMode: SettlementMode
  bankId?: string | null
  remarks?: string
  createdBy?: string
}

function paymentRegisterLabel(investment: Investment, title: string): string {
  const investor = getCollection('investors').find((i) => i.id === investment.investorId)
  const who = investor?.name ?? 'Investor'
  return `Investment payout — ${who}${title ? ` — ${title}` : ''}`
}

function upsertPaymentRegisterEntry(
  investment: Investment,
  input: PaymentInput,
  existing?: Pick<InvestmentTransaction, 'linkedCashEntryId' | 'linkedBankEntryId'>,
): { linkedCashEntryId: string | null; linkedBankEntryId: string | null } {
  if (existing?.linkedCashEntryId) remove('cashEntries', existing.linkedCashEntryId)
  if (existing?.linkedBankEntryId) remove('bankEntries', existing.linkedBankEntryId)

  const label = paymentRegisterLabel(investment, input.remarks ?? '')
  const amount = round2(input.amount)

  if (input.paymentMode === 'cash') {
    const ce = insert('cashEntries', {
      date: input.date,
      title: label,
      entryType: 'debit',
      amount,
      flowType: 'expense',
      categoryId: null,
      subCategoryId: null,
      vendorId: null,
      siteId: null,
      receiverEmployeeId: null,
      paymentByEmployeeId: null,
      capexOpex: 'other',
      notes: input.remarks ?? '',
      source: 'manual',
      billId: null,
    } as Omit<CashEntry, 'id' | 'createdAt'>)
    return { linkedCashEntryId: ce.id, linkedBankEntryId: null }
  }

  const be = insert('bankEntries', {
    date: input.date,
    title: label,
    entryType: 'debit',
    amount,
    paymentMode: 'bank',
    bankId: input.bankId ?? null,
    capexOpex: 'other',
    flowType: 'expense',
    categoryId: null,
    subCategoryId: null,
    vendorId: null,
    siteId: null,
    paymentByEmployeeId: null,
    paidByEmployeeId: null,
    notes: input.remarks ?? '',
    source: 'manual',
    billId: null,
  } as Omit<BankEntry, 'id' | 'createdAt'>)
  return { linkedCashEntryId: null, linkedBankEntryId: be.id }
}

function validatePaymentInput(input: PaymentInput): { ok: boolean; error?: string } {
  if (input.amount <= 0) return { ok: false, error: 'Amount must be greater than 0' }
  if (!input.date) return { ok: false, error: 'Date is required' }
  if (input.paymentMode === 'bank' && !input.bankId) {
    return { ok: false, error: 'Select a bank for bank payment' }
  }
  return { ok: true }
}

export function createInvestment(input: InvestmentInput): Investment {
  const amount = round2(input.investmentAmount)
  return insert('investments', {
    investorId: input.investorId,
    investmentAmount: amount,
    tentativeDealPercent: round2(input.tentativeDealPercent || 0),
    fundingMode: input.fundingMode,
    bankId: input.fundingMode === 'bank' ? (input.bankId ?? null) : null,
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
  if (input.fundingMode === 'bank' && !input.bankId) {
    return { ok: false, error: 'Select a bank for bank funding' }
  }

  update('investments', investment.id, {
    investorId: input.investorId,
    investmentAmount: amount,
    tentativeDealPercent: round2(input.tentativeDealPercent || 0),
    fundingMode: input.fundingMode,
    bankId: input.fundingMode === 'bank' ? (input.bankId ?? null) : null,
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
  const check = validatePaymentInput(input)
  if (!check.ok) return check

  const links = upsertPaymentRegisterEntry(investment, input)

  insert('investmentTransactions', {
    investmentId: investment.id,
    date: input.date,
    amount: round2(input.amount),
    paymentMode: input.paymentMode,
    bankId: input.paymentMode === 'bank' ? (input.bankId ?? null) : null,
    remarks: input.remarks ?? '',
    runningGivenAmount: 0,
    runningPendingAmount: 0,
    runningProfitAmount: 0,
    createdBy: input.createdBy ?? '',
    ...links,
  })
  recomputeInvestment(investment.id)
  return { ok: true }
}

export function editInvestmentPayment(
  investment: Investment,
  tx: InvestmentTransaction,
  input: PaymentInput,
): { ok: boolean; error?: string } {
  const check = validatePaymentInput(input)
  if (!check.ok) return check

  const links = upsertPaymentRegisterEntry(investment, input, tx)

  update('investmentTransactions', tx.id, {
    date: input.date,
    amount: round2(input.amount),
    paymentMode: input.paymentMode,
    bankId: input.paymentMode === 'bank' ? (input.bankId ?? null) : null,
    remarks: input.remarks ?? '',
    ...links,
  })
  recomputeInvestment(investment.id)
  return { ok: true }
}

export function deleteInvestmentPayment(tx: InvestmentTransaction): void {
  if (tx.linkedCashEntryId) remove('cashEntries', tx.linkedCashEntryId)
  if (tx.linkedBankEntryId) remove('bankEntries', tx.linkedBankEntryId)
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
  for (const t of txs) deleteInvestmentPayment(t)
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
