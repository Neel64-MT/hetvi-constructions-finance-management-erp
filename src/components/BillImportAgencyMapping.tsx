import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Plus } from 'lucide-react'
import Modal from './Modal'
import { Field } from './ui'
import SearchSelect from './SearchSelect'
import { toOptions } from '../lib/refs'
import type { ResolveAgencyMappings, UnresolvedAgenciesBundle } from '../api/billImportTypes'
import { countUnresolvedAgencies } from '../api/billImportTypes'
import { useAuth } from '../context/AuthContext'
import { canWriteMasters } from '../lib/permissions'
import { useToast } from './Toast'
import { replaceCollection } from '../data/store'
import type { Site, Vendor } from '../types'
import * as billImportApi from '../api/resources/billImport'
import { isApiEnabled } from '../config/env'

interface BillImportAgencyMappingProps {
  unresolved: UnresolvedAgenciesBundle
  disabled?: boolean
  busy?: boolean
  onSubmit: (mappings: ResolveAgencyMappings) => Promise<void>
}

type NamedOption = { id: string; name: string; status: string }
type CreateKind = 'vendor' | 'site'

export default function BillImportAgencyMapping({
  unresolved,
  disabled,
  busy,
  onSubmit,
}: BillImportAgencyMappingProps) {
  const { toast } = useToast()
  const { user } = useAuth()
  const canCreate = canWriteMasters(user)

  const parties = unresolved.agencies ?? []
  const sitesNeedingMap = unresolved.sites ?? []

  const [vendors, setVendors] = useState<NamedOption[]>([])
  const [sites, setSites] = useState<NamedOption[]>([])
  const [vendorSelections, setVendorSelections] = useState<Record<string, string | null>>({})
  const [siteSelections, setSiteSelections] = useState<Record<string, string | null>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [createOpen, setCreateOpen] = useState(false)
  const [createKind, setCreateKind] = useState<CreateKind>('vendor')
  const [createAlias, setCreateAlias] = useState('')
  const [createName, setCreateName] = useState('')
  const [creating, setCreating] = useState(false)
  const [loadingMasters, setLoadingMasters] = useState(false)

  const totalUnresolved = useMemo(() => countUnresolvedAgencies(unresolved), [unresolved])
  const activeVendors = useMemo(
    () => vendors.filter((v) => v.status === 'active' || !v.status),
    [vendors],
  )
  const activeSites = useMemo(
    () => sites.filter((s) => s.status === 'active' || !s.status),
    [sites],
  )

  const refreshMasters = useCallback(async () => {
    if (!isApiEnabled()) return
    setLoadingMasters(true)
    try {
      const [vendorRows, siteRows] = await Promise.all([
        billImportApi.listBillImportVendors(),
        billImportApi.listBillImportSites(),
      ])
      setVendors(vendorRows.map((r) => ({ id: r.id, name: r.name, status: r.status || 'active' })))
      setSites(siteRows.map((r) => ({ id: r.id, name: r.name, status: r.status || 'active' })))
      replaceCollection(
        'vendors',
        vendorRows.map(
          (r) =>
            ({
              id: r.id,
              name: r.name,
              categoryId: '',
              status: (r.status === 'inactive' ? 'inactive' : 'active') as Vendor['status'],
              createdAt: new Date().toISOString(),
            }) as Vendor,
        ),
      )
      replaceCollection(
        'sites',
        siteRows.map(
          (r) =>
            ({
              id: r.id,
              name: r.name,
              status: (r.status === 'inactive' ? 'inactive' : 'active') as Site['status'],
              createdAt: new Date().toISOString(),
            }) as Site,
        ),
      )
    } catch {
      toast('Could not load vendors/sites from server', 'warning')
    } finally {
      setLoadingMasters(false)
    }
  }, [toast])

  useEffect(() => {
    void refreshMasters()
  }, [refreshMasters])

  const openCreate = (kind: CreateKind, alias: string) => {
    if (!canCreate) {
      toast(`You do not have permission to create ${kind === 'vendor' ? 'vendors' : 'sites'}`, 'error')
      return
    }
    setCreateKind(kind)
    setCreateAlias(alias)
    setCreateName(alias)
    setCreateOpen(true)
  }

  const assignVendor = (alias: string, id: string) => {
    setVendorSelections((prev) => ({ ...prev, [alias]: id }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next[`party:${alias}`]
      return next
    })
  }

  const assignSite = (alias: string, id: string) => {
    setSiteSelections((prev) => ({ ...prev, [alias]: id }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next[`site:${alias}`]
      return next
    })
  }

  const createMaster = async () => {
    const name = createName.trim()
    if (!name) return
    setCreating(true)
    try {
      if (createKind === 'vendor') {
        const created = await billImportApi.createBillImportVendor(name)
        assignVendor(createAlias, created.id)
        await refreshMasters()
        assignVendor(createAlias, created.id)
        toast(`Created vendor ${name}`, 'success')
      } else {
        const created = await billImportApi.createBillImportSite(name)
        assignSite(createAlias, created.id)
        await refreshMasters()
        assignSite(createAlias, created.id)
        toast(`Created site ${name}`, 'success')
      }
      setCreateOpen(false)
    } catch {
      toast(`Could not create ${createKind === 'vendor' ? 'vendor' : 'site'}`, 'error')
    } finally {
      setCreating(false)
    }
  }

  const submit = async () => {
    const nextErrors: Record<string, string> = {}
    const vendorMappings: { alias: string; vendorId: string }[] = []
    const siteMappings: { alias: string; siteId: string }[] = []

    for (const u of parties) {
      const vendorId = vendorSelections[u.alias]
      if (!vendorId) nextErrors[`party:${u.alias}`] = 'Select a vendor'
      else vendorMappings.push({ alias: u.alias, vendorId })
    }
    for (const u of sitesNeedingMap) {
      const siteId = siteSelections[u.alias]
      if (!siteId) nextErrors[`site:${u.alias}`] = 'Select a site'
      else siteMappings.push({ alias: u.alias, siteId })
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    await onSubmit({
      ...(vendorMappings.length ? { vendorMappings } : {}),
      ...(siteMappings.length ? { siteMappings } : {}),
    })
  }

  if (totalUnresolved === 0) {
    return (
      <div className="muted" style={{ fontSize: 13 }}>
        All party and site names are mapped. Click Resume to continue the import.
      </div>
    )
  }

  return (
    <>
      <div style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 6, marginBottom: 10, color: 'var(--orange)', fontSize: 13 }}>
          <AlertTriangle size={15} />
          Map each Excel Party / Site name to an existing master or create a new one.
          {loadingMasters
            ? ' Loading…'
            : ` ${activeVendors.length} vendor(s), ${activeSites.length} site(s) available.`}
        </div>

        {parties.length > 0 && (
          <div style={{ marginBottom: sitesNeedingMap.length ? 16 : 0 }}>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Parties (vendors)</div>
            <div className="form-grid" style={{ gap: 12 }}>
              {parties.map((u) => (
                <Field
                  key={`party-${u.alias}`}
                  label={`Party: ${u.alias} (${u.rowCount} row${u.rowCount === 1 ? '' : 's'})`}
                  required
                  error={errors[`party:${u.alias}`]}
                  full
                  hint={u.sampleRows?.length ? `Sample Excel rows: ${u.sampleRows.slice(0, 5).join(', ')}` : undefined}
                >
                  <div className="row" style={{ gap: 8, alignItems: 'stretch' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <SearchSelect
                        options={toOptions(activeVendors, { selectedId: vendorSelections[u.alias] ?? null })}
                        value={vendorSelections[u.alias] ?? null}
                        onChange={(v) => {
                          if (v) assignVendor(u.alias, v)
                          else setVendorSelections((prev) => ({ ...prev, [u.alias]: null }))
                        }}
                        placeholder={
                          loadingMasters
                            ? 'Loading vendors…'
                            : activeVendors.length === 0
                              ? 'No vendors yet — create with + New'
                              : 'Select existing vendor…'
                        }
                        disabled={disabled || busy || loadingMasters}
                        onCreateOption={canCreate ? () => openCreate('vendor', u.alias) : undefined}
                        createOptionLabel={() => `Create “${u.alias}”`}
                      />
                    </div>
                    {canCreate && (
                      <button
                        type="button"
                        className="btn"
                        disabled={disabled || busy}
                        title="Create new vendor"
                        onClick={() => openCreate('vendor', u.alias)}
                      >
                        <Plus size={16} /> New
                      </button>
                    )}
                  </div>
                </Field>
              ))}
            </div>
          </div>
        )}

        {sitesNeedingMap.length > 0 && (
          <div>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Sites</div>
            <div className="form-grid" style={{ gap: 12 }}>
              {sitesNeedingMap.map((u) => (
                <Field
                  key={`site-${u.alias}`}
                  label={`Site: ${u.alias} (${u.rowCount} row${u.rowCount === 1 ? '' : 's'})`}
                  required
                  error={errors[`site:${u.alias}`]}
                  full
                  hint={u.sampleRows?.length ? `Sample Excel rows: ${u.sampleRows.slice(0, 5).join(', ')}` : undefined}
                >
                  <div className="row" style={{ gap: 8, alignItems: 'stretch' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <SearchSelect
                        options={toOptions(activeSites, { selectedId: siteSelections[u.alias] ?? null })}
                        value={siteSelections[u.alias] ?? null}
                        onChange={(v) => {
                          if (v) assignSite(u.alias, v)
                          else setSiteSelections((prev) => ({ ...prev, [u.alias]: null }))
                        }}
                        placeholder={
                          loadingMasters
                            ? 'Loading sites…'
                            : activeSites.length === 0
                              ? 'No sites yet — create with + New'
                              : 'Select existing site…'
                        }
                        disabled={disabled || busy || loadingMasters}
                        onCreateOption={canCreate ? () => openCreate('site', u.alias) : undefined}
                        createOptionLabel={() => `Create “${u.alias}”`}
                      />
                    </div>
                    {canCreate && (
                      <button
                        type="button"
                        className="btn"
                        disabled={disabled || busy}
                        title="Create new site"
                        onClick={() => openCreate('site', u.alias)}
                      >
                        <Plus size={16} /> New
                      </button>
                    )}
                  </div>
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
        title={createKind === 'vendor' ? 'Create Vendor' : 'Create Site'}
        subtitle={`For Excel ${createKind === 'vendor' ? 'party' : 'site'} “${createAlias}”`}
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
              onClick={() => void createMaster()}
            >
              {creating ? 'Creating…' : 'Create'}
            </button>
          </>
        }
      >
        <Field label={createKind === 'vendor' ? 'Vendor Name' : 'Site Name'} required>
          <input
            className="input"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            placeholder={createKind === 'vendor' ? 'Vendor / party name' : 'Site name'}
          />
        </Field>
      </Modal>
    </>
  )
}
