import type { BankEntry, CashEntry, Loan, LoanSource, LoanType, SettlementMode } from '../types'
import { getCollection, insert, remove, update } from '../data/store'
import { round2 } from './calc'
import { nameFrom } from './refs'

export interface LoanInput {
  loanType: LoanType
  loanSource?: LoanSource | null
  bankId?: string | null
  partyId?: string | null
  date: string
  referenceNo?: string
  title: string
  amount: number
  description?: string
  remarks?: string
  paymentMode: SettlementMode
  fundingBankId?: string | null
}

function loanRegisterLabel(input: LoanInput): string {
  const prefix = '[Loan] '
  if (input.title.trim()) return `${prefix}${input.title.trim()}`
  if (input.loanType === 'taken') {
    if (input.loanSource === 'bank') {
      const bank = getCollection('banks').find((b) => b.id === input.bankId)
      return `${prefix}Loan taken — ${bank?.name ?? 'Bank'}`
    }
    const party = getCollection('vendors').find((v) => v.id === input.partyId)
    return `${prefix}Loan taken — ${party?.name ?? 'Party'}`
  }
  const party = getCollection('vendors').find((v) => v.id === input.partyId)
  return `${prefix}Loan given — ${party?.name ?? 'Party'}`
}

function removeLinkedEntries(existing?: Pick<Loan, 'linkedCashEntryId' | 'linkedBankEntryId'>): void {
  if (existing?.linkedCashEntryId) remove('cashEntries', existing.linkedCashEntryId)
  if (existing?.linkedBankEntryId) remove('bankEntries', existing.linkedBankEntryId)
}

