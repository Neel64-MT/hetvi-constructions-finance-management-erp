import { formatNumber, formatPnlDateShort } from '../../lib/format'

export type PnlIncomeRow = { name: string; value: number; siteId?: string; categoryId?: string }

export function PnlSheet({
  from,
  to,
  expenseRows,
  incomeRows,
  totalExpense,
  totalIncome,
  profit,
  onSiteRowClick,
}: {
  from: string
  to: string
  expenseRows: PnlIncomeRow[]
  incomeRows: PnlIncomeRow[]
  totalExpense: number
  totalIncome: number
  profit: number
  /** Drill into a site from either expense or income row (same behavior). */
  onSiteRowClick?: (siteId: string) => void
}) {
  const handleSiteClick = onSiteRowClick
    ? (row: PnlIncomeRow) => {
        if (row.siteId) onSiteRowClick(row.siteId)
      }
    : undefined

  return (
    <div className="pnl-sheet">
      <div className="pnl-sheet__range">
        {formatPnlDateShort(from)} to {formatPnlDateShort(to)}
      </div>
      <div className="pnl-sheet__grid">
        <PnlPanel
          title="Expense"
          total={totalExpense}
          rows={expenseRows}
          emptyLabel="No expense in this period."
          onRowClick={handleSiteClick}
        />
        <PnlPanel
          title="Income"
          total={totalIncome}
          rows={incomeRows}
          emptyLabel="No income in this period."
          onRowClick={handleSiteClick}
        />
      </div>
      <div className="pnl-sheet__profit">
        <span>Profit</span>
        <span className="mono">{formatNumber(profit)}</span>
      </div>
    </div>
  )
}

function PnlPanel({
  title,
  total,
  rows,
  emptyLabel,
  onRowClick,
}: {
  title: string
  total: number
  rows: PnlIncomeRow[]
  emptyLabel: string
  onRowClick?: (row: PnlIncomeRow) => void
}) {
  return (
    <div className="pnl-sheet__panel">
      <div className="pnl-sheet__panel-head">
        <span>{title}</span>
        <span className="mono">{formatNumber(total)}</span>
      </div>
      <div className="pnl-sheet__panel-body">
        {rows.length === 0 ? (
          <div className="pnl-sheet__empty">{emptyLabel}</div>
        ) : (
          rows.map((row) => (
            <div
              key={row.siteId ?? row.categoryId ?? row.name}
              className={`pnl-sheet__row${onRowClick && row.siteId ? ' pnl-sheet__row--clickable' : ''}`}
              role={onRowClick && row.siteId ? 'button' : undefined}
              tabIndex={onRowClick && row.siteId ? 0 : undefined}
              onClick={onRowClick && row.siteId ? () => onRowClick(row) : undefined}
              onKeyDown={onRowClick && row.siteId ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRowClick(row) }
              } : undefined}
            >
              <span className={onRowClick && row.siteId ? 'pnl-sheet__link' : undefined}>{row.name}</span>
              <span className="mono">{formatNumber(row.value)}</span>
            </div>
          ))
        )}
      </div>
      <div className="pnl-sheet__panel-foot">
        <span>Total</span>
        <span className="mono">{formatNumber(total)}</span>
      </div>
    </div>
  )
}
