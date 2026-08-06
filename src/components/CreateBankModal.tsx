import { useEffect, useState } from 'react'
import Modal from './Modal'
import { Field } from './ui'
import { MASTER_CONFIGS, type MasterFieldConfig } from '../pages/masters/masterConfigs'
import * as banksApi from '../api/resources/banks'
import { ApiError } from '../api/client'
import { messageFromApi, fieldErrorsFromApi } from '../lib/apiErrors'
import { blockNegativeNumberKeys, parseNonNegativeInput } from '../lib/numbers'
import { syncMasterLookups } from '../data/masterLookupsSync'
import { useToast } from './Toast'
import type { Bank } from '../types'

const BANK_FIELDS = MASTER_CONFIGS.banks.fields

function emptyBankForm(prefillName?: string): Record<string, string | number> {
  const initial: Record<string, string | number> = {}
  for (const f of BANK_FIELDS) {
    initial[f.name] = f.default ?? (f.type === 'number' ? 0 : '')
  }
  if (prefillName?.trim()) initial.name = prefillName.trim()
  return initial
}

function BankFieldInput({
  field,
  value,
  error,
  onChange,
}: {
  field: MasterFieldConfig
  value: string | number
  error?: string
  onChange: (v: string | number) => void
}) {
  return (
    <Field label={field.label} required={field.required} hint={field.hint} error={error} full={field.full}>
      {field.type === 'text' && (
        <input className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
      )}
      {field.type === 'number' && (
        <input
          className="input"
          type="number"
          min={0}
          step="any"
          value={value ?? ''}
          onKeyDown={blockNegativeNumberKeys}
          onChange={(e) => {
            const raw = e.target.value
            if (raw === '') {
              onChange('')
              return
            }
            const n = parseNonNegativeInput(raw)
            if (n == null) return
            onChange(n)
          }}
        />
      )}
      {field.type === 'textarea' && (
        <textarea className="textarea" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  )
}

interface CreateBankModalProps {
  open: boolean
  onClose: () => void
  /**
   * Optional name to prefill. Omit / leave empty for a blank form
   * (preferred when creating a bank during import mapping).
   */
  initialName?: string
  /** Existing bank names for client-side duplicate check (case-insensitive). */
  existingNames?: string[]
  onCreated: (bank: Bank) => void
}

/** Create-bank dialog using the same fields as Masters → Bank. */
export default function CreateBankModal({
  open,
  onClose,
  initialName,
  existingNames = [],
  onCreated,
}: CreateBankModalProps) {
  const { toast } = useToast()
  const [form, setForm] = useState(() => emptyBankForm())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    // Always start blank unless a non-empty initialName is explicitly provided.
    setForm(emptyBankForm(initialName?.trim() ? initialName : undefined))
    setErrors({})
    setSaving(false)
  }, [open, initialName])

  const setField = (name: string, value: string | number) => {
    setForm((f) => ({ ...f, [name]: value }))
  }

  const validate = (): boolean => {
    const e: Record<string, string> = {}
    for (const f of BANK_FIELDS) {
      if (!f.required) continue
      const v = form[f.name]
      if (f.type === 'number') {
        if (v === '' || v === null || v === undefined || isNaN(Number(v))) e[f.name] = 'Required'
      } else if (!v || String(v).trim() === '') {
        e[f.name] = 'Required'
      }
    }
    const name = String(form.name ?? '').trim().toLowerCase()
    if (name && existingNames.some((n) => n.trim().toLowerCase() === name)) {
      e.name = 'A bank with this name already exists'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const save = async () => {
    if (!validate() || saving) return
    setSaving(true)
    try {
      const created = await banksApi.createBank({
        name: String(form.name).trim(),
        accountName: String(form.accountName ?? '').trim() || undefined,
        accountNumber: String(form.accountNumber).trim(),
        ifsc: String(form.ifsc).trim(),
        branchAddress: String(form.branchAddress ?? '').trim(),
        openingBalance: Number(form.openingBalance) || 0,
        ccLimit: Number(form.ccLimit) || 0,
        notes: String(form.notes ?? '').trim() || undefined,
        status: 'active',
      })
      await syncMasterLookups()
      // Ensure created bank is visible even if lookups lag.
      const { getCollection, replaceCollection } = await import('../data/store')
      const current = getCollection('banks')
      if (!current.some((b) => b.id === created.id)) {
        replaceCollection('banks', [...current, created])
      }
      toast('Bank created')
      onCreated(created)
      onClose()
    } catch (err) {
      const fields = fieldErrorsFromApi(err)
      if (Object.keys(fields).length) setErrors((prev) => ({ ...prev, ...fields }))
      if (err instanceof ApiError && err.status === 403) {
        toast('You do not have permission to create banks', 'error')
      } else {
        toast(messageFromApi(err, 'Could not create bank'), 'error')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Add Bank"
      subtitle="Bank Master"
      size="lg"
      onClose={() => {
        if (!saving) onClose()
      }}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={saving}>
            {saving ? 'Saving…' : 'Create Bank'}
          </button>
        </>
      }
    >
      <div className="form-grid">
        {BANK_FIELDS.map((f) => (
          <BankFieldInput
            key={f.name}
            field={f}
            value={form[f.name]}
            error={errors[f.name]}
            onChange={(v) => setField(f.name, v)}
          />
        ))}
      </div>
    </Modal>
  )
}
