import { describe, expect, it } from 'vitest'
import { commissionPercentFromAmount, computeBill } from '../../src/lib/calc'

/** Mirrors BillForm: an entered commission amount is stored as a % of Net Amount. */
function roundTrip(amount: number, netAmount: number) {
  const commissionPercent = commissionPercentFromAmount(amount, netAmount)
  const math = computeBill({ netAmount, commissionPercent })
  return { commissionPercent, commissionAmount: math.commissionAmount }
}

describe('commission amount entered on Net Amount', () => {
  it('keeps the entered amount when the % is non-terminating', () => {
    expect(roundTrip(10, 1110).commissionAmount).toBe(10)
    expect(roundTrip(10, 999).commissionAmount).toBe(10)
    expect(roundTrip(10, 12345).commissionAmount).toBe(10)
    expect(roundTrip(250.75, 3000).commissionAmount).toBe(250.75)
  })

  it('stores the % with at most 4 decimals', () => {
    expect(roundTrip(10, 1110).commissionPercent).toBe(0.9009)
  })

  it('returns 0 when there is no net amount to take a % of', () => {
    expect(commissionPercentFromAmount(10, 0)).toBe(0)
  })
})

describe('commission % entered directly', () => {
  it.each([
    [100000, 5, 5000, 95000],
    [200000, 3, 6000, 194000],
    [1000, 0, 0, 1000],
  ])('net %d at %d%% → commission %d, receivable %d', (net, pct, commission, receivable) => {
    const math = computeBill({ netAmount: net, commissionPercent: pct })
    expect(math.commissionAmount).toBe(commission)
    expect(math.initialDueAmount).toBe(receivable)
    expect(math.totalAmount).toBe(net)
  })
})
