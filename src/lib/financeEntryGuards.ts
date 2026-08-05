import type { EntrySource } from '../types'

/** Entries that can be edited/deleted from the register UI. */
export function isManualEditable(source: EntrySource | string | undefined): boolean {
  return source === 'manual' || source === 'import'
}

export function isOperatingExpense(entry: {
  entryType?: string
  flowType?: string | null
  entryClass?: string
}): boolean {
  return (
    entry.entryClass === 'operating' &&
    entry.flowType === 'expense' &&
    entry.entryType === 'debit'
  )
}

/** Money received against a bill — refundable back out when the bill opts in. */
export function isBillReceipt(entry: {
  entryType?: string
  flowType?: string | null
  entryClass?: string
  source?: EntrySource | string
}): boolean {
  return (
    entry.entryClass === 'operating' &&
    entry.flowType === 'income' &&
    entry.entryType === 'credit' &&
    entry.source === 'bill'
  )
}

export function canRefundEntry(entry: {
  entryType?: string
  flowType?: string | null
  entryClass?: string
  source?: EntrySource | string
  refundApply?: boolean
  refundOfEntryId?: string | null
  refundEligible?: boolean
  remainingRefundable?: number
  isFullyRefunded?: boolean
}): boolean {
  if (entry.source === 'refund' || entry.refundOfEntryId) return false
  const isOptedInManualIncome =
    (entry.source === 'manual' || entry.source === 'import') &&
    entry.refundApply === true &&
    entry.entryClass === 'operating' &&
    entry.flowType === 'income' &&
    entry.entryType === 'credit'
  if (!isOperatingExpense(entry) && !isBillReceipt(entry) && !isOptedInManualIncome) return false
  if (
    (entry.source === 'manual' || entry.source === 'import') &&
    entry.refundApply !== true
  ) {
    return false
  }
  return (
    entry.refundEligible !== false &&
    entry.isFullyRefunded !== true &&
    (entry.remainingRefundable === undefined || entry.remainingRefundable > 0.0001)
  )
}

export function isRefundEntry(source: EntrySource | string | undefined): boolean {
  return source === 'refund'
}

export function isLinkedEntry(entry: {
  source?: EntrySource | string
  transferId?: string | null
  refundOfEntryId?: string | null
}): boolean {
  return (
    !isManualEditable(entry.source) ||
    Boolean(entry.transferId) ||
    Boolean(entry.refundOfEntryId)
  )
}

/** Drop legacy `[Loan] ` prefix from loan-linked register titles. */
export function formatRegisterParticular(title: string | undefined | null): string {
  if (!title?.trim()) return '—'
  return title.replace(/^\[Loan\]\s*/, '').trim() || '—'
}

export function linkedEntryLabel(entry: {
  source?: EntrySource | string
  transferId?: string | null
  refundOfEntryId?: string | null
}): string | null {
  if (entry.refundOfEntryId) return 'Refund'
  if (entry.transferId) return 'Transfer'
  if (entry.source === 'bill') return 'Bill'
  if (entry.source === 'loan') return 'Loan'
  if (entry.source === 'investment') return 'Investment'
  if (entry.source === 'refund') return 'Refund'
  if (entry.source === 'transfer') return 'Transfer'
  return null
}

/** Show a Refund badge after Particular only when the Refund checkbox is enabled (not for loan/linked sources). */
export function shouldShowRefundBadge(entry: {
  source?: EntrySource | string
  refundApply?: boolean
}): boolean {
  if (entry.refundApply !== true) return false
  if (entry.source === 'loan' || entry.source === 'transfer' || entry.source === 'investment' || entry.source === 'refund') {
    return false
  }
  return true
}
