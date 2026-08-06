import { describe, expect, it } from 'vitest'
import { commissionPercentFromAmount, computeBill } from '../../src/lib/calc'

/** Mirrors BillForm: an entered commission amount is stored as a % of the base. */
function roundTrip(
  amount: number,
  netAmount: number,
  gstPercent: number,
  commissionBase: 'net' | 'total',
) {
  const commissionPercent = commissionPercentFromAmount(amount, netAmount, gstPercent, commissionBase)
  const math = computeBill({ netAmount, gstPercent, commissionPercent, tdsPercent: 0, commissionBase })
  return { commissionPercent, commissionAmount: math.commissionAmount }
}

describe('commission amount entered on the Total Amount base', () => {
  it('keeps 10 as 10 when the base makes the % non-terminating', () => {
    expect(roundTrip(10, 1110, 0, 'total').commissionAmount).toBe(10)
    expect(roundTrip(10, 1000, 11, 'total').commissionAmount).toBe(10)
    expect(roundTrip(10, 999, 0, 'total').commissionAmount).toBe(10)
    expect(roundTrip(10, 12345, 0, 'total').commissionAmount).toBe(10)
  })

  it('keeps the entered amount on the Net Amount base too', () => {
    expect(roundTrip(10, 1110, 18, 'net').commissionAmount).toBe(10)
    expect(roundTrip(250.75, 3000, 5, 'net').commissionAmount).toBe(250.75)
  })

  it('stores the % with at most 4 decimals', () => {
    const { commissionPercent } = roundTrip(10, 1110, 0, 'total')
    expect(commissionPercent).toBe(0.9009)
  })

  it('returns 0 when there is no base to take a % of', () => {
    expect(commissionPercentFromAmount(10, 0, 0, 'total')).toBe(0)
  })
})

describe('commission % entered directly', () => {
  it('applies the % to the total including GST', () => {
    expect(computeBill({
      netAmount: 1000, gstPercent: 18, commissionPercent: 5, tdsPercent: 0, commissionBase: 'total',
    }).commissionAmount).toBe(59)
  })

  it('applies the % to net on the net base', () => {
    expect(computeBill({
      netAmount: 1000, gstPercent: 18, commissionPercent: 5, tdsPercent: 0, commissionBase: 'net',
    }).commissionAmount).toBe(50)
  })
})
