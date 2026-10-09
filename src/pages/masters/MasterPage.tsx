import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Pencil, Trash2, Power, FileUp } from 'lucide-react'
import type { MasterConfig, MasterFieldConfig } from './masterConfigs'
import { useLookups, type Lookups } from '../../data/hooks'
import { PageHeader, StatusBadge, Field, Badge } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import ApiImportModal from '../../components/ApiImportModal'
import { toOptions, nameMap } from '../../lib/refs'
import { formatCurrency } from '../../lib/format'
import { isDirty } from '../../lib/dirty'
import { useToast } from '../../components/Toast'
import { blockNegativeNumberKeys, parseNonNegativeInput } from '../../lib/numbers'
import { useServerMaster } from './useServerMaster'
import { ApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { canImport, canWriteMasters } from '../../lib/permissions'
import { syncMasterLookups } from '../../data/masterLookupsSync'
import * as openingBalancesApi from '../../api/resources/openingBalances'
import * as secondarySitesApi from '../../api/resources/secondarySites'
import { isApiEnabled } from '../../config/env'
import { insert } from '../../data/store'
import { secondarySitesForMainSite } from '../../lib/secondarySiteLabels'
import type { Status } from '../../types'
import { useSyncPageLoading } from '../../context/PageLoadingContext'

type Row = Record<string, any>

const SITE_PENDING_SECONDARY = '__pending_secondary__'

function enrichSiteForm(row: Row, secondarySites: Lookups['secondarySites']): Row {
  const linked = secondarySitesForMainSite(secondarySites, row.id)
  return {
    ...row,
    secondarySiteId: linked[0]?.id ?? '',
    newSecondarySiteName: '',
  }
}

async function createSecondarySiteForMain(siteId: string, name: string) {
  if (isApiEnabled()) {
    await secondarySitesApi.createSecondarySite({ name, siteId })
    return
  }
  insert('secondarySites', { name, siteId, status: 'active' })
}

function isRowActive(row: Row, statusField: 'status' | 'isActive'): boolean {
  if (statusField === 'isActive') return row.isActive !== false
  return row.status !== 'inactive'
}

function statusForBadge(row: Row, statusField: 'status' | 'isActive'): Status {
  return isRowActive(row, statusField) ? 'active' : 'inactive'
}

export default function MasterPage({ config }: { config: MasterConfig }) {
  const master = useServerMaster(config)
  const lookups = useLookups()
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const canWrite = canWriteMasters(user)
  const canRunImport = canImport(user)
  const showDistrictImport = master.apiMode && config.key === 'districts' && canRunImport
  const showAgencyImport = master.apiMode && config.key === 'agencies' && canRunImport
  const showVendorImport = isApiEnabled() && config.key === 'vendors' && canRunImport
  const showSiteImport = isApiEnabled() && config.key === 'sites' && canRunImport
  const showSecondarySiteImport = master.apiMode && config.key === 'secondary-sites' && canRunImport
  const showMasterImport =
    showDistrictImport || showAgencyImport || showVendorImport || showSiteImport || showSecondarySiteImport

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Row | null>(null)
  const [form, setForm] = useState<Row>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null)
  const [editLoading, setEditLoading] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  useSyncPageLoading(master.apiMode && (master.loading || editLoading))

  const filterField = config.fields.find((f) => f.filterable)
  const statusField = config.statusField ?? 'status'

  const handleAuthError = async (e: unknown) => {
    if (e instanceof ApiError && e.status === 401) {
      await logout()
      return
    }
    if (e instanceof ApiError && e.status === 403) {
      toast('You do not have permission for this action', 'error')
      return
    }
    const { fields, message } = master.handleApiError(e)
    if (Object.keys(fields).length) setErrors((prev) => ({ ...prev, ...fields }))
    toast(message, 'error')
  }

  const openCreate = () => {
    const initial: Row = {}
    for (const f of config.fields) initial[f.name] = f.default ?? (f.type === 'number' ? 0 : '')
    if (filterField && master.parentFilter) initial[filterField.name] = master.parentFilter
    if (config.key === 'sites') initial.newSecondarySiteName = ''
    setForm(initial)
    setEditing(null)
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = async (row: Row) => {
    setErrors({})
    setModalOpen(true)
    const enriched = config.key === 'sites' ? enrichSiteForm(row, lookups.secondarySites) : row
    setEditing(enriched)
    setForm({ ...enriched })
    if (master.apiMode) {
      setEditLoading(true)
      try {
        const fresh = await master.fetchById(row.id)
        const enrichedFresh = config.key === 'sites' ? enrichSiteForm(fresh, lookups.secondarySites) : fresh
        setForm({ ...enrichedFresh })
        setEditing(enrichedFresh)
      } catch (e) {
        await handleAuthError(e)
        setModalOpen(false)
      } finally {
        setEditLoading(false)
      }
    }
  }

  const setField = (name: string, value: any) => setForm((f) => ({ ...f, [name]: value }))

  const validate = (): boolean => {
    const e: Record<string, string> = {}
    for (const f of config.fields) {
      if (!f.required) continue
      const v = form[f.name]
      if (f.type === 'number') {
        if (v === '' || v === null || v === undefined || isNaN(Number(v))) e[f.name] = 'Required'
      } else if (!v || String(v).trim() === '') {
        e[f.name] = 'Required'
      }
    }
    if (!master.apiMode) {
      const name = String(form.name ?? '').trim().toLowerCase()
      if (name) {
        const dup = master.allRowsForCounts.some(
          (r) => r.id !== editing?.id && String(r.name).trim().toLowerCase() === name &&
            (!filterField || r[filterField.name] === form[filterField.name]),
        )
        if (dup) e.name = 'A record with this name already exists'
      }
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const save = async () => {
    const editKeys = config.fields
      .filter((f) => !f.formOnly)
      .map((f) => f.name)
    if (config.key === 'sites') editKeys.push('secondarySiteId', 'newSecondarySiteName')
    if (editing && !isDirty(form, editing, editKeys)) return
    if (!validate()) return
    const payload: Row = {}
    if (statusField === 'status') payload.status = editing?.status ?? 'active'
    else if (!editing) payload.isActive = true
    for (const f of config.fields) {
      if (f.formOnly) continue
      let v = form[f.name]
      if (f.type === 'number') v = Number(v) || 0
      payload[f.name] = v
    }
    if (config.key === 'agencies' && !payload.districtId) {
      payload.districtId = null
    }
    const newSecondarySiteName = config.key === 'sites'
      ? String(form.newSecondarySiteName ?? '').trim()
      : ''
    try {
      if (config.key === 'sites') {
        let siteId: string | undefined
        if (editing) {
          await master.updateRow(editing.id, payload)
          siteId = editing.id
          toast(`${config.singular} updated`)
        } else {
          const created = await master.createRow(payload)
          siteId = created?.id
          toast(`${config.singular} created`)
        }
        if (siteId && newSecondarySiteName) {
          await createSecondarySiteForMain(siteId, newSecondarySiteName)
        }
        await syncMasterLookups()
        setModalOpen(false)
        return
      }
      if (master.apiMode && config.apiResource === 'banks' && editing) {
        const newOpening = Number(payload.openingBalance)
        const oldOpening = Number(editing.openingBalance)
        if (newOpening !== oldOpening) {
          await openingBalancesApi.patchBankOpeningBalance(editing.id, newOpening)
        }
        const { openingBalance: _omit, ...rest } = payload
        await master.updateRow(editing.id, rest)
        toast(`${config.singular} updated`)
      } else if (editing) {
        await master.updateRow(editing.id, payload)
        toast(`${config.singular} updated`)
      } else {
        await master.createRow(payload)
        toast(`${config.singular} created`)
      }
      if (master.apiMode) await syncMasterLookups()
      setModalOpen(false)
    } catch (e) {
      await handleAuthError(e)
    }
  }

  const toggleStatus = async (row: Row) => {
    if (config.apiResource === 'roles' && row.isSystem) {
      toast('System roles cannot be deactivated', 'error')
      return
    }
    try {
      await master.toggleRowStatus(row)
      const active = isRowActive(row, statusField)
      toast(`${config.singular} ${active ? 'deactivated' : 'activated'}`, 'info')
      if (master.apiMode) await syncMasterLookups()
    } catch (e) {
      await handleAuthError(e)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    const { count, label } = master.countReferences(deleteTarget)
    if (count > 0) {
      toast(`Cannot delete — referenced by ${label}. Deactivate instead.`, 'error')
      setDeleteTarget(null)
      return
    }
    if (config.apiResource === 'roles' && deleteTarget.isSystem) {
      toast('System roles cannot be deleted', 'error')
      setDeleteTarget(null)
      return
    }
    try {
      await master.deleteRow(deleteTarget.id)
      toast(`${config.singular} deleted`, 'info')
      if (master.apiMode) await syncMasterLookups()
      setDeleteTarget(null)
    } catch (e) {
      await handleAuthError(e)
    }
  }

  const selectFields = config.fields.filter((f) => f.type === 'select')
  const lookupMaps = useMemo(() => {
    const m: Record<string, Record<string, string>> = {}
    for (const f of selectFields) {
      if (f.lookup) m[f.name] = nameMap(lookups[f.lookup] as any)
    }
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookups])

  const displayFields = config.fields.filter((f) => f.type !== 'textarea' && !f.formOnly && !f.hideInTable)

  const extraColumns: Column<Row>[] = []
  if (config.key === 'agencies') {
    extraColumns.push({
      key: 'districtName',
      header: 'District',
      width: '22%',
      render: (r) => {
        const label = r.districtName || lookupMaps.districtId?.[r.districtId] || ''
        return <span className="cell-muted" title={label || undefined}>{label || '—'}</span>
      },
    })
  }
  if (config.key === 'roles') {
    extraColumns.push({
      key: 'code',
      header: 'Code',
      width: 140,
      render: (r) => <span className="chip">{r.code}</span>,
    })
  }

  const columns: Column<Row>[] = [
    ...displayFields.map<Column<Row>>((f) => ({
      key: f.name,
      header: f.label,
      align: f.type === 'number' ? 'right' : 'left',
      width:
        f.name === 'name' ? undefined
          : f.type === 'select' ? '22%'
            : f.type === 'number' ? 140
              : '18%',
      render: (r) => {
        if (f.type === 'select') {
          const val = f.lookup ? lookupMaps[f.name]?.[r[f.name]] : r[f.name]
          return <span className="cell-muted" title={val || undefined}>{val || '—'}</span>
        }
        if (f.type === 'number') return formatCurrency(Number(r[f.name] || 0))
        if (f.name === 'name') {
          const label = String(r[f.name] ?? '')
          return <span className="cell-strong" title={label || undefined}>{label}</span>
        }
        const text = r[f.name] ? String(r[f.name]) : ''
        return text ? <span title={text}>{text}</span> : <span className="faint">—</span>
      },
    })),
    ...extraColumns,
    {
      key: 'status',
      header: 'Status',
      width: 120,
      render: (r) => <StatusBadge status={statusForBadge(r, statusField)} />,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: 128,
      className: 'actions-cell',
      render: (r) => (
        <span className="row-actions">
          <button className="icon-btn" title="Edit" onClick={() => openEdit(r)} disabled={!canWrite && master.apiMode}>
            <Pencil size={15} />
          </button>
          {canWrite && (
            <>
              <button
                className="icon-btn"
                title={isRowActive(r, statusField) ? 'Deactivate' : 'Activate'}
                onClick={() => toggleStatus(r)}
                disabled={config.key === 'roles' && r.isSystem}
              >
                <Power size={15} />
              </button>
              <button className="icon-btn icon-btn--danger" title="Delete" onClick={() => setDeleteTarget(r)} disabled={config.key === 'roles' && r.isSystem}>
                <Trash2 size={15} />
              </button>
            </>
          )}
        </span>
      ),
    },
  ]

  const countRows = master.allRowsForCounts
  const activeCount = master.activeCount
  const inactiveCount = master.inactiveCount

  const editKeys = config.fields
    .filter((f) => !f.formOnly)
    .map((f) => f.name)
  if (config.key === 'sites') editKeys.push('secondarySiteId', 'newSecondarySiteName')
  const canSaveEdit = !editing || isDirty(form, editing, editKeys)
  const nameDisabled = config.key === 'roles' && editing?.isSystem

  return (
    <div>
      <PageHeader
        title={config.title}
        desc={config.desc}
        actions={
          (canWrite || showMasterImport) ? (
            <>
              {showMasterImport && (
                <button type="button" className="btn" onClick={() => setImportOpen(true)}>
                  <FileUp size={16} /> Excel Import
                </button>
              )}
              {canWrite && (
                <button className="btn btn--primary" onClick={openCreate}><Plus size={16} /> Add {config.singular}</button>
              )}
            </>
          ) : undefined
        }
      />

      <div className="row" style={{ gap: 8, marginBottom: 16 }}>
        <Badge kind="active">{activeCount} active</Badge>
        <Badge kind="inactive">{inactiveCount} inactive</Badge>
        <span className="chip">{master.total} total</span>
      </div>

      <DataTable
        columns={columns}
        rows={master.rows}
        rowKey={(r) => r.id}
        searchText={(r) => String(r.name ?? '')}
        searchQuery={master.search}
        onSearchChange={(q) => { master.setSearch(q); master.setPage(1) }}
        serverSide={master.apiMode}
        total={master.total}
        page={master.page}
        pageSize={master.limit}
        onPageSizeChange={(size) => { master.setLimit(size); master.setPage(1) }}
        onPageChange={master.setPage}
        loading={false}
        searchPlaceholder={`Search ${config.singular.toLowerCase()}…`}
        emptyTitle={`No ${config.singular.toLowerCase()} records`}
        emptyDesc={`Click "Add ${config.singular}" to create the first one.`}
        toolbarRight={
          filterField ? (
            <div className="master-filter">
              <Field label={`Filter by ${filterField.label}`}>
                <SearchSelect
                  options={toOptions(lookups[filterField.lookup!] as any, { selectedId: master.parentFilter })}
                  value={master.parentFilter}
                  onChange={(v) => { master.setParentFilter(v); master.setPage(1) }}
                  placeholder="All"
                />
              </Field>
            </div>
          ) : undefined
        }
      />

      <Modal
        open={modalOpen}
        title={editing ? `Edit ${config.singular}` : `Add ${config.singular}`}
        subtitle={config.title}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button className="btn btn--primary" onClick={save} disabled={!canSaveEdit || master.saving || editLoading || !canWrite}>
              {master.saving ? 'Saving…' : editing ? 'Save changes' : `Create ${config.singular}`}
            </button>
          </>
        }
      >
        {config.key === 'roles' && editing?.isSystem && (
          <p style={{ margin: '0 0 16px', fontSize: 13, lineHeight: 1.55, color: 'var(--text-muted)' }}>
            Built-in system role — the role name cannot be changed here. To change{' '}
            <strong style={{ color: 'var(--text)' }}>which role a user has</strong>, go to{' '}
            <Link to="/admin/users">Admin → Users</Link>, open <strong>Edit user</strong>, and pick a role from the{' '}
            <strong>Role</strong> dropdown.
          </p>
        )}
        <div className={config.key === 'sites' ? 'form-grid form-grid--3' : 'form-grid'}>
          {config.fields.map((f) => (
            <FieldInput
              key={f.name}
              field={f}
              value={form[f.name]}
              error={errors[f.name]}
              lookups={lookups}
              disabled={nameDisabled && f.name === 'name'}
              hintOverride={nameDisabled && f.name === 'name' ? 'System roles cannot be renamed' : undefined}
              siteContext={
                config.key === 'sites' && f.name === 'secondarySiteId'
                  ? {
                      mainSiteId: editing?.id,
                      newSecondarySiteName: String(form.newSecondarySiteName ?? ''),
                      onPickExisting: (id) => {
                        setField('secondarySiteId', id ?? '')
                        setField('newSecondarySiteName', '')
                      },
                      onPickNew: (name) => {
                        setField('newSecondarySiteName', name)
                        setField('secondarySiteId', SITE_PENDING_SECONDARY)
                      },
                      onClear: () => {
                        setField('secondarySiteId', '')
                        setField('newSecondarySiteName', '')
                      },
                    }
                  : undefined
              }
              onChange={(v) => setField(f.name, v)}
            />
          ))}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Delete ${config.singular}?`}
        message={`This will permanently remove "${deleteTarget?.name}". Records referenced by transactions cannot be deleted — deactivate them instead.`}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {showDistrictImport && (
        <ApiImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          title="Import Districts"
          resource="districts"
          templateName="districts-template.xlsx"
          headers={['name', 'status']}
          sampleRow={{ name: 'Aurangabad', status: 'active' }}
          onImported={() => {
            void master.refresh()
            void syncMasterLookups()
          }}
        />
      )}

      {showAgencyImport && (
        <ApiImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          title="Import Agencies"
          resource="agencies"
          templateName="agencies-template.xlsx"
          headers={['Party', 'District']}
          sampleRow={{ Party: 'Heer Construction', District: '' }}
          columnsHint="Name column may be Party, Party Name, Agency, or Agency Name (required). District is optional — leave blank to import without a district. Status is not imported; new agencies are always active."
          onImported={() => {
            void master.refresh()
            void syncMasterLookups()
          }}
        />
      )}

      {showVendorImport && (
        <ApiImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          title="Import Vendors"
          resource="vendors"
          templateName="vendors-template.xlsx"
          headers={['Party', 'status']}
          sampleRow={{ Party: 'Heer Construction', status: 'active' }}
          onImported={() => {
            void syncMasterLookups()
          }}
        />
      )}

      {showSiteImport && (
        <ApiImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          title="Import Sites"
          resource="sites"
          templateName="sites-template.xlsx"
          headers={['Site']}
          sampleRow={{ Site: 'Meerut' }}
          columnsHint="Name column may be Site or Site Name (required). Status is not imported; new sites are always active main sites."
          onImported={() => {
            void master.refresh()
            void syncMasterLookups()
          }}
        />
      )}

      {showSecondarySiteImport && (
        <ApiImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          title="Import Secondary Sites"
          resource="secondary-sites"
          templateName="secondary-sites-template.xlsx"
          headers={['Secondary Site Name', 'Site']}
          sampleRow={{ 'Secondary Site Name': 'Camp A', Site: 'Meerut' }}
          columnsHint="Secondary Site Name is required (also accepts Secondary Site, Reference Site Name, or Name). Main site column may be Site or Site Name and must match an existing main site. Status is not imported; new secondary sites are always active."
          onImported={() => {
            void master.refresh()
            void syncMasterLookups()
          }}
        />
      )}
    </div>
  )
}

function FieldInput({
  field, value, error, lookups, disabled, hintOverride, siteContext, onChange,
}: {
  field: MasterFieldConfig
  value: any
  error?: string
  lookups: Lookups
  disabled?: boolean
  hintOverride?: string
  siteContext?: {
    mainSiteId?: string
    newSecondarySiteName: string
    onPickExisting: (id: string | null) => void
    onPickNew: (name: string) => void
    onClear: () => void
  }
  onChange: (v: any) => void
}) {
  const siteSecondaryOptions = useMemo(() => {
    if (!siteContext) return null
    const linked = secondarySitesForMainSite(lookups.secondarySites, siteContext.mainSiteId)
    const options = toOptions(linked)
    if (siteContext.newSecondarySiteName) {
      options.unshift({
        value: SITE_PENDING_SECONDARY,
        label: `${siteContext.newSecondarySiteName} (new)`,
      })
    }
    return options
  }, [lookups.secondarySites, siteContext])

  const selectValue = siteContext?.newSecondarySiteName
    ? SITE_PENDING_SECONDARY
    : (value ?? null)

  return (
    <Field label={field.label} required={field.required} hint={hintOverride ?? field.hint} error={error} full={field.full}>
      {field.type === 'text' && (
        <input className="input" value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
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
            if (raw === '') { onChange(''); return }
            const n = parseNonNegativeInput(raw)
            if (n == null) return
            onChange(n)
          }}
        />
      )}
      {field.type === 'textarea' && (
        <textarea className="textarea" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
      )}
      {field.type === 'select' && field.lookup && siteSecondaryOptions && (
        <SearchSelect
          options={siteSecondaryOptions}
          value={selectValue}
          onChange={(v) => {
            if (!v) {
              siteContext!.onClear()
              return
            }
            if (v === SITE_PENDING_SECONDARY) return
            siteContext!.onPickExisting(v)
          }}
          onCreateOption={field.creatable ? (q) => siteContext!.onPickNew(q.trim()) : undefined}
          createOptionLabel={(q) => `Add reference site "${q}"`}
          placeholder={`Select ${field.label.toLowerCase()}…`}
        />
      )}
      {field.type === 'select' && field.lookup && !siteSecondaryOptions && (
        <SearchSelect
          options={toOptions(
            field.lookup === 'sites'
              ? (lookups.sites as { id: string; name: string; status: string; parentSiteId?: string | null }[]).filter(
                  (s) => !s.parentSiteId || s.id === value,
                )
              : (lookups[field.lookup] as any),
            { selectedId: value },
          )}
          value={value ?? null}
          onChange={(v) => onChange(v)}
          placeholder={`Select ${field.label.toLowerCase()}…`}
        />
      )}
      {field.type === 'select' && !field.lookup && field.options && (
        <SearchSelect
          options={field.options.map((o) => ({ value: o, label: o }))}
          value={value ?? null}
          onChange={(v) => onChange(v)}
          placeholder={`Select ${field.label.toLowerCase()}…`}
        />
      )}
    </Field>
  )
}
