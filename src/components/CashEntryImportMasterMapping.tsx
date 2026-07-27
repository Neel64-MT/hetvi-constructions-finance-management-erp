import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Plus } from 'lucide-react'
import Modal from './Modal'
import { Field } from './ui'
import SearchSelect from './SearchSelect'
import { useCollection } from '../data/hooks'
import { toOptions } from '../lib/refs'
import type { ResolveMasterMappings, UnresolvedMastersBundle } from '../api/cashEntryImportTypes'
import { countUnresolvedMasters } from '../api/cashEntryImportTypes'
import { useAuth } from '../context/AuthContext'
import { canWriteMasters } from '../lib/permissions'
import { useToast } from './Toast'
import { getCollection, replaceCollection } from '../data/store'
import type { Employee, SecondarySite, Site, Vendor } from '../types'
import * as cashEntryImportApi from '../api/resources/cashEntryImport'
import { isApiEnabled } from '../config/env'
import { syncMasterLookups } from '../data/masterLookupsSync'
import { parseSiteComposite } from '../lib/siteComposite'
import { secondarySiteLabel } from '../lib/secondarySiteLabels'

interface CashEntryImportMasterMappingProps {
  unresolved: UnresolvedMastersBundle
  disabled?: boolean
  busy?: boolean
  onSubmit: (mappings: ResolveMasterMappings) => Promise<void>
}

type MasterKind = 'site' | 'secondarySite' | 'vendor' | 'employee'

function activeOnly<T extends { status: string }>(items: T[]): T[] {
  return items.filter((i) => i.status === 'active')
}

