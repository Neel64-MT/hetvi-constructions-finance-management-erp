import type { BillDirection, BillKind } from '../../types'
import type { Lookups } from '../../data/hooks'
import { Field, RadioGroup } from '../../components/ui'
import SearchSelect from '../../components/SearchSelect'
import { toOptions } from '../../lib/refs'
import { computeBill } from '../../lib/calc'
import { formatCurrency } from '../../lib/format'
import { blockNegativeNumberKeys, onNonNegativeChange } from '../../lib/numbers'
import type { BillInput } from '../../lib/bills'

/** Demo uses vendor/site/item FKs; API mode uses vendorId as agencyId + siteName/itemName. */
export type BillFormState = BillInput & {
  siteName?: string
  itemName?: string
}

interface Props {
  direction: BillDirection
  value: BillFormState
  errors: Record<string, string>
  lookups: Lookups
  onChange: (patch: Partial<BillFormState>) => void
  /** When true, date cannot be changed (used on Edit Bill). */
  disableDate?: boolean
  /** API mode: agencies for party; Site/Item use master dropdowns (names sent to API). */
  apiMode?: boolean
}

export default function BillForm({
  direction, value, errors, lookups, onChange, disableDate = false, apiMode = false,
}: Props) {
  const math = computeBill(value)
  const dueLabel = direction === 'inward' ? 'Receivable (cash back)' : 'Payable (cash to give)'
  const set = (patch: Partial<BillFormState>) => onChange(patch)

  const partyError = errors.vendorId || errors.agencyId

  return (
    <div>
      <div className="form-grid form-grid--3">
        <Field label="Date" required error={errors.date} hint={disableDate ? 'Bill date cannot be changed after creation' : undefined}>
          <input
            className="input"
            type="date"
            value={value.date}
            disabled={disableDate}
            onChange={(e) => set({ date: e.target.value })}
          />
        </Field>
        <Field label="Bill Number" required error={errors.billNumber}>
          <input className="input" value={value.billNumber} placeholder="e.g. INW-1001" onChange={(e) => set({ billNumber: e.target.value })} />
        </Field>
        <Field label="Reference" hint="Separate from bill number" error={errors.reference}>
          <input className="input" value={value.reference ?? ''} placeholder="e.g. REF-A1" onChange={(e) => set({ reference: e.target.value })} />
        </Field>

        <Field label="Party / Vendor" error={partyError}>
          <SearchSelect
            options={apiMode
              ? toOptions(lookups.agencies, { selectedId: value.vendorId })
              : toOptions(lookups.vendors, { selectedId: value.vendorId })}
            value={value.vendorId ?? null}
            onChange={(v) => set({ vendorId: v })}
            placeholder="Select party…"
          />
        </Field>
        <Field label="Site" error={errors.siteId || errors.siteName}>
          <SearchSelect
            options={toOptions(lookups.sites, { selectedId: value.siteId, hint: (s) => s.district ?? '' })}
            value={value.siteId ?? null}
            onChange={(v) => {
              const site = lookups.sites.find((s) => s.id === v)
              set({ siteId: v, siteName: site?.name ?? '' })
            }}
            placeholder="Select site…"
          />
        </Field>
        <Field label="Item" error={errors.itemId || errors.itemName}>
          <SearchSelect
            options={toOptions(lookups.items, { selectedId: value.itemId, hint: (it) => it.unit ?? '' })}
            value={value.itemId ?? null}
            onChange={(v) => {
              const item = lookups.items.find((it) => it.id === v)
              set({ itemId: v, itemName: item?.name ?? '' })
            }}
            placeholder="Select item…"
          />
        </Field>

        {direction !== 'inward' && (
        <Field label="Bill Type" required hint="TDS applies to service bills only">
          <RadioGroup<BillKind>
            value={value.billKind}
            onChange={(v) => set({ billKind: v, tdsPercent: v === 'purchase' ? 0 : value.tdsPercent })}
            options={[{ value: 'purchase', label: 'Purchase' }, { value: 'service', label: 'Service' }]}
          />
        </Field>
        )}
        <Field label="Net Amount" required error={errors.netAmount}>
          <input
            className="input"
            type="number"
            min={0}
            step="any"
            value={value.netAmount || ''}
            onKeyDown={blockNegativeNumberKeys}
            onChange={(e) => onNonNegativeChange(e.target.value, (n) => set({ netAmount: n }))}
          />
        </Field>
        <Field label="GST %" hint="Always on full net">
          <input
            className="input"
            type="number"
            min={0}
            step="any"
            value={value.gstPercent || ''}
            onKeyDown={blockNegativeNumberKeys}
            onChange={(e) => onNonNegativeChange(e.target.value, (n) => set({ gstPercent: n }))}
          />
        </Field>

        <Field label="Commission %" hint="Reduces cash back">
          <input
            className="input"
            type="number"
            min={0}
            step="any"
            value={value.commissionPercent || ''}
            onKeyDown={blockNegativeNumberKeys}
            onChange={(e) => onNonNegativeChange(e.target.value, (n) => set({ commissionPercent: n }))}
          />
        </Field>
        {direction !== 'inward' && value.billKind === 'service' && (
          <Field label="TDS %" hint="Deducted on service bills">
            <input
              className="input"
              type="number"
              min={0}
              step="any"
              value={value.tdsPercent || ''}
              onKeyDown={blockNegativeNumberKeys}
              onChange={(e) => onNonNegativeChange(e.target.value, (n) => set({ tdsPercent: n }))}
            />
          </Field>
        )}
        <Field label="Notes" error={errors.notes}>
          <input className="input" value={value.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </div>

      <div className="summary-box" style={{ marginTop: 18 }}>
        <div className="row row--between" style={{ marginBottom: 8 }}>
          <strong>Calculation</strong>
          <span className="faint" style={{ fontSize: 11.5 }}>GST on full net · commission & TDS reduce due</span>
        </div>
        <div className="grid-3" style={{ gap: 10 }}>
          <Readout label="Net Amount" value={formatCurrency(value.netAmount || 0)} />
          <Readout label={`GST (${value.gstPercent || 0}%)`} value={formatCurrency(math.gstAmount)} />
          <Readout label="Total (pay to party)" value={formatCurrency(math.totalAmount)} strong />
          <Readout label={`Commission (${value.commissionPercent || 0}%)`} value={'− ' + formatCurrency(math.commissionAmount)} />
          <Readout label={`TDS (${value.tdsPercent || 0}%)`} value={'− ' + formatCurrency(math.tdsAmount)} />
          <Readout label={dueLabel} value={formatCurrency(math.initialDueAmount)} highlight />
        </div>
      </div>
    </div>
  )
}

function Readout({ label, value, strong, highlight }: { label: string; value: string; strong?: boolean; highlight?: boolean }) {
  return (
    <div style={{
      background: highlight ? 'var(--accent-soft)' : 'var(--surface)',
      border: `1px solid ${highlight ? 'var(--accent)' : 'var(--border)'}`,
      borderRadius: 10, padding: '9px 12px',
    }}>
      <div className="faint" style={{ fontSize: 11 }}>{label}</div>
      <div style={{ fontWeight: strong || highlight ? 800 : 700, color: highlight ? 'var(--accent)' : 'var(--text)', fontSize: highlight ? 17 : 14 }}>{value}</div>
    </div>
  )
}
