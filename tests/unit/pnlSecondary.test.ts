import { describe, expect, it } from 'vitest'
import {
  PNL_MISCELLANEOUS_ID,
  PNL_MISCELLANEOUS_NAME,
  pnlBySiteAndCategory,
  pnlForSite,
} from '../../src/lib/calc'

const sites = [{ id: 'site-1', name: 'Main Camp', status: 'active' }]
const secondarySites = [{ name: 'Inhona', siteId: 'site-1' }]

describe('P&L Secondary → Miscellaneous Expense', () => {
  it('excludes secondary-site ledger expense and counts bill commission on site summary', () => {
    const summary = pnlBySiteAndCategory(
      [
        {
          date: '2026-08-10',
          amount: 10_000,
          entryType: 'debit',
          flowType: 'expense',
          siteId: 'site-1',
          refSiteId: 'sec-1',
        },
        {
          date: '2026-08-11',
          amount: 5_000,
          entryType: 'debit',
          flowType: 'expense',
          siteId: 'site-1',
        },
      ],
      [],
      sites,
      {},
      '2026-08-01',
      '2026-08-31',
      [{ date: '2026-08-10', commissionAmount: 2_000, siteName: 'Inhona' }],
      {},
      secondarySites,
    )

    const row = summary.expenseBySite.find((r) => r.siteId === 'site-1')
    expect(row?.value).toBe(7_000)
    expect(summary.totalExpense).toBe(7_000)
  })

  it('shows bill commission as Miscellaneous Expense on site category drill-down', () => {
    const sheet = pnlForSite(
      'site-1',
      [
        {
          date: '2026-08-10',
          amount: 10_000,
          entryType: 'debit',
          flowType: 'expense',
          siteId: 'site-1',
          refSiteId: 'sec-1',
          categoryId: 'cat-cement',
        },
        {
          date: '2026-08-11',
          amount: 5_000,
          entryType: 'debit',
          flowType: 'expense',
          siteId: 'site-1',
          categoryId: 'cat-cement',
        },
      ],
      [],
      { 'cat-cement': 'Cement' },
      {},
      '2026-08-01',
      '2026-08-31',
      [{ date: '2026-08-10', commissionAmount: 2_000, siteName: 'Inhona' }],
      sites,
      secondarySites,
    )

    expect(sheet.expenseByCategory.find((r) => r.categoryId === 'cat-cement')?.value).toBe(5_000)
    const misc = sheet.expenseByCategory.find((r) => r.categoryId === PNL_MISCELLANEOUS_ID)
    expect(misc?.name).toBe(PNL_MISCELLANEOUS_NAME)
    expect(misc?.value).toBe(2_000)
    expect(sheet.totalExpense).toBe(7_000)
  })
})