export default function CashEntryImportMasterMapping({
  unresolved,
  disabled,
  busy,
  onSubmit,
}: CashEntryImportMasterMappingProps) {
  const sites = useCollection('sites')
  const secondarySites = useCollection('secondarySites')
  const vendors = useCollection('vendors')
  const employees = useCollection('employees')
  const { toast } = useToast()
  const { user } = useAuth()
  const canCreate = canWriteMasters(user)

  const [siteSelections, setSiteSelections] = useState<Record<string, string | null>>({})
  const [secondarySiteSelections, setSecondarySiteSelections] = useState<Record<string, string | null>>({})
  const [vendorSelections, setVendorSelections] = useState<Record<string, string | null>>({})
  const [employeeSelections, setEmployeeSelections] = useState<Record<string, string | null>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [createOpen, setCreateOpen] = useState(false)
  const [createKind, setCreateKind] = useState<MasterKind>('site')
  const [createAlias, setCreateAlias] = useState('')
  const [createName, setCreateName] = useState('')
  const [createMainSiteId, setCreateMainSiteId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const totalUnresolved = useMemo(() => countUnresolvedMasters(unresolved), [unresolved])
  const activeSites = useMemo(() => activeOnly(sites).filter((site) => !site.parentSiteId), [sites])
  const activeSecondarySites = useMemo(() => activeOnly(secondarySites), [secondarySites])
  const secondarySiteSelectOptions = useMemo(
    () =>
      activeSecondarySites.map((row) => ({
        ...row,
        name: secondarySiteLabel(row, sites),
      })),
    [activeSecondarySites, sites],
  )

  useEffect(() => {
    if (!isApiEnabled()) return
    void syncMasterLookups()
  }, [])

  const openCreate = (kind: MasterKind, alias: string) => {
    if (!canCreate) {
      toast('You do not have permission to create masters', 'error')
      return
    }
    setCreateKind(kind)
    setCreateAlias(alias)
    if (kind === 'secondarySite') {
      const parsed = parseSiteComposite(alias)
      if (parsed) {
        setCreateName(parsed.child)
        const main = activeSites.find(
          (site) => site.name.trim().toLowerCase() === parsed.parent.trim().toLowerCase(),
        )
        setCreateMainSiteId(main?.id ?? null)
      } else {
        setCreateName(alias)
        setCreateMainSiteId(null)
      }
    } else {
      setCreateName(alias)
      setCreateMainSiteId(null)
    }
    setCreateOpen(true)
  }

  const assign = (
    kind: MasterKind,
    alias: string,
    id: string,
  ) => {
    const key = `${kind}:${alias}`
    if (kind === 'site') {
      setSiteSelections((prev) => ({ ...prev, [alias]: id }))
    } else if (kind === 'secondarySite') {
      setSecondarySiteSelections((prev) => ({ ...prev, [alias]: id }))
    } else if (kind === 'vendor') {
      setVendorSelections((prev) => ({ ...prev, [alias]: id }))
    } else {
      setEmployeeSelections((prev) => ({ ...prev, [alias]: id }))
    }
    setErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const ensureInStore = (
    kind: MasterKind,
    item: { id: string; name: string; siteId?: string },
  ) => {
    const now = new Date().toISOString()
    if (kind === 'site') {
      const current = getCollection('sites')
      if (!current.some((s) => s.id === item.id)) {
        replaceCollection('sites', [
          ...current,
          { id: item.id, name: item.name, status: 'active', createdAt: now } as Site,
        ])
      }
    } else if (kind === 'secondarySite') {
      const current = getCollection('secondarySites')
      if (!current.some((s) => s.id === item.id) && item.siteId) {
        replaceCollection('secondarySites', [
          ...current,
          {
            id: item.id,
            name: item.name,
            siteId: item.siteId,
            status: 'active',
            createdAt: now,
          } as SecondarySite,
        ])
      }
    } else if (kind === 'vendor') {
      const current = getCollection('vendors')
      if (!current.some((v) => v.id === item.id)) {
        replaceCollection('vendors', [
          ...current,
          { id: item.id, name: item.name, status: 'active', createdAt: now } as Vendor,
        ])
      }
    } else {
      const current = getCollection('employees')
      if (!current.some((e) => e.id === item.id)) {
        replaceCollection('employees', [
          ...current,
          { id: item.id, name: item.name, status: 'active', createdAt: now } as Employee,
        ])
      }
    }
  }

  const createMaster = async () => {
    const name = createName.trim()
    if (!name) return
    if (createKind === 'secondarySite' && !createMainSiteId) {
      toast('Select main site for the secondary site', 'error')
      return
    }
    setCreating(true)
    try {
      const created =
        createKind === 'site'
          ? await cashEntryImportApi.createCashImportSite(name)
          : createKind === 'secondarySite'
            ? await cashEntryImportApi.createCashImportSecondarySite(name, createMainSiteId!)
            : createKind === 'vendor'
              ? await cashEntryImportApi.createCashImportVendor(name)
              : await cashEntryImportApi.createCashImportEmployee(name)
      ensureInStore(createKind, created)
      assign(createKind, createAlias, created.id)
      if (isApiEnabled()) void syncMasterLookups()
      setCreateOpen(false)
      toast(`Created ${name}`, 'success')
    } catch {
      toast('Could not create master', 'error')
    } finally {
      setCreating(false)
    }
  }

  const submit = async () => {
    const nextErrors: Record<string, string> = {}
    const siteMappings: { alias: string; siteId: string }[] = []
    const secondarySiteMappings: { alias: string; secondarySiteId: string }[] = []
    const vendorMappings: { alias: string; vendorId: string }[] = []
    const employeeMappings: { alias: string; employeeId: string }[] = []

    for (const u of unresolved.sites) {
      const siteId = siteSelections[u.alias]
      if (!siteId) nextErrors[`site:${u.alias}`] = 'Select a site'
      else siteMappings.push({ alias: u.alias, siteId })
    }
    for (const u of unresolved.secondarySites ?? []) {
      const secondarySiteId = secondarySiteSelections[u.alias]
      if (!secondarySiteId) nextErrors[`secondarySite:${u.alias}`] = 'Select a secondary site'
      else secondarySiteMappings.push({ alias: u.alias, secondarySiteId })
    }
    for (const u of unresolved.vendors) {
      const vendorId = vendorSelections[u.alias]
      if (!vendorId) nextErrors[`vendor:${u.alias}`] = 'Select a vendor'
      else vendorMappings.push({ alias: u.alias, vendorId })
    }
    for (const u of unresolved.employees) {
      const employeeId = employeeSelections[u.alias]
      if (!employeeId) nextErrors[`employee:${u.alias}`] = 'Select an employee'
      else employeeMappings.push({ alias: u.alias, employeeId })
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    await onSubmit({ siteMappings, secondarySiteMappings, vendorMappings, employeeMappings })
  }

  if (totalUnresolved === 0) {
    return (
      <div className="muted" style={{ fontSize: 13 }}>
        All master values are mapped. Click Resume to continue the import.
      </div>
    )
  }

  const renderGroup = (
    kind: MasterKind,
    label: string,
    items: UnresolvedMastersBundle['sites'],
    options: { id: string; name: string; status: string }[],
    selections: Record<string, string | null>,
    onSelect: (alias: string, id: string | null) => void,
  ) => {
    if (items.length === 0) return null
    return items.map((u) => {
      const errKey = `${kind}:${u.alias}`
      return (
        <Field
          key={errKey}
          label={`${label}: ${u.alias} (${u.rowCount} row${u.rowCount === 1 ? '' : 's'})`}
          required
          error={errors[errKey]}
          full
          hint={
            kind === 'secondarySite'
              ? 'Map to a Secondary Site (Reference Site Name) under the main site'
              : u.sampleRows?.length
              ? `Sample Excel rows: ${u.sampleRows.slice(0, 5).join(', ')}`
              : undefined
          }
        >
          <div className="row" style={{ gap: 8, alignItems: 'stretch' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <SearchSelect
                options={toOptions(activeOnly(options), { selectedId: selections[u.alias] ?? null })}
                value={selections[u.alias] ?? null}
                onChange={(v) => {
                  if (v) assign(kind, u.alias, v)
                  else onSelect(u.alias, null)
                }}
                placeholder={`Select existing ${label.toLowerCase()}…`}
                disabled={disabled || busy}
                onCreateOption={canCreate ? () => openCreate(kind, u.alias) : undefined}
                createOptionLabel={() => `Create “${u.alias}”`}
              />
            </div>
            {canCreate && (
              <button
                type="button"
                className="btn"
                disabled={disabled || busy}
                title={`Create new ${label.toLowerCase()}`}
                onClick={() => openCreate(kind, u.alias)}
              >
                <Plus size={16} /> New
              </button>
            )}
          </div>
        </Field>
      )
    })
  }

  return (
    <>
      <div style={{ marginBottom: 12 }}>
        <div className="row" style={{ gap: 6, marginBottom: 10, color: 'var(--orange)', fontSize: 13 }}>
          <AlertTriangle size={15} />
          These Site, Secondary Site, Vendor, or Employee values from the Excel were not found. Map each to an existing master or create a new one.
        </div>
        <div className="form-grid" style={{ gap: 12 }}>
          {renderGroup('site', 'Main Site', unresolved.sites, activeSites, siteSelections, (alias, id) => {
            setSiteSelections((prev) => ({ ...prev, [alias]: id }))
          })}
          {renderGroup(
            'secondarySite',
            'Reference Site',
            unresolved.secondarySites ?? [],
            secondarySiteSelectOptions,
            secondarySiteSelections,
            (alias, id) => {
              setSecondarySiteSelections((prev) => ({ ...prev, [alias]: id }))
            },
          )}
          {renderGroup('vendor', 'Vendor', unresolved.vendors, vendors, vendorSelections, (alias, id) => {
            setVendorSelections((prev) => ({ ...prev, [alias]: id }))
          })}
          {renderGroup(
            'employee',
            'Employee',
            unresolved.employees,
            employees,
            employeeSelections,
            (alias, id) => {
              setEmployeeSelections((prev) => ({ ...prev, [alias]: id }))
            },
          )}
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

      <Modal
        open={createOpen}
        title={`Create ${
          createKind === 'site'
            ? 'Main Site'
            : createKind === 'secondarySite'
              ? 'Secondary Site'
              : createKind === 'vendor'
                ? 'Vendor'
                : 'Employee'
        }`}
        subtitle={`For Excel alias “${createAlias}”`}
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
        <Field label={createKind === 'secondarySite' ? 'Reference Site Name' : 'Name'} required>
          <input
            className="input"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            placeholder="Master name"
          />
        </Field>
        {createKind === 'secondarySite' && (
          <Field label="Main Site" required hint="Parent main site for this reference site">
            <SearchSelect
              options={toOptions(activeSites, { selectedId: createMainSiteId })}
              value={createMainSiteId}
              onChange={setCreateMainSiteId}
              placeholder="Select main site…"
              disabled={creating}
            />
          </Field>
        )}
      </Modal>
    </>
  )
}
