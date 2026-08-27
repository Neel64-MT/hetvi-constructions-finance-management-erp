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
import type { Employee, Investor, SecondarySite, Site, Vendor } from '../types'
import * as cashEntryImportApi from '../api/resources/cashEntryImport'
import * as investorsApi from '../api/resources/investors'
import { isApiEnabled } from '../config/env'
import { syncMasterLookups } from '../data/masterLookupsSync'

interface CashEntryImportMasterMappingProps {
  unresolved: UnresolvedMastersBundle
  disabled?: boolean
  busy?: boolean
  onSubmit: (mappings: ResolveMasterMappings) => Promise<void>
}

type MasterKind = 'site' | 'secondarySite' | 'vendor' | 'employee' | 'investor'

type NamedOption = { id: string; name: string; status: string }

function mergeById<T extends { id: string }>(base: T[], extra: T[]): T[] {
  const byId = new Map<string, T>()
  for (const row of base) byId.set(row.id, row)
  for (const row of extra) byId.set(row.id, row)
  return [...byId.values()]
}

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
  const investors = useCollection('investors')
  const { toast } = useToast()
  const { user } = useAuth()
  const canCreate = canWriteMasters(user)

  const [siteSelections, setSiteSelections] = useState<Record<string, string | null>>({})
  const [secondarySiteSelections, setSecondarySiteSelections] = useState<Record<string, string | null>>({})
  const [vendorSelections, setVendorSelections] = useState<Record<string, string | null>>({})
  const [employeeSelections, setEmployeeSelections] = useState<Record<string, string | null>>({})
  const [investorSelections, setInvestorSelections] = useState<Record<string, string | null>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [createOpen, setCreateOpen] = useState(false)
  const [createKind, setCreateKind] = useState<MasterKind>('site')
  const [createAlias, setCreateAlias] = useState('')
  const [createName, setCreateName] = useState('')
  const [createMainSiteId, setCreateMainSiteId] = useState<string | null>(null)
  const [createIsMainSite, setCreateIsMainSite] = useState(false)
  const [creating, setCreating] = useState(false)
  const [extraSites, setExtraSites] = useState<NamedOption[]>([])
  const [extraSecondarySites, setExtraSecondarySites] = useState<Array<NamedOption & { siteId?: string }>>([])
  const [extraVendors, setExtraVendors] = useState<NamedOption[]>([])
  const [extraEmployees, setExtraEmployees] = useState<NamedOption[]>([])
  const [extraInvestors, setExtraInvestors] = useState<NamedOption[]>([])

  const totalUnresolved = useMemo(() => countUnresolvedMasters(unresolved), [unresolved])
  const activeSites = useMemo(
    () => activeOnly(mergeById(sites, extraSites)).filter((site) => !('parentSiteId' in site && site.parentSiteId)),
    [sites, extraSites],
  )
  const activeSecondarySites = useMemo(
    () => activeOnly(mergeById(secondarySites, extraSecondarySites)),
    [secondarySites, extraSecondarySites],
  )
  const vendorOptions = useMemo(() => mergeById(vendors, extraVendors), [vendors, extraVendors])
  const employeeOptions = useMemo(
    () => mergeById(employees, extraEmployees),
    [employees, extraEmployees],
  )
  const investorOptions = useMemo(
    () => mergeById(investors as NamedOption[], extraInvestors),
    [investors, extraInvestors],
  )
  const secondarySiteIdSet = useMemo(
    () => new Set(activeSecondarySites.map((row) => row.id)),
    [activeSecondarySites],
  )
  const siteNameById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const site of sites) map[site.id] = site.name
    for (const site of extraSites) map[site.id] = site.name
    return map
  }, [sites, extraSites])
  /** Site map-masters picker: Site + Reference Site (same Excel Site Name column). */
  const siteOrRefSelectOptions = useMemo(
    () => [
      ...activeSites.map((row) => ({ ...row, _siteKind: 'site' as const })),
      ...activeSecondarySites.map((row) => ({
        ...row,
        _siteKind: 'secondary' as const,
      })),
    ],
    [activeSites, activeSecondarySites],
  )

  useEffect(() => {
    if (!isApiEnabled()) return
    void syncMasterLookups()
  }, [])

  useEffect(() => {
    if (!isApiEnabled()) return
    let cancelled = false
    void (async () => {
      try {
        const rows = await investorsApi.listActiveInvestors()
        if (cancelled) return
        setExtraInvestors(rows.map((r) => ({ id: r.id, name: r.name, status: r.status || 'active' })))
      } catch {
        if (!cancelled) toast('Could not load investors', 'warning')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [toast])

  const openCreate = (kind: MasterKind, alias: string) => {
    if (!canCreate) {
      toast('You do not have permission to create masters', 'error')
      return
    }
    setCreateKind(kind)
    setCreateAlias(alias)
    if (kind === 'secondarySite') {
      // Keep full alias as the name — do not split "Amethi-2" into Amethi + 2.
      setCreateName(alias)
      setCreateMainSiteId(null)
      setCreateIsMainSite(false)
    } else if (kind === 'site') {
      setCreateName(alias)
      setCreateMainSiteId(null)
      setCreateIsMainSite(true)
    } else {
      setCreateName(alias)
      setCreateMainSiteId(null)
      setCreateIsMainSite(false)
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
    } else if (kind === 'investor') {
      setInvestorSelections((prev) => ({ ...prev, [alias]: id }))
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
    item: { id: string; name: string; siteId?: string; parentSiteId?: string | null },
  ) => {
    const now = new Date().toISOString()
    if (kind === 'site') {
      const current = getCollection('sites')
      if (!current.some((s) => s.id === item.id)) {
        replaceCollection('sites', [
          ...current,
          {
            id: item.id,
            name: item.name,
            status: 'active',
            parentSiteId: item.parentSiteId ?? null,
            createdAt: now,
          } as Site,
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
    } else if (kind === 'investor') {
      const current = getCollection('investors')
      if (!current.some((i) => i.id === item.id)) {
        replaceCollection('investors', [
          ...current,
          {
            id: item.id,
            name: item.name,
            phone: '',
            status: 'active',
            createdAt: now,
          } as Investor,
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

  const rememberCreated = (
    kind: MasterKind,
    item: { id: string; name: string; status?: string; siteId?: string },
  ) => {
    const row: NamedOption = {
      id: item.id,
      name: item.name,
      status: item.status === 'inactive' ? 'inactive' : 'active',
    }
    if (kind === 'site') {
      setExtraSites((prev) => mergeById(prev, [row]))
    } else if (kind === 'secondarySite') {
      setExtraSecondarySites((prev) => mergeById(prev, [{ ...row, siteId: item.siteId }]))
    } else if (kind === 'vendor') {
      setExtraVendors((prev) => mergeById(prev, [row]))
    } else if (kind === 'investor') {
      setExtraInvestors((prev) => mergeById(prev, [row]))
    } else {
      setExtraEmployees((prev) => mergeById(prev, [row]))
    }
  }

  const createMaster = async () => {
    const name = createName.trim()
    if (!name) return
    const creatingSiteOrSecondary = createKind === 'site' || createKind === 'secondarySite'
    if (creatingSiteOrSecondary && !createIsMainSite && !createMainSiteId) {
      toast('Select a main site, or check Main Site', 'error')
      return
    }
    setCreating(true)
    try {
      if (createKind === 'site') {
        const site = await cashEntryImportApi.createCashImportSite(
          name,
          createIsMainSite ? null : createMainSiteId,
        )
        rememberCreated('site', site)
        ensureInStore('site', site)
        assign('site', createAlias, site.id)
      } else if (createKind === 'secondarySite' && createIsMainSite) {
        const site = await cashEntryImportApi.createCashImportSite(name)
        rememberCreated('site', site)
        ensureInStore('site', site)
        const secondary = await cashEntryImportApi.createCashImportSecondarySite(name, site.id)
        rememberCreated('secondarySite', secondary)
        ensureInStore('secondarySite', secondary)
        assign('secondarySite', createAlias, secondary.id)
      } else if (createKind === 'secondarySite') {
        const created = await cashEntryImportApi.createCashImportSecondarySite(name, createMainSiteId!)
        rememberCreated('secondarySite', created)
        ensureInStore('secondarySite', created)
        assign('secondarySite', createAlias, created.id)
      } else if (createKind === 'vendor') {
        const created = await cashEntryImportApi.createCashImportVendor(name)
        rememberCreated('vendor', created)
        ensureInStore('vendor', created)
        assign('vendor', createAlias, created.id)
      } else if (createKind === 'investor') {
        const created = await cashEntryImportApi.createCashImportInvestor(name)
        rememberCreated('investor', created)
        ensureInStore('investor', created)
        assign('investor', createAlias, created.id)
      } else {
        const created = await cashEntryImportApi.createCashImportEmployee(name)
        rememberCreated('employee', created)
        ensureInStore('employee', created)
        assign('employee', createAlias, created.id)
      }
      if (isApiEnabled()) {
        await syncMasterLookups()
      }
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
    const investorMappings: { alias: string; investorId: string }[] = []

    for (const u of unresolved.sites) {
      const selectedId = siteSelections[u.alias]
      if (!selectedId) nextErrors[`site:${u.alias}`] = 'Select a site or reference site'
      else if (secondarySiteIdSet.has(selectedId)) {
        secondarySiteMappings.push({ alias: u.alias, secondarySiteId: selectedId })
      } else {
        siteMappings.push({ alias: u.alias, siteId: selectedId })
      }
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
    for (const u of unresolved.investors ?? []) {
      const investorId = investorSelections[u.alias]
      if (!investorId) nextErrors[`investor:${u.alias}`] = 'Select an investor'
      else investorMappings.push({ alias: u.alias, investorId })
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    await onSubmit({
      siteMappings,
      secondarySiteMappings,
      vendorMappings,
      employeeMappings,
      investorMappings,
    })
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
            kind === 'site'
              ? 'Excel Site Name — match Site or Reference Site master'
              : kind === 'secondarySite'
              ? 'Reference Site master'
              : kind === 'employee'
              ? 'Excel Ref or Paymentor — Employee master'
              : u.sampleRows?.length
              ? `Sample Excel rows: ${u.sampleRows.slice(0, 5).join(', ')}`
              : undefined
          }
        >
          <div className="row" style={{ gap: 8, alignItems: 'stretch' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <SearchSelect
                options={toOptions(options, {
                  selectedId: selections[u.alias] ?? null,
                  hint:
                    kind === 'site'
                      ? (row) => {
                          const kindTag = (row as { _siteKind?: string })._siteKind
                          if (kindTag === 'secondary') {
                            const mainName = siteNameById[(row as SecondarySite).siteId]
                            return mainName ? `Reference site · ${mainName}` : 'Reference site'
                          }
                          return 'Site'
                        }
                      : kind === 'secondarySite'
                      ? (row) => {
                          const mainName = siteNameById[(row as SecondarySite).siteId]
                          return mainName ? `Main site: ${mainName}` : ''
                        }
                      : undefined,
                })}
                value={selections[u.alias] ?? null}
                selectedLabel={options.find((row) => row.id === selections[u.alias])?.name}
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
          Site Name → Site or Reference Site (whole name). Ref → Employee. Paymentor → Employee.
        </div>
        <div className="form-grid" style={{ gap: 12 }}>
          {renderGroup('site', 'Site', unresolved.sites, siteOrRefSelectOptions, siteSelections, (alias, id) => {
            setSiteSelections((prev) => ({ ...prev, [alias]: id }))
          })}
          {renderGroup(
            'secondarySite',
            'Reference Site',
            unresolved.secondarySites ?? [],
            activeSecondarySites,
            secondarySiteSelections,
            (alias, id) => {
              setSecondarySiteSelections((prev) => ({ ...prev, [alias]: id }))
            },
          )}
          {renderGroup('vendor', 'Vendor', unresolved.vendors, vendorOptions, vendorSelections, (alias, id) => {
            setVendorSelections((prev) => ({ ...prev, [alias]: id }))
          })}
          {renderGroup(
            'employee',
            'Employee',
            unresolved.employees,
            employeeOptions,
            employeeSelections,
            (alias, id) => {
              setEmployeeSelections((prev) => ({ ...prev, [alias]: id }))
            },
          )}
          {renderGroup(
            'investor',
            'Investor',
            unresolved.investors ?? [],
            investorOptions,
            investorSelections,
            (alias, id) => {
              setInvestorSelections((prev) => ({ ...prev, [alias]: id }))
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
        title={
          createKind === 'vendor'
            ? 'Create Vendor'
            : createKind === 'employee'
              ? 'Create Employee'
              : createKind === 'investor'
                ? 'Create Investor'
                : createIsMainSite
                  ? 'Create Main Site'
                  : createKind === 'secondarySite'
                    ? 'Create Reference Site'
                    : 'Create Site'
        }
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
              disabled={
                creating ||
                !createName.trim() ||
                ((createKind === 'site' || createKind === 'secondarySite') &&
                  !createIsMainSite &&
                  !createMainSiteId)
              }
              onClick={() => void createMaster()}
            >
              {creating ? 'Creating…' : 'Create'}
            </button>
          </>
        }
      >
        {(createKind === 'site' || createKind === 'secondarySite') && (
          <label
            className="login-remember"
            style={{ marginBottom: 12, display: 'flex' }}
          >
            <input
              type="checkbox"
              checked={createIsMainSite}
              disabled={creating}
              onChange={(e) => {
                const checked = e.target.checked
                setCreateIsMainSite(checked)
                if (checked) setCreateMainSiteId(null)
              }}
            />
            <span>Main Site</span>
          </label>
        )}
        <Field
          label={
            createKind === 'employee'
              ? 'Employee Name'
              : createKind === 'vendor'
                ? 'Vendor Name'
                : createIsMainSite
                  ? 'Site Name'
                  : 'Reference Site Name'
          }
          required
          hint={
            createKind === 'secondarySite' && !createIsMainSite
              ? 'Reference site name from Site Name column only'
              : createKind === 'site' || createIsMainSite
                ? 'Site Name only — not Ref / employee'
                : createKind === 'employee'
                  ? 'Employee from Excel Ref or Paymentor'
                  : undefined
          }
        >
          <input
            className="input"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            placeholder={
              createIsMainSite || createKind === 'site'
                ? 'Site name'
                : createKind === 'secondarySite'
                  ? 'Reference site name'
                  : 'Master name'
            }
          />
        </Field>
        {(createKind === 'site' || createKind === 'secondarySite') && !createIsMainSite && (
          <Field label="Main Site" required hint="Parent site from Site Name — sites list only">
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
