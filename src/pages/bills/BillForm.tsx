import { useState } from 'react'
import type { BillDirection, BillKind } from '../../types'
import type { Lookups } from '../../data/hooks'
import { Field, RadioGroup } from '../../components/ui'
import SearchSelect from '../../components/SearchSelect'
import { toOptions } from '../../lib/refs'
import { computeBill, commissionPercentFromAmount } from '../../lib/calc'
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
  // Commission Amount is derived from commissionPercent, so keep what is being typed
  // until the field is left — otherwise every keystroke is replaced by the derived value.
  const [commissionAmountDraft, setCommissionAmountDraft] = useState<string | null>(null)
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
        <Field label="Reference" error={errors.reference}>
          <input className="input" value={value.reference ?? ''} placeholder="e.g. REF-A1" onChange={(e) => set({ reference: e.target.value })} />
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
        <Field label="Party / Vendor" error={partyError}>
          <SearchSelect
            options={apiMode
              ? toOptions(lookups.agencies, { selectedId: value.vendorId })
              : toOptions(lookups.vendors, { selectedId: value.vendorId })}
            value={value.vendorId ?? null}
            onChange={(v) => set({ vendorId: v })}
            placeholder={apiMode ? 'Select party…' : 'Select vendor…'}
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

        {direction !== 'inward' && (
        <Field label="Bill Type" required>
          <RadioGroup<BillKind>
            value={value.billKind}
            onChange={(v) => set({ billKind: v })}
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
        <Field label="Commission Amount" hint="Of Net Amount">
          <input
            className="input"
            type="number"
            min={0}
            step="any"
            value={commissionAmountDraft ?? (math.commissionAmount || '')}
            onKeyDown={blockNegativeNumberKeys}
            onChange={(e) => onNonNegativeChange(e.target.value, (amount) => {
              setCommissionAmountDraft(e.target.value)
              set({ commissionPercent: commissionPercentFromAmount(amount, value.netAmount || 0) })
            })}
            onBlur={() => setCommissionAmountDraft(null)}
          />
        </Field>
        <Field label="Commission %">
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
        <Field label="Notes" error={errors.notes}>
          <input className="input" value={value.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
        <label
          className="row"
          style={{ gap: 8, alignItems: 'center', flexDirection: 'row', minHeight: 38 }}
        >
          <input
            type="checkbox"
            checked={value.refundApply}
            onChange={(e) => set({ refundApply: e.target.checked })}
          />
          <span className="field__label" style={{ margin: 0 }}>Refund</span>
        </label>
      </div>

      <div className="summary-box" style={{ marginTop: 18 }}>
        <div className="row row--between" style={{ marginBottom: 8 }}>
          <strong>Calculation</strong>
          <span className="faint" style={{ fontSize: 11.5 }}>Commission on net amount</span>
        </div>
        <div className="grid-3" style={{ gap: 10 }}>
          <Readout label="Net Amount" value={formatCurrency(value.netAmount || 0)} strong />
          <Readout label={`Commission (${value.commissionPercent || 0}% on Net Amount)`} value={'− ' + formatCurrency(math.commissionAmount)} />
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
