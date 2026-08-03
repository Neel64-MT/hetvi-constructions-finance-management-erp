import type { Bill, BillDirection, BillSettlement, BankEntry, CashEntry } from '../types'
import { insert, update, remove, getCollection, getById } from '../data/store'
import { computeBill, billStatusFor, round2 } from './calc'

function defaultBillSettlementCategory(direction: BillDirection): {
  categoryId: string | null
  subCategoryId: string | null
} {
  if (direction === 'inward') {
    const cats = getCollection('incomeCategories')
    const subs = getCollection('incomeSubCategories')
    const cat = cats.find((c) => c.name === 'Income' && c.status !== 'inactive') ?? cats.find((c) => c.status !== 'inactive')
    const sub = cat
      ? (subs.find((s) => s.categoryId === cat.id && s.name === 'Work Income')
        ?? subs.find((s) => s.categoryId === cat.id && s.status !== 'inactive'))
      : undefined
    return { categoryId: cat?.id ?? null, subCategoryId: sub?.id ?? null }
  }
  const cats = getCollection('expenseCategories')
  const subs = getCollection('expenseSubCategories')
  const cat = cats.find((c) => c.name === 'Work' && c.status !== 'inactive') ?? cats.find((c) => c.status !== 'inactive')
  const sub = cat
    ? (subs.find((s) => s.categoryId === cat.id && /laying/i.test(s.name))
      ?? subs.find((s) => s.categoryId === cat.id && s.status !== 'inactive'))
    : undefined
  return { categoryId: cat?.id ?? null, subCategoryId: sub?.id ?? null }
}

export interface BillInput {
  direction: BillDirection
  date: string
  billNumber: string
  reference?: string
  vendorId?: string | null
  siteId?: string | null
  itemId?: string | null
  netAmount: number
  gstPercent: number
  commissionPercent: number
  tdsPercent: number
  billKind: 'purchase' | 'service'
  notes?: string
}

/** Create a new bill with all derived amounts (Section 7 calculation rules). */
export function createBill(input: BillInput): Bill {
  const math = computeBill(input)
  return insert('bills', {
    direction: input.direction,
    date: input.date,
    billNumber: input.billNumber,
    reference: input.reference ?? '',
    vendorId: input.vendorId ?? null,
    siteId: input.siteId ?? null,
    itemId: input.itemId ?? null,
    netAmount: round2(input.netAmount),
    gstPercent: input.gstPercent,
    gstAmount: math.gstAmount,
    totalAmount: math.totalAmount,
    commissionPercent: input.commissionPercent,
    commissionAmount: math.commissionAmount,
    tdsPercent: input.tdsPercent,
    tdsAmount: math.tdsAmount,
    billKind: input.billKind,
    initialDueAmount: math.initialDueAmount,
    remainingAmount: math.initialDueAmount,
    status: billStatusFor(math.initialDueAmount, math.initialDueAmount),
    notes: input.notes ?? '',
  })
}

/** Edit a bill's header/amounts and re-derive due while preserving settlements. */
export function editBill(bill: Bill, input: BillInput): void {
  const math = computeBill(input)
  const settled = settledTotal(bill.id)
  const remaining = round2(math.initialDueAmount - settled)
  update('bills', bill.id, {
    date: input.date,
    billNumber: input.billNumber,
    reference: input.reference ?? '',
    vendorId: input.vendorId ?? null,
    siteId: input.siteId ?? null,
    itemId: input.itemId ?? null,
    netAmount: round2(input.netAmount),
    gstPercent: input.gstPercent,
    gstAmount: math.gstAmount,
    totalAmount: math.totalAmount,
    commissionPercent: input.commissionPercent,
    commissionAmount: math.commissionAmount,
    tdsPercent: input.tdsPercent,
    tdsAmount: math.tdsAmount,
    billKind: input.billKind,
    initialDueAmount: math.initialDueAmount,
    remainingAmount: remaining,
    status: billStatusFor(math.initialDueAmount, remaining),
    notes: input.notes ?? '',
  })
}

export function settledTotal(billId: string): number {
  return round2(
    getCollection('billSettlements')
      .filter((s) => s.billId === billId)
      .reduce((sum, s) => sum + s.amount, 0),
  )
}

export interface SettlementInput {
  date: string
  title: string
  amount: number
  mode: 'cash' | 'bank'
  bankId?: string | null
  notes?: string
}

/**
 * Add a settlement against a bill. This also posts a linked register entry:
 *  - inward  => cash/bank comes IN  => credit (income)
 *  - outward => cash/bank goes OUT  => debit  (expense)
 * The register entry is tagged source='bill' so dashboards can separate them.
 */
