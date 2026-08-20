import { useMemo, useState } from 'react'
import { AlertTriangle, Landmark, Plus } from 'lucide-react'
import CreateBankModal from './CreateBankModal'
import { Field } from './ui'
import SearchSelect from './SearchSelect'
import { useCollection } from '../data/hooks'
import { toOptions } from '../lib/refs'
import type { UnresolvedBankAlias } from '../api/bankEntryImportTypes'
import { useAuth } from '../context/AuthContext'
import { canWriteMasters } from '../lib/permissions'
import { useToast } from './Toast'
import { getCollection, replaceCollection } from '../data/store'
import type { Bank } from '../types'

interface BankEntryImportBankMappingProps {
  unresolvedBanks: UnresolvedBankAlias[]
  disabled?: boolean
  busy?: boolean
  onSubmit: (mappings: { alias: string; bankId: string }[]) => Promise<void>
}

export default function BankEntryImportBankMapping({
  unresolvedBanks,
  disabled,
  busy,
  onSubmit,
}: BankEntryImportBankMappingProps) {
  const banks = useCollection('banks')
  const { toast } = useToast()
  const { user } = useAuth()
  const canCreateBank = canWriteMasters(user)
  const activeBanks = banks.filter((b) => b.status === 'active')

  const [selections, setSelections] = useState<Record<string, string | null>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [createBankOpen, setCreateBankOpen] = useState(false)
  const [createForAlias, setCreateForAlias] = useState<string | null>(null)

  const aliases = useMemo(
    () => unresolvedBanks.map((u) => u.alias),
    [unresolvedBanks],
  )

  const openCreateBank = (alias: string) => {
    if (!canCreateBank) {
      toast('You do not have permission to create banks', 'error')
      return
    }
    setCreateForAlias(alias)
    setCreateBankOpen(true)
  }

  const assignBank = (alias: string, bankId: string) => {
    setSelections((prev) => ({ ...prev, [alias]: bankId }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next[alias]
      return next
    })
  }

  const ensureBankInDropdown = (bank: Bank) => {
    const current = getCollection('banks')
    if (current.some((b) => b.id === bank.id)) return
    replaceCollection('banks', [...current, bank])
  }

  const submit = async () => {
    const nextErrors: Record<string, string> = {}
    const mappings: { alias: string; bankId: string }[] = []
    for (const alias of aliases) {
      const bankId = selections[alias]
      if (!bankId) {
        nextErrors[alias] = 'Select a bank'
        continue
      }
      mappings.push({ alias, bankId })
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    await onSubmit(mappings)
  }

  if (aliases.length === 0) {
    return (
      <div className="muted" style={{ fontSize: 13 }}>
        All Bank Types are mapped. Click Resume to continue the import.
      </div>
    )
  }

  return (
    <>
      <div style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 6, marginBottom: 10, color: 'var(--orange)', fontSize: 13 }}>
          <AlertTriangle size={15} />
          These Bank Type values from the Excel were not found. Select an existing bank or create a new one.
        </div>
        <div className="form-grid" style={{ gap: 12 }}>
          {unresolvedBanks.map((u) => (
            <Field
              key={u.alias}
              label={`Bank Type: ${u.alias} (${u.rowCount} row${u.rowCount === 1 ? '' : 's'})`}
              required
              error={errors[u.alias]}
              full
              hint={
                u.sampleRows?.length
                  ? `Sample Excel rows: ${u.sampleRows.slice(0, 5).join(', ')}`
                  : undefined
              }
            >
              <div className="row" style={{ gap: 8, alignItems: 'stretch' }}>
                <span className="row" style={{ alignItems: 'center' }} title="Map to existing bank">
                  <Landmark size={16} />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <SearchSelect
                    options={toOptions(activeBanks, { selectedId: selections[u.alias] ?? null })}
                    value={selections[u.alias] ?? null}
                    onChange={(v) => {
                      if (v) assignBank(u.alias, v)
                      else {
                        setSelections((prev) => ({ ...prev, [u.alias]: null }))
                      }
                    }}
                    placeholder="Select existing bank…"
                    disabled={disabled || busy}
                    onCreateOption={canCreateBank ? () => openCreateBank(u.alias) : undefined}
                    createOptionLabel={() => `Create new bank for “${u.alias}”`}
                  />
                </div>
                {canCreateBank && (
                  <button
                    type="button"
                    className="btn"
                    disabled={disabled || busy}
                    title="Create new bank"
                    onClick={() => openCreateBank(u.alias)}
                  >
                    <Plus size={16} /> New bank
                  </button>
                )}
              </div>
            </Field>
          ))}
        </div>
      </div>
      <button
        type="button"
        className="btn btn--primary"
        disabled={disabled || busy}
        onClick={() => void submit()}
      >
        {busy ? 'Saving…' : 'Apply mappings & resume'}
      </button>

      {canCreateBank && (
        <CreateBankModal
          open={createBankOpen}
          onClose={() => {
            setCreateBankOpen(false)
            setCreateForAlias(null)
          }}
          initialName={createForAlias ?? undefined}
          existingNames={banks.map((b) => b.name)}
          onCreated={(bank) => {
            ensureBankInDropdown(bank)
            if (createForAlias) assignBank(createForAlias, bank.id)
          }}
        />
      )}
    </>
  )
}