function upsertLoanRegisterEntry(
  input: LoanInput,
  existing?: Pick<Loan, 'linkedCashEntryId' | 'linkedBankEntryId'>,
): { linkedCashEntryId: string | null; linkedBankEntryId: string | null } {
  removeLinkedEntries(existing)

  const label = loanRegisterLabel(input)
  const amount = round2(input.amount)
  const notes = [input.description, input.remarks, input.referenceNo ? `Ref: ${input.referenceNo}` : '']
    .filter(Boolean)
    .join(' — ')

  if (input.loanType === 'taken') {
    if (input.paymentMode === 'cash') {
      const ce = insert('cashEntries', {
        date: input.date,
        title: label,
        entryType: 'credit',
        amount,
        flowType: 'income',
        categoryId: null,
        subCategoryId: null,
        vendorId: input.loanSource === 'party' ? (input.partyId ?? null) : null,
        siteId: null,
        receiverEmployeeId: null,
        paymentByEmployeeId: null,
        capexOpex: 'other',
        notes,
        source: 'loan',
        billId: null,
      } as Omit<CashEntry, 'id' | 'createdAt'>)
      return { linkedCashEntryId: ce.id, linkedBankEntryId: null }
    }

    const be = insert('bankEntries', {
      date: input.date,
      title: label,
      entryType: 'credit',
      amount,
      paymentMode: 'bank',
      bankId: input.fundingBankId ?? null,
      capexOpex: 'other',
      flowType: 'income',
      categoryId: null,
      subCategoryId: null,
      vendorId: input.loanSource === 'party' ? (input.partyId ?? null) : null,
      siteId: null,
      paymentByEmployeeId: null,
      paidByEmployeeId: null,
      reference: input.referenceNo ?? '',
      notes,
      source: 'loan',
      billId: null,
    } as Omit<BankEntry, 'id' | 'createdAt'>)
    return { linkedCashEntryId: null, linkedBankEntryId: be.id }
  }

  // Loan given — debit cash or bank
  if (input.paymentMode === 'cash') {
    const ce = insert('cashEntries', {
      date: input.date,
      title: label,
      entryType: 'debit',
      amount,
      flowType: 'expense',
      categoryId: null,
      subCategoryId: null,
      vendorId: input.partyId ?? null,
      siteId: null,
      receiverEmployeeId: null,
      paymentByEmployeeId: null,
      capexOpex: 'other',
      notes,
      source: 'loan',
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
    bankId: input.fundingBankId ?? null,
    capexOpex: 'other',
    flowType: 'expense',
    categoryId: null,
    subCategoryId: null,
    vendorId: input.partyId ?? null,
    siteId: null,
    paymentByEmployeeId: null,
    paidByEmployeeId: null,
    reference: input.referenceNo ?? '',
    notes,
    source: 'loan',
    billId: null,
  } as Omit<BankEntry, 'id' | 'createdAt'>)
  return { linkedCashEntryId: null, linkedBankEntryId: be.id }
}

export function validateLoanInput(input: LoanInput): { ok: boolean; error?: string; fieldErrors?: Record<string, string> } {
  const fieldErrors: Record<string, string> = {}

  if (!input.date) fieldErrors.date = 'Required'
  if (!input.title?.trim()) fieldErrors.title = 'Required'
  if (!input.amount || input.amount <= 0) fieldErrors.amount = 'Amount must be > 0'

  if (input.loanType === 'taken') {
    if (!input.loanSource) fieldErrors.loanSource = 'Required'
    if (input.loanSource === 'bank' && !input.bankId) fieldErrors.bankId = 'Required'
    if (input.loanSource === 'party' && !input.partyId) fieldErrors.partyId = 'Required'
  } else if (!input.partyId) {
    fieldErrors.partyId = 'Required'
  }

  if (input.paymentMode === 'bank' && !input.fundingBankId) {
    fieldErrors.fundingBankId = 'Required'
  }

  if (Object.keys(fieldErrors).length) {
    return { ok: false, error: 'Please fix the highlighted fields', fieldErrors }
  }
  return { ok: true }
}

export function createLoan(input: LoanInput): Loan {
  const check = validateLoanInput(input)
  if (!check.ok) throw new Error(check.error ?? 'Invalid loan')

  const links = upsertLoanRegisterEntry(input)

  return insert('loans', {
    loanType: input.loanType,
    loanSource: input.loanType === 'taken' ? (input.loanSource ?? null) : null,
    bankId: input.loanType === 'taken' && input.loanSource === 'bank' ? (input.bankId ?? null) : null,
    partyId:
      input.loanType === 'given'
        ? (input.partyId ?? null)
        : input.loanSource === 'party'
          ? (input.partyId ?? null)
          : null,
    date: input.date,
    referenceNo: input.referenceNo ?? '',
    title: input.title.trim(),
    amount: round2(input.amount),
    description: input.description ?? '',
    remarks: input.remarks ?? '',
    paymentMode: input.paymentMode,
    fundingBankId: input.paymentMode === 'bank' ? (input.fundingBankId ?? null) : null,
    status: 'active',
    ...links,
  })
}

export function editLoan(loan: Loan, input: LoanInput): { ok: boolean; error?: string; fieldErrors?: Record<string, string> } {
  const check = validateLoanInput(input)
  if (!check.ok) return check

  const links = upsertLoanRegisterEntry(input, loan)

  update('loans', loan.id, {
    loanType: input.loanType,
    loanSource: input.loanType === 'taken' ? (input.loanSource ?? null) : null,
    bankId: input.loanType === 'taken' && input.loanSource === 'bank' ? (input.bankId ?? null) : null,
    partyId:
      input.loanType === 'given'
        ? (input.partyId ?? null)
        : input.loanSource === 'party'
          ? (input.partyId ?? null)
          : null,
    date: input.date,
    referenceNo: input.referenceNo ?? '',
    title: input.title.trim(),
    amount: round2(input.amount),
    description: input.description ?? '',
    remarks: input.remarks ?? '',
    paymentMode: input.paymentMode,
    fundingBankId: input.paymentMode === 'bank' ? (input.fundingBankId ?? null) : null,
    ...links,
  })

  return { ok: true }
}

export function deleteLoan(loan: Loan): void {
  removeLinkedEntries(loan)
  remove('loans', loan.id)
}

export function vendorHasLoans(vendorId: string): boolean {
  return getCollection('loans').some((l) => l.partyId === vendorId && l.status === 'active')
}

export function loanPartyLabel(vendorMap: Record<string, string>, partyId?: string | null): string {
  return nameFrom(vendorMap, partyId)
}
