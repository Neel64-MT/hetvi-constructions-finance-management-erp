import { useEffect, useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, Power } from 'lucide-react'
import type { MasterConfig, MasterFieldConfig } from './masterConfigs'
import { useCollection, useLookups, type Lookups } from '../../data/hooks'
import { getCollection, insert, update, remove } from '../../data/store'
import { PageHeader, StatusBadge, Field, Badge } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import { toOptions, nameMap } from '../../lib/refs'
import { formatCurrency } from '../../lib/format'
import { isDirty } from '../../lib/dirty'
import { useToast } from '../../components/Toast'
import { blockNegativeNumberKeys, parseNonNegativeInput } from '../../lib/numbers'
import { isApiEnabled } from '../../config/env'
import { syncBanksFromApi } from '../../data/banksSync'
import * as banksApi from '../../api/resources/banks'
import type { Status } from '../../types'

type Row = Record<string, any>

export default function MasterPage({ config }: { config: MasterConfig }) {
  const rows = useCollection(config.collection) as unknown as Row[]
  const apiMaster = config.apiResource === 'banks' && isApiEnabled()
  const lookups = useLookups()
  const { toast } = useToast()

  useEffect(() => {
    if (!apiMaster) return
    syncBanksFromApi().catch(() => toast('Failed to load banks from API', 'error'))
  }, [apiMaster, toast])

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Row | null>(null)
  const [form, setForm] = useState<Row>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null)
  const [filterValue, setFilterValue] = useState<string | null>(null)

  const filterField = config.fields.find((f) => f.filterable)

  const openCreate = () => {
    const initial: Row = {}
    for (const f of config.fields) initial[f.name] = f.default ?? (f.type === 'number' ? 0 : '')
    if (filterField && filterValue) initial[filterField.name] = filterValue
    setForm(initial)
    setEditing(null)
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (row: Row) => {
    setForm({ ...row })
    setEditing(row)
    setErrors({})
    setModalOpen(true)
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
    // duplicate name guard
    const name = String(form.name ?? '').trim().toLowerCase()
    if (name) {
      const dup = rows.some(
        (r) => r.id !== editing?.id && String(r.name).trim().toLowerCase() === name &&
          (!filterField || r[filterField.name] === form[filterField.name]),
      )
      if (dup) e.name = 'A record with this name already exists'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const save = async () => {
    const editKeys = config.fields.map((f) => f.name)
    if (editing && !isDirty(form, editing, editKeys)) return
    if (!validate()) return
    const payload: Row = { status: editing?.status ?? 'active' }
    for (const f of config.fields) {
      let v = form[f.name]
      if (f.type === 'number') v = Number(v) || 0
      payload[f.name] = v
    }
    if (apiMaster && config.apiResource === 'banks') {
      try {
        if (editing) {
          await banksApi.updateBank(editing.id, payload)
          toast(`${config.singular} updated`)
        } else {
          await banksApi.createBank(payload as Parameters<typeof banksApi.createBank>[0])
          toast(`${config.singular} created`)
        }
        await syncBanksFromApi()
        setModalOpen(false)
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Save failed', 'error')
      }
      return
    }
    if (editing) {
      update(config.collection, editing.id, payload)
      toast(`${config.singular} updated`)
    } else {
      insert(config.collection, payload as any)
      toast(`${config.singular} created`)
    }
    setModalOpen(false)
  }

  const toggleStatus = async (row: Row) => {
    const next = row.status === 'active' ? 'inactive' : 'active'
    if (apiMaster && config.apiResource === 'banks') {
      try {
        await banksApi.setBankStatus(row.id, next as Status)
        await syncBanksFromApi()
        toast(`${config.singular} ${next === 'active' ? 'activated' : 'deactivated'}`, 'info')
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Status update failed', 'error')
      }
      return
    }
    update(config.collection, row.id, { status: next } as any)
    toast(`${config.singular} ${next === 'active' ? 'activated' : 'deactivated'}`, 'info')
  }

  const countReferences = (row: Row): { count: number; label: string } => {
    let count = 0
    const labels: string[] = []
    for (const ref of config.referencedBy) {
      const coll = getCollection(ref.collection) as unknown as Row[]
      const n = coll.filter((r) => ref.fields.some((f) => r[f] === row.id)).length
      if (n > 0) { count += n; labels.push(`${n} ${ref.label}`) }
    }
    return { count, label: labels.join(', ') }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    const { count, label } = countReferences(deleteTarget)
    if (count > 0) {
      toast(`Cannot delete — referenced by ${label}. Deactivate instead.`, 'error')
      setDeleteTarget(null)
      return
    }
    if (apiMaster && config.apiResource === 'banks') {
      try {
        await banksApi.deleteBank(deleteTarget.id)
        await syncBanksFromApi()
        toast(`${config.singular} deleted`, 'info')
        setDeleteTarget(null)
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Delete failed', 'error')
      }
      return
    }
    remove(config.collection, deleteTarget.id)
    toast(`${config.singular} deleted`, 'info')
    setDeleteTarget(null)
  }

  // ---- Columns -------------------------------------------------------------

  const selectFields = config.fields.filter((f) => f.type === 'select')
  const lookupMaps = useMemo(() => {
    const m: Record<string, Record<string, string>> = {}
    for (const f of selectFields) if (f.lookup) m[f.name] = nameMap(lookups[f.lookup] as any)
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookups])

  const displayFields = config.fields.filter((f) => f.type !== 'textarea')

  const columns: Column<Row>[] = [
    ...displayFields.map<Column<Row>>((f) => ({
      key: f.name,
      header: f.label,
      align: f.type === 'number' ? 'right' : 'left',
      render: (r) => {
        if (f.type === 'select') {
          const val = f.lookup ? lookupMaps[f.name]?.[r[f.name]] : r[f.name]
          return <span className="cell-muted">{val || '—'}</span>
        }
        if (f.type === 'number') return formatCurrency(Number(r[f.name] || 0))
        if (f.name === 'name') return <span className="cell-strong">{r[f.name]}</span>
        return r[f.name] ? String(r[f.name]) : <span className="faint">—</span>
      },
    })),
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <span className="row-actions">
          <button className="icon-btn" title="Edit" onClick={() => openEdit(r)}><Pencil size={15} /></button>
          <button className="icon-btn" title={r.status === 'active' ? 'Deactivate' : 'Activate'} onClick={() => toggleStatus(r)}>
            <Power size={15} />
          </button>
          <button className="icon-btn icon-btn--danger" title="Delete" onClick={() => setDeleteTarget(r)}><Trash2 size={15} /></button>
        </span>
      ),
    },
  ]

  const visibleRows = useMemo(() => {
    if (!filterField || !filterValue) return rows
    return rows.filter((r) => r[filterField.name] === filterValue)
  }, [rows, filterField, filterValue])

  const activeCount = rows.filter((r) => r.status === 'active').length
  const editKeys = config.fields.map((f) => f.name)
  const canSaveEdit = !editing || isDirty(form, editing, editKeys)

  return (
    <div>
      <PageHeader
        title={config.title}
        desc={config.desc}
        actions={<button className="btn btn--primary" onClick={openCreate}><Plus size={16} /> Add {config.singular}</button>}
      />

      <div className="row" style={{ gap: 8, marginBottom: 16 }}>
        <Badge kind="active">{activeCount} active</Badge>
        <Badge kind="inactive">{rows.length - activeCount} inactive</Badge>
        <span className="chip">{rows.length} total</span>
      </div>

      {filterField && (
        <div style={{ maxWidth: 320, marginBottom: 16 }}>
          <Field label={`Filter by ${filterField.label}`}>
            <SearchSelect
              options={toOptions(lookups[filterField.lookup!] as any, { selectedId: filterValue })}
              value={filterValue}
              onChange={setFilterValue}
              placeholder="All"
            />
          </Field>
        </div>
      )}

      <DataTable
        columns={columns}
        rows={visibleRows}
        rowKey={(r) => r.id}
        searchText={(r) => String(r.name ?? '')}
        searchPlaceholder={`Search ${config.singular.toLowerCase()}…`}
        emptyTitle={`No ${config.singular.toLowerCase()} records`}
        emptyDesc={`Click "Add ${config.singular}" to create the first one.`}
      />

      <Modal
        open={modalOpen}
        title={editing ? `Edit ${config.singular}` : `Add ${config.singular}`}
        subtitle={config.title}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button className="btn btn--primary" onClick={save} disabled={!canSaveEdit}>
              {editing ? 'Save changes' : `Create ${config.singular}`}
            </button>
          </>
        }
      >
        <div className="form-grid">
          {config.fields.map((f) => (
            <FieldInput key={f.name} field={f} value={form[f.name]} error={errors[f.name]} lookups={lookups} onChange={(v) => setField(f.name, v)} />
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
    </div>
  )
}

function FieldInput({
  field, value, error, lookups, onChange,
}: {
  field: MasterFieldConfig
  value: any
  error?: string
  lookups: Lookups
  onChange: (v: any) => void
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
      {field.type === 'select' && field.lookup && (
        <SearchSelect
          options={toOptions(lookups[field.lookup] as any, { selectedId: value })}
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