export function addSettlement(bill: Bill, input: SettlementInput): { ok: boolean; error?: string } {
  if (input.amount <= 0) return { ok: false, error: 'Amount must be greater than 0' }
  if (input.amount > bill.remainingAmount + 0.001)
    return { ok: false, error: `Amount exceeds remaining ${bill.remainingAmount}` }
  if (input.mode === 'bank' && !input.bankId) return { ok: false, error: 'Select a bank for bank settlement' }

  const entryType = bill.direction === 'inward' ? 'credit' : 'debit'
  const flowType = bill.direction === 'inward' ? 'income' : 'expense'
  const label = `Bill ${bill.billNumber} — ${input.title || 'settlement'}`
  const { categoryId, subCategoryId } = defaultBillSettlementCategory(bill.direction)

  let linkedCashEntryId: string | null = null
  let linkedBankEntryId: string | null = null

  if (input.mode === 'cash') {
    const ce = insert('cashEntries', {
      date: input.date, title: label, entryType, amount: input.amount, flowType,
      categoryId, subCategoryId, vendorId: bill.vendorId ?? null, siteId: bill.siteId ?? null,
      receiverEmployeeId: null, paymentByEmployeeId: null, capexOpex: 'other',
      notes: input.notes ?? '', source: 'bill', billId: bill.id,
    } as Omit<CashEntry, 'id' | 'createdAt'>)
    linkedCashEntryId = ce.id
  } else {
    const be = insert('bankEntries', {
      date: input.date, title: label, entryType, amount: input.amount, paymentMode: 'bank',
      bankId: input.bankId ?? null, capexOpex: 'other', flowType,
      categoryId, subCategoryId, vendorId: bill.vendorId ?? null, siteId: bill.siteId ?? null,
      paymentByEmployeeId: null, paidByEmployeeId: null,
      notes: input.notes ?? '', source: 'bill', billId: bill.id,
    } as Omit<BankEntry, 'id' | 'createdAt'>)
    linkedBankEntryId = be.id
  }

  insert('billSettlements', {
    billId: bill.id, date: input.date, title: input.title, amount: round2(input.amount),
    mode: input.mode, bankId: input.bankId ?? null, notes: input.notes ?? '',
    linkedCashEntryId, linkedBankEntryId,
  } as Omit<BillSettlement, 'id' | 'createdAt'>)

  recomputeBill(bill.id)
  return { ok: true }
}

/** Remove a settlement and its linked register entry, then recompute the bill. */
export function deleteSettlement(settlement: BillSettlement): void {
  if (settlement.linkedCashEntryId) remove('cashEntries', settlement.linkedCashEntryId)
  if (settlement.linkedBankEntryId) remove('bankEntries', settlement.linkedBankEntryId)
  remove('billSettlements', settlement.id)
  recomputeBill(settlement.billId)
}

/**
 * Edit a settlement and keep its linked cash/bank register entry in sync.
 * Amount may not exceed bill.remainingAmount + this settlement's current amount.
 */
export function editSettlement(
  bill: Bill,
  settlement: BillSettlement,
  input: SettlementInput,
): { ok: boolean; error?: string } {
  if (input.amount <= 0) return { ok: false, error: 'Amount must be greater than 0' }
  const maxAllowed = round2(bill.remainingAmount + settlement.amount)
  if (input.amount > maxAllowed + 0.001) {
    return { ok: false, error: `Amount exceeds available ${maxAllowed}` }
  }
  if (input.mode === 'bank' && !input.bankId) return { ok: false, error: 'Select a bank for bank settlement' }

  const entryType = bill.direction === 'inward' ? 'credit' : 'debit'
  const flowType = bill.direction === 'inward' ? 'income' : 'expense'
  const label = `Bill ${bill.billNumber} — ${input.title || 'settlement'}`
  const { categoryId, subCategoryId } = defaultBillSettlementCategory(bill.direction)

  // Drop old linked register rows (mode may have changed)
  if (settlement.linkedCashEntryId) remove('cashEntries', settlement.linkedCashEntryId)
  if (settlement.linkedBankEntryId) remove('bankEntries', settlement.linkedBankEntryId)

  let linkedCashEntryId: string | null = null
  let linkedBankEntryId: string | null = null

  if (input.mode === 'cash') {
    const ce = insert('cashEntries', {
      date: input.date, title: label, entryType, amount: input.amount, flowType,
      categoryId, subCategoryId, vendorId: bill.vendorId ?? null, siteId: bill.siteId ?? null,
      receiverEmployeeId: null, paymentByEmployeeId: null, capexOpex: 'other',
      notes: input.notes ?? '', source: 'bill', billId: bill.id,
    } as Omit<CashEntry, 'id' | 'createdAt'>)
    linkedCashEntryId = ce.id
  } else {
    const be = insert('bankEntries', {
      date: input.date, title: label, entryType, amount: input.amount, paymentMode: 'bank',
      bankId: input.bankId ?? null, capexOpex: 'other', flowType,
      categoryId, subCategoryId, vendorId: bill.vendorId ?? null, siteId: bill.siteId ?? null,
      paymentByEmployeeId: null, paidByEmployeeId: null,
      notes: input.notes ?? '', source: 'bill', billId: bill.id,
    } as Omit<BankEntry, 'id' | 'createdAt'>)
    linkedBankEntryId = be.id
  }

  update('billSettlements', settlement.id, {
    date: input.date,
    title: input.title,
    amount: round2(input.amount),
    mode: input.mode,
    bankId: input.bankId ?? null,
    notes: input.notes ?? '',
    linkedCashEntryId,
    linkedBankEntryId,
  })

  recomputeBill(bill.id)
  return { ok: true }
}

export function recomputeBill(billId: string): void {
  const bill = getById('bills', billId)
  if (!bill) return
  const remaining = round2(bill.initialDueAmount - settledTotal(billId))
  update('bills', billId, { remainingAmount: remaining, status: billStatusFor(bill.initialDueAmount, remaining) })
}

/** Delete a bill and all its settlements + linked register entries. */
export function deleteBillCascade(billId: string): void {
  const settlements = getCollection('billSettlements').filter((s) => s.billId === billId)
  for (const s of settlements) deleteSettlement(s)
  remove('bills', billId)
}
