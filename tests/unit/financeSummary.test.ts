import { describe, expect, it } from 'vitest'
import type { FinanceListSummary } from '../../src/api/financeTypes'

/** Mirrors useServerRegister periodTotals mapping from list summary. */
function periodTotalsFromSummary(summary?: FinanceListSummary) {
  return {
    totalIncome: summary?.incomeTotal ?? 0,
    totalExpense: summary?.expenseTotal ?? 0,
    incomeCount: summary?.incomeCount ?? 0,
    expenseCount: summary?.expenseCount ?? 0,
  }
}

describe('periodTotalsFromSummary', () => {
  it('reads Phase 10 summary fields', () => {
    expect(
      periodTotalsFromSummary({
        currentBalance: 100,
        incomeTotal: 500,
        expenseTotal: 200,
        incomeCount: 3,
        expenseCount: 2,
      }),
    ).toEqual({
      totalIncome: 500,
      totalExpense: 200,
      incomeCount: 3,
      expenseCount: 2,
    })
  })

  it('defaults when summary missing', () => {
    expect(periodTotalsFromSummary(undefined)).toEqual({
      totalIncome: 0,
      totalExpense: 0,
      incomeCount: 0,
      expenseCount: 0,
    })
  })
})
