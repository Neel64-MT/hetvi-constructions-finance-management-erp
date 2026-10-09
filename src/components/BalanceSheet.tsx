import type { BalanceSheetData, BalanceSheetSection } from '../lib/calc'
import { formatNumber, formatPnlDateShort } from '../lib/format'

interface BalanceSheetProps {
  from: string
  to: string
  data: BalanceSheetData
}

function SectionBlock({
  section,
  showTotalLabel,
  blankTotal,
}: {
  section: BalanceSheetSection
  showTotalLabel?: string
  /** Keep total-row height/spacing without showing label or amount. */
  blankTotal?: boolean
}) {
  return (
    <div className="bs-section">
      <div className="bs-section__head">
        <span>{section.title}</span>
        <span className="mono">{formatNumber(section.total)}</span>
      </div>
      <div className="bs-section__body">
        {section.lines.length === 0 ? (
          <div className="bs-section__empty">No entries.</div>
        ) : (
          section.lines.map((line) => (
            <div className="bs-section__row" key={line.id ?? line.name}>
              <span className="bs-section__indent">{line.name}</span>
              <span className="mono">{formatNumber(line.value)}</span>
              <span />
            </div>
          ))
        )}
      </div>
      {blankTotal ? (
        <div className="bs-section__foot bs-section__foot--blank" aria-hidden>
          <span />
          <span />
          <span />
        </div>
      ) : showTotalLabel ? (
        <div className="bs-section__foot">
          <span>{showTotalLabel}</span>
          <span />
          <span className="mono">{formatNumber(section.total)}</span>
        </div>
      ) : null}
    </div>
  )
}

export default function BalanceSheet({ from, to, data }: BalanceSheetProps) {
  return (
    <div className="bs-sheet">
      {!data.balanced ? (
        <div className="bs-sheet__warn">
          Balance check: Assets and Liabilities differ by {formatNumber(Math.abs(data.difference))}
          {data.difference > 0 ? ' (assets higher)' : ' (liabilities higher)'}.
        </div>
      ) : null}

      <div className="bs-sheet__header">
        <div className="bs-sheet__range">
          {formatPnlDateShort(from)} to {formatPnlDateShort(to)}
        </div>
      </div>

      <div className="bs-sheet__columns">
        <div className="bs-sheet__col">
          <div className="bs-sheet__col-head">Liability</div>
          <SectionBlock section={data.capital} blankTotal />
          <SectionBlock section={data.bankLoans} blankTotal />
          <SectionBlock section={data.partyLoans} blankTotal />
          <div className="bs-sheet__col-foot">
            <div className="bs-sheet__grand">
              <span>Total Liabilities</span>
              <span />
              <span className="mono">{formatNumber(data.totalLiabilities)}</span>
            </div>
            <div className="bs-section bs-section--single">
              <div className="bs-section__row bs-section__row--profit">
                <span>Profit</span>
                <span className="mono">{formatNumber(data.profit)}</span>
                <span />
              </div>
            </div>
          </div>
        </div>

        <div className="bs-sheet__col">
          <div className="bs-sheet__col-head">Assets</div>
          <SectionBlock section={data.fixedAssets} blankTotal />
          <SectionBlock section={data.balances} blankTotal />
          <SectionBlock section={data.loansGiven} blankTotal />
          <SectionBlock section={data.secondaryAssets} blankTotal />
          <div className="bs-sheet__col-foot">
            <div className="bs-sheet__grand">
              <span>Total Assets</span>
              <span />
              <span className="mono">{formatNumber(data.totalAssets)}</span>
            </div>
            {/* Mirrors the Profit row opposite so both grand totals stay on one line. */}
            <div className="bs-section bs-section--single" aria-hidden>
              <div className="bs-section__row bs-section__row--profit">
                <span>&nbsp;</span>
                <span />
                <span />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
