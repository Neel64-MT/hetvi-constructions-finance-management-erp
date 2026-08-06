import { describe, expect, it } from 'vitest'
import {
  canRefundEntry,
  isBillReceipt,
  isManualEditable,
  isOperatingExpense,
  linkedEntryLabel,
  shouldShowRefundBadge,
} from '../../src/lib/financeEntryGuards'

describe('financeEntryGuards', () => {
  it('treats manual and import as editable', () => {
    expect(isManualEditable('manual')).toBe(true)
    expect(isManualEditable('import')).toBe(true)
    expect(isManualEditable('transfer')).toBe(false)
    expect(isManualEditable('refund')).toBe(false)
  })

  it('keeps partial refunds actionable and hides fully refunded expenses', () => {
    const expense = {
      entryClass: 'operating',
      flowType: 'expense',
      entryType: 'debit',
      source: 'manual',
      refundApply: true,
    }
    expect(canRefundEntry({ ...expense, refundEligible: true, remainingRefundable: 25 })).toBe(true)
    expect(canRefundEntry({ ...expense, refundEligible: false, remainingRefundable: 25 })).toBe(false)
    expect(canRefundEntry({ ...expense, refundEligible: true, remainingRefundable: 0, isFullyRefunded: true })).toBe(false)
    expect(canRefundEntry({ ...expense, refundApply: false, remainingRefundable: 25 })).toBe(false)
  })

  it('allows refunds on bill settlement receipts that opted in', () => {
    const receipt = {
      entryClass: 'operating',
      flowType: 'income',
      entryType: 'credit',
      source: 'bill',
    }
    expect(isBillReceipt(receipt)).toBe(true)
    expect(canRefundEntry({ ...receipt, refundEligible: true, remainingRefundable: 500 })).toBe(true)
    expect(canRefundEntry({ ...receipt, refundEligible: false, remainingRefundable: 500 })).toBe(false)
    expect(
      canRefundEntry({
        ...receipt,
        source: 'manual',
        refundApply: true,
        refundEligible: true,
      }),
    ).toBe(true)
    expect(
      canRefundEntry({
        ...receipt,
        source: 'manual',
        refundApply: false,
        refundEligible: true,
      }),
    ).toBe(false)
    expect(
      canRefundEntry({ ...receipt, source: 'refund', refundOfEntryId: 'x', refundEligible: true }),
    ).toBe(false)
    expect(canRefundEntry({ ...receipt, source: 'refund', refundEligible: true })).toBe(false)
  })

  it('identifies operating expense entries', () => {
    expect(
      isOperatingExpense({ entryClass: 'operating', flowType: 'expense', entryType: 'debit' }),
    ).toBe(true)
    expect(
      isOperatingExpense({ entryClass: 'transfer', flowType: null, entryType: 'debit' }),
    ).toBe(false)
  })

  it('labels linked entries', () => {
    expect(linkedEntryLabel({ source: 'refund', refundOfEntryId: 'x' })).toBe('Refund')
    expect(linkedEntryLabel({ source: 'transfer', transferId: 'x' })).toBe('Transfer')
    expect(linkedEntryLabel({ source: 'manual' })).toBe(null)
  })

  it('shows Refund badge only when Refund checkbox is enabled', () => {
    expect(shouldShowRefundBadge({ refundApply: true })).toBe(true)
    expect(shouldShowRefundBadge({ refundApply: false })).toBe(false)
    expect(shouldShowRefundBadge({})).toBe(false)
    expect(shouldShowRefundBadge({ refundApply: true, source: 'loan' })).toBe(false)
    expect(shouldShowRefundBadge({ refundApply: true, source: 'transfer' })).toBe(false)
  })
})
