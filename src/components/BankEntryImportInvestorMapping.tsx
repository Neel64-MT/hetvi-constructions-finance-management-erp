import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Plus } from 'lucide-react'
import Modal from './Modal'
import { Field } from './ui'
import SearchSelect from './SearchSelect'
import { toOptions } from '../lib/refs'
import type { UnresolvedVendorAlias } from '../api/bankEntryImportTypes'
import { useAuth } from '../context/AuthContext'
import { canWriteInvestments } from '../lib/permissions'
import { useToast } from './Toast'
import * as investorsApi from '../api/resources/investors'
import { isApiEnabled } from '../config/env'

interface BankEntryImportInvestorMappingProps {
  unresolvedInvestors: UnresolvedVendorAlias[]
  disabled?: boolean
  busy?: boolean
  onSubmit: (payload: { investorMappings: Array<{ alias: string; investorId: string }> }) => Promise<void>
}

type NamedOption = { id: string; name: string; status: string }

function phoneDigits(s: string): string {
  return s.replace(/\D/g, '')
}

export default function BankEntryImportInvestorMapping({
  unresolvedInvestors,
  disabled,
  busy,
  onSubmit,
}: BankEntryImportInvestorMappingProps) {
  const { toast } = useToast()
  const { user } = useAuth()
  const canCreate = canWriteInvestments(user)

  const [investors, setInvestors] = useState<NamedOption[]>([])
  const [selections, setSelections] = useState<Record<string, string | null>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [createOpen, setCreateOpen] = useState(false)
  const [createAlias, setCreateAlias] = useState('')
  const [createName, setCreateName] = useState('')
  const [createPhone, setCreatePhone] = useState('')
  const [creating, setCreating] = useState(false)
  const [loadingMasters, setLoadingMasters] = useState(false)

  const activeInvestors = useMemo(
    () => investors.filter((v) => v.status === 'active' || !v.status),
    [investors],
  )

  const refreshInvestors = useCallback(async () => {
    if (!isApiEnabled()) return
    setLoadingMasters(true)
    try {
      const result = await investorsApi.listInvestors({
        page: 1,
        limit: 200,
        status: 'active',
        sortBy: 'name',
        sortOrder: 'asc',
      })
      setInvestors(result.items.map((r) => ({ id: r.id, name: r.name, status: r.status || 'active' })))
    } catch {
      toast('Could not load investors', 'warning')
    } finally {
      setLoadingMasters(false)
    }
  }, [toast])

  useEffect(() => {
    void refreshInvestors()
  }, [refreshInvestors])

  const openCreate = (alias: string) => {
    if (!canCreate) {
      toast('You do not have permission to create investors', 'error')
      return
    }
    setCreateAlias(alias)
    setCreateName(alias)
    setCreatePhone('')
    setCreateOpen(true)
  }

  const assignInvestor = (alias: string, id: string) => {
    setSelections((prev) => ({ ...prev, [alias]: id }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next[alias]
      return next
    })
  }

  const createInvestor = async () => {
    const name = createName.trim()
    const phone = createPhone.trim()
    if (!name) return
    if (phoneDigits(phone).length < 10) {
      toast('Enter a valid phone (at least 10 digits)', 'error')
      return
    }
    setCreating(true)
    try {
      const created = await investorsApi.createInvestor({ name, phone })
      await refreshInvestors()
      assignInvestor(createAlias, created.id)
      toast(`Created investor ${name}`, 'success')
      setCreateOpen(false)
    } catch {
      toast('Could not create investor', 'error')
    } finally {
      setCreating(false)
    }
  }

  const submit = async () => {
    const nextErrors: Record<string, string> = {}
    const investorMappings: { alias: string; investorId: string }[] = []

    for (const u of unresolvedInvestors) {
      const investorId = selections[u.alias]
      if (!investorId) {
        nextErrors[u.alias] = 'Select an investor'
        continue
      }
      investorMappings.push({ alias: u.alias, investorId })
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    await onSubmit({ investorMappings })
  }

  if (unresolvedInvestors.length === 0) return null

  return (
    <>
      <div style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 6, marginBottom: 10, color: 'var(--orange)', fontSize: 13 }}>
          <AlertTriangle size={15} />
          These Party Names from Investment/UPAD rows were not found in the investor master. Map each
          alias to the same investor when they are the same person. Creating an investor requires name
          and phone.
        </div>
        <div className="form-grid" style={{ gap: 12 }}>
          {unresolvedInvestors.map((u) => (
            <Field
              key={u.alias}
              label={`Investor: ${u.alias} (${u.rowCount} row${u.rowCount === 1 ? '' : 's'})`}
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
                <div style={{ flex: 1, minWidth: 0 }}>
                  <SearchSelect
                    options={toOptions(activeInvestors, { selectedId: selections[u.alias] ?? null })}
                    value={selections[u.alias] ?? null}
                    onChange={(v) => {
                      if (v) assignInvestor(u.alias, v)
                      else setSelections((prev) => ({ ...prev, [u.alias]: null }))
                    }}
                    placeholder={
                      loadingMasters
                        ? 'Loading investors…'
                        : activeInvestors.length === 0
                          ? 'No investors yet — create with + New'
                          : 'Select existing investor…'
                    }
                    disabled={disabled || busy || loadingMasters}
                    onCreateOption={canCreate ? () => openCreate(u.alias) : undefined}
                    createOptionLabel={() => `Create "${u.alias}"`}
                  />
                </div>
                {canCreate && (
                  <button
                    type="button"
                    className="btn"
                    disabled={disabled || busy}
                    title="Create new investor"
                    onClick={() => openCreate(u.alias)}
                  >
                    <Plus size={16} /> New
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
        disabled={disabled || busy || loadingMasters}
        onClick={() => void submit()}
      >
        {busy ? 'Saving…' : 'Apply investor mappings & resume'}
      </button>

      <Modal
        open={createOpen}
        title="Create Investor"
        subtitle={`For Excel party "${createAlias}"`}
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={creating || !createName.trim() || phoneDigits(createPhone).length < 10}
              onClick={() => void createInvestor()}
            >
              {creating ? 'Creating…' : 'Create'}
            </button>
          </>
        }
      >
        <Field label="Investor Name" required>
          <input
            className="input"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            placeholder="Investor name"
          />
        </Field>
        <Field label="Phone Number" required hint="At least 10 digits. Must be unique.">
          <input
            className="input"
            value={createPhone}
            onChange={(e) => setCreatePhone(e.target.value)}
            placeholder="Phone"
          />
        </Field>
      </Modal>
    </>
  )
}
