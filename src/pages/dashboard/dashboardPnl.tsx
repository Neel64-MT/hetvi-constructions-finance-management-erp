import { useMemo, useState } from 'react'
import { formatNumber, formatPnlDateShort } from '../../lib/format'

export type PnlIncomeRow = { name: string; value: number; siteId?: string; categoryId?: string }

type PnlMergedRow = {
  key: string
  name: string
  siteId?: string
  categoryId?: string
  expense: number
  income: number
}

const HIDE_ZEROS_KEY = 'finerp_pnl_hide_zeros'

function rowKey(row: PnlIncomeRow): string {
  return row.siteId ?? row.categoryId ?? row.name
}

function mergePnlRows(expenseRows: PnlIncomeRow[], incomeRows: PnlIncomeRow[]): PnlMergedRow[] {
  const map = new Map<string, PnlMergedRow>()

  for (const row of expenseRows) {
    const key = rowKey(row)
    const existing = map.get(key)
    if (existing) {
      existing.expense += row.value
      if (!existing.name) existing.name = row.name
      if (!existing.siteId && row.siteId) existing.siteId = row.siteId
      if (!existing.categoryId && row.categoryId) existing.categoryId = row.categoryId
    } else {
      map.set(key, {
        key,
        name: row.name,
        siteId: row.siteId,
        categoryId: row.categoryId,
        expense: row.value,
        income: 0,
      })
    }
  }

  for (const row of incomeRows) {
    const key = rowKey(row)
    const existing = map.get(key)
    if (existing) {
      existing.income += row.value
      if (!existing.name) existing.name = row.name
      if (!existing.siteId && row.siteId) existing.siteId = row.siteId
      if (!existing.categoryId && row.categoryId) existing.categoryId = row.categoryId
    } else {
      map.set(key, {
        key,
        name: row.name,
        siteId: row.siteId,
        categoryId: row.categoryId,
        expense: 0,
        income: row.value,
      })
    }
  }

  return Array.from(map.values())
}

function AmountCell({ value }: { value: number }) {
  const zero = value === 0
  return (
    <td className={`pnl-sheet__num mono${zero ? ' pnl-sheet__zero' : ''}`}>
      {formatNumber(value)}
    </td>
  )
}

export function PnlSheet({
  from,
  to,
  expenseRows,
  incomeRows,
  totalExpense,
  totalIncome,
  profit,
  nameColumnLabel = 'Site',
  onSiteRowClick,
}: {
  from: string
  to: string
  expenseRows: PnlIncomeRow[]
  incomeRows: PnlIncomeRow[]
  totalExpense: number
  totalIncome: number
  profit: number
  /** Column header for the name column ("Site" or "Category"). */
  nameColumnLabel?: string
  /** Drill into a site from either expense or income row (same behavior). */
  onSiteRowClick?: (siteId: string) => void
}) {
  const [hideZeros, setHideZeros] = useState(() => {
    try {
      const stored = localStorage.getItem(HIDE_ZEROS_KEY)
      return stored === null ? true : stored === '1'
    } catch {
      return true
    }
  })

  const merged = useMemo(
    () => mergePnlRows(expenseRows, incomeRows),
    [expenseRows, incomeRows],
  )

  const visibleRows = useMemo(
    () => (hideZeros ? merged.filter((r) => r.expense !== 0 || r.income !== 0) : merged),
    [merged, hideZeros],
  )

  const setHideZerosPersist = (next: boolean) => {
    setHideZeros(next)
    try {
      localStorage.setItem(HIDE_ZEROS_KEY, next ? '1' : '0')
    } catch {
      /* ignore quota / private mode */
    }
  }

  const rangeLabel = `${formatPnlDateShort(from)} to ${formatPnlDateShort(to)}`

  return (
    <div className="pnl-sheet">
      <div className="pnl-sheet__toolbar">
        <label className="pnl-sheet__filter">
          <input
            type="checkbox"
            checked={hideZeros}
            onChange={(e) => setHideZerosPersist(e.target.checked)}
          />
          Hide zero balances
        </label>
      </div>
      <table className="pnl-sheet__table">
        <caption>{rangeLabel}</caption>
        <thead>
          <tr>
            <th scope="col">{nameColumnLabel}</th>
            <th scope="col" className="pnl-sheet__num">Expense</th>
            <th scope="col" className="pnl-sheet__num">Income</th>
          </tr>
        </thead>
        <tbody>
          {visibleRows.length === 0 ? (
            <tr>
              <td colSpan={3} className="pnl-sheet__empty">
                {merged.length === 0
                  ? 'No expense or income in this period.'
                  : 'No non-zero balances in this period.'}
              </td>
            </tr>
          ) : (
            visibleRows.map((row) => {
              const canDrill = Boolean(onSiteRowClick && row.siteId)
              return (
                <tr key={row.key}>
                  <td>
                    <div className="pnl-sheet__name">
                      {canDrill ? (
                        <button
                          type="button"
                          className="pnl-sheet__link pnl-sheet__name-text"
                          onClick={() => onSiteRowClick!(row.siteId!)}
                        >
                          {row.name}
                        </button>
                      ) : (
                        <span className="pnl-sheet__name-text">{row.name}</span>
                      )}
                      <span className="pnl-sheet__leader" aria-hidden />
                    </div>
                  </td>
                  <AmountCell value={row.expense} />
                  <AmountCell value={row.income} />
                </tr>
              )
            })
          )}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td className={`pnl-sheet__num mono${totalExpense === 0 ? ' pnl-sheet__zero' : ''}`}>
              {formatNumber(totalExpense)}
            </td>
            <td className={`pnl-sheet__num mono${totalIncome === 0 ? ' pnl-sheet__zero' : ''}`}>
              {formatNumber(totalIncome)}
            </td>
          </tr>
          <tr className="pnl-sheet__profit">
            <th scope="row">Profit</th>
            <td
              className={`pnl-sheet__num mono${profit === 0 ? ' pnl-sheet__zero' : ''}`}
              colSpan={2}
            >
              {formatNumber(profit)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
