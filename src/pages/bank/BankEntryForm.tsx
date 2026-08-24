import type { BankEntry, CapexOpex, FlowType } from '../../types'
import type { Lookups } from '../../data/hooks'
import { Field, RadioGroup } from '../../components/ui'
import SearchSelect from '../../components/SearchSelect'
import MultiSearchSelect from '../../components/MultiSearchSelect'
import { toOptions } from '../../lib/refs'
import { blockNegativeNumberKeys, onNonNegativeChange } from '../../lib/numbers'
import { isApiEnabled } from '../../config/env'

export type BankForm = Partial<BankEntry>

interface Props {
  value: BankForm
  errors: Record<string, string>
  lookups: Lookups
  onChange: (patch: BankForm) => void
}

export default function BankEntryForm({ value, errors, lookups, onChange }: Props) {
  const flow: FlowType = value.flowType ?? 'expense'
  const apiMode = isApiEnabled()
  const showCategories = flow === 'expense'
  const categories = apiMode ? lookups.categories : lookups.expenseCategories
  const subCategories = apiMode ? lookups.subCategories : lookups.expenseSubCategories
  const subOptions = subCategories.filter((s) => s.categoryId === value.categoryId)
  const selectedSubIds =
    value.subCategoryIds ?? (value.subCategoryId ? [value.subCategoryId] : [])

  const set = (patch: BankForm) => onChange(patch)

  return (
    <div className="form-grid">
      <Field label="Date" required error={errors.date}>
        <input className="input" type="date" value={value.date ?? ''} onChange={(e) => set({ date: e.target.value })} />
      </Field>
      <Field label="Particular / Title" error={errors.title}>
        <input className="input" value={value.title ?? ''} placeholder="e.g. Payment for laying work" onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <Field label="Reference" error={errors.reference}>
        <input className="input" value={value.reference ?? ''} placeholder="e.g. REF-A1" onChange={(e) => set({ reference: e.target.value })} />
      </Field>

      <Field label="Type" required error={errors.flowType}>
        <RadioGroup<FlowType>
          value={flow}
          onChange={(v) => set({
            flowType: v,
            entryType: v === 'income' ? 'credit' : 'debit',
            categoryId: null,
            subCategoryId: null,
            subCategoryIds: [],
          })}
          options={[
            { value: 'income', label: 'Income', variant: 'credit' },
            { value: 'expense', label: 'Expense', variant: 'debit' },
          ]}
        />
      </Field>
      <Field label="Amount" required error={errors.amount}>
        <input
          className="input"
          type="number"
          min={0}
          step="any"
          value={value.amount ?? ''}
          onKeyDown={blockNegativeNumberKeys}
          onChange={(e) => onNonNegativeChange(e.target.value, (n) => set({ amount: n }))}
        />
      </Field>

      <Field label="Bank" required error={errors.bankId}>
        <SearchSelect
          options={toOptions(lookups.banks, { selectedId: value.bankId, hint: (b) => b.accountNumber })}
          value={value.bankId ?? null}
          onChange={(v) => set({ bankId: v })}
          placeholder="Select bank…"
        />
      </Field>

      <Field label="CapEx / OpEx / Other" required full error={errors.capexOpex}>
        <RadioGroup<CapexOpex>
          value={value.capexOpex ?? 'other'}
          onChange={(v) => set({ capexOpex: v })}
          options={[
            { value: 'capex', label: 'CapEx' },
            { value: 'opex', label: 'OpEx' },
            { value: 'other', label: 'Other' },
          ]}
        />
      </Field>

      {showCategories && (
        <>
          <Field label="Expense Category" error={errors.categoryId}>
            <SearchSelect
              options={toOptions(categories, { selectedId: value.categoryId })}
              value={value.categoryId ?? null}
              onChange={(v) => set({ categoryId: v, subCategoryId: null, subCategoryIds: [] })}
              placeholder="Select category…"
            />
          </Field>

          <Field
            label="Expense Sub Categories"
            hint={value.categoryId ? 'Select one or more' : 'Select a category first'}
            error={errors.subCategoryIds ?? errors.subCategoryId}
            full
          >
            <MultiSearchSelect
              options={toOptions(subOptions)}
              values={selectedSubIds}
              onChange={(ids) => set({ subCategoryIds: ids, subCategoryId: ids[0] ?? null })}
              disabled={!value.categoryId}
              placeholder="Select sub categories…"
            />
          </Field>
        </>
      )}
      <Field label="Vendor (Contractor)" error={errors.vendorId}>
        <SearchSelect
          options={toOptions(lookups.vendors, { selectedId: value.vendorId })}
          value={value.vendorId ?? null}
          onChange={(v) => set({ vendorId: v })}
          placeholder="Select vendor…"
        />
      </Field>

      <Field label="Site" error={errors.siteId}>
        <SearchSelect
          options={toOptions(lookups.sites, { selectedId: value.siteId, hint: (s) => s.district ?? '' })}
          value={value.siteId ?? null}
          onChange={(v) => set({ siteId: v })}
          placeholder="Select site…"
        />
      </Field>
      <Field label="Payment By" error={errors.paymentByEmployeeId}>
        <SearchSelect
          options={toOptions(lookups.employees, { selectedId: value.paymentByEmployeeId })}
          value={value.paymentByEmployeeId ?? null}
          onChange={(v) => set({ paymentByEmployeeId: v })}
          placeholder="Select employee…"
        />
      </Field>

      <Field label="Paid By" error={errors.paidByEmployeeId}>
        <SearchSelect
          options={toOptions(lookups.employees, { selectedId: value.paidByEmployeeId })}
          value={value.paidByEmployeeId ?? null}
          onChange={(v) => set({ paidByEmployeeId: v })}
          placeholder="Select employee…"
        />
      </Field>
      <Field label="Notes" full>
        <textarea className="textarea" value={value.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
      <label className="row" style={{ gap: 8, alignItems: 'center', flexDirection: 'row', minHeight: 38 }}>
        <input type="checkbox" checked={value.refundApply ?? false} onChange={(e) => set({ refundApply: e.target.checked })} />
        <span className="field__label" style={{ margin: 0 }}>Refund</span>
      </label>
    </div>
  )
}
