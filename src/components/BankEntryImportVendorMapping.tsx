import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Plus } from 'lucide-react'
import Modal from './Modal'
import { Field } from './ui'
import SearchSelect from './SearchSelect'
import { toOptions } from '../lib/refs'
import type { UnresolvedVendorAlias } from '../api/bankEntryImportTypes'
import { useAuth } from '../context/AuthContext'
import { canWriteMasters } from '../lib/permissions'
import { useToast } from './Toast'
import * as billImportApi from '../api/resources/billImport'
import { isApiEnabled } from '../config/env'
import { useCollection } from '../data/hooks'

interface BankEntryImportVendorMappingProps {
  unresolvedVendors: UnresolvedVendorAlias[]
  unresolvedSecondarySites?: UnresolvedVendorAlias[]
  disabled?: boolean
  busy?: boolean
  onSubmit: (payload: {
    mappings: Array<{ alias: string; vendorId: string }>
    secondarySiteMappings?: Array<{ alias: string; secondarySiteId: string }>
  }) => Promise<void>
}

type NamedOption = { id: string; name: string; status: string }

export default function BankEntryImportVendorMapping({
  unresolvedVendors,
  unresolvedSecondarySites = [],
  disabled,
  busy,
  onSubmit,
}: BankEntryImportVendorMappingProps) {
  const { toast } = useToast()
  const { user } = useAuth()
  const canCreate = canWriteMasters(user)
  const secondarySites = useCollection('secondarySites')

  const [vendors, setVendors] = useState<NamedOption[]>([])
  const [selections, setSelections] = useState<Record<string, string | null>>({})
  const [siteSelections, setSiteSelections] = useState<Record<string, string | null>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [createOpen, setCreateOpen] = useState(false)
  const [createAlias, setCreateAlias] = useState('')
  const [createName, setCreateName] = useState('')
  const [creating, setCreating] = useState(false)
  const [loadingMasters, setLoadingMasters] = useState(false)

  const activeVendors = useMemo(() => vendors.filter((v) => v.status === 'active' || !v.status), [vendors])

  const refreshVendors = useCallback(async () => {
    if (!isApiEnabled()) return
    setLoadingMasters(true)
    try {
      const rows = await billImportApi.listBillImportVendors()
      setVendors(rows.map((r) => ({ id: r.id, name: r.name, status: r.status || 'active' })))
    } catch {
      toast('Could not load vendors', 'warning')
    } finally {
      setLoadingMasters(false)
    }
  }, [toast])

  useEffect(() => {
    void refreshVendors()
  }, [refreshVendors])

  const openCreate = (alias: string) => {
    if (!canCreate) {
      toast('You do not have permission to create vendors', 'error')
      return
    }
    setCreateAlias(alias)
    setCreateName(alias)
    setCreateOpen(true)
  }

  const assignVendor = (alias: string, id: string) => {
    setSelections((prev) => ({ ...prev, [alias]: id }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next[alias]
      return next
    })
  }

  const createVendor = async () => {
    const name = createName.trim()
    if (!name) return
    setCreating(true)
    try {
      const created = await billImportApi.createBillImportVendor(name)
      await refreshVendors()
      assignVendor(createAlias, created.id)
      toast(`Created vendor ${name}`, 'success')
      setCreateOpen(false)
    } catch {
      toast('Could not create vendor', 'error')
    } finally {
      setCreating(false)
    }
  }

  const submit = async () => {
    const nextErrors: Record<string, string> = {}
    const mappings: { alias: string; vendorId: string }[] = []
    const secondarySiteMappings: { alias: string; secondarySiteId: string }[] = []

    for (const u of unresolvedVendors) {
      const vendorId = selections[u.alias]
      if (!vendorId) {
        nextErrors[u.alias] = 'Select a vendor'
        continue
      }
      mappings.push({ alias: u.alias, vendorId })
    }
    for (const u of unresolvedSecondarySites) {
      const secondarySiteId = siteSelections[u.alias]
      if (!secondarySiteId) {
        nextErrors[`site:${u.alias}`] = 'Select a secondary site'
        continue
      }
      secondarySiteMappings.push({ alias: u.alias, secondarySiteId })
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    await onSubmit({ mappings, secondarySiteMappings })
  }

  if (unresolvedVendors.length === 0 && unresolvedSecondarySites.length === 0) {
    return (
      <div className="muted" style={{ fontSize: 13 }}>
        All Party Names and secondary sites are mapped. Click Resume to continue the import.
      </div>
    )
  }

  return (
    <>
      <div style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 6, marginBottom: 10, color: 'var(--orange)', fontSize: 13 }}>
          <AlertTriangle size={15} />
          These Party Names from the Excel were not found in the vendor or agency master. Map each to an
          existing vendor or create a new one. Unmatched names will appear in red on the Bank Register.
        </div>
        <div className="form-grid" style={{ gap: 12 }}>
          {unresolvedVendors.map((u) => (
            <Field
              key={u.alias}
              label={`Party: ${u.alias} (${u.rowCount} row${u.rowCount === 1 ? '' : 's'})`}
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
                    options={toOptions(activeVendors, { selectedId: selections[u.alias] ?? null })}
                    value={selections[u.alias] ?? null}
                    onChange={(v) => {
                      if (v) assignVendor(u.alias, v)
                      else setSelections((prev) => ({ ...prev, [u.alias]: null }))
                    }}
                    placeholder={
                      loadingMasters
                        ? 'Loading vendors…'
                        : activeVendors.length === 0
                          ? 'No vendors yet — create with + New'
                          : 'Select existing vendor…'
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
                    title="Create new vendor"
                    onClick={() => openCreate(u.alias)}
                  >
                    <Plus size={16} /> New
                  </button>
                )}
              </div>
            </Field>
          ))}
        </div>
        {unresolvedSecondarySites.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Secondary sites</div>
            <div className="form-grid" style={{ gap: 12 }}>
              {unresolvedSecondarySites.map((u) => (
                <Field
                  key={`ss-${u.alias}`}
                  label={`Site: ${u.alias} (${u.rowCount} row${u.rowCount === 1 ? '' : 's'})`}
                  required
                  error={errors[`site:${u.alias}`]}
                  full
                  hint={
                    u.sampleRows?.length
                      ? `Sample Excel rows: ${u.sampleRows.slice(0, 5).join(', ')}`
                      : undefined
                  }
                >
                  <SearchSelect
                    options={toOptions(secondarySites.filter((s) => s.status === 'active' || !s.status), {
                      selectedId: siteSelections[u.alias] ?? null,
                    })}
                    value={siteSelections[u.alias] ?? null}
                    onChange={(v) => {
                      setSiteSelections((prev) => ({ ...prev, [u.alias]: v }))
                      setErrors((prev) => {
                        const next = { ...prev }
                        delete next[`site:${u.alias}`]
                        return next
                      })
                    }}
                    placeholder="Select secondary site…"
                    disabled={disabled || busy}
                  />
                </Field>
              ))}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        className="btn btn--primary"
        disabled={disabled || busy || loadingMasters}
        onClick={() => void submit()}
      >
        {busy ? 'Saving…' : 'Apply mappings & resume'}
      </button>

      <Modal
        open={createOpen}
        title="Create Vendor"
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
              disabled={creating || !createName.trim()}
              onClick={() => void createVendor()}
            >
              {creating ? 'Creating…' : 'Create'}
            </button>
          </>
        }
      >
        <Field label="Vendor Name" required>
          <input
            className="input"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            placeholder="Vendor / party name"
          />
        </Field>
      </Modal>
    </>
  )
}
