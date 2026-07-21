import { useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, Eye } from 'lucide-react'
import type { Investor } from '../../types'
import { useCollection } from '../../data/hooks'
import { insert, update } from '../../data/store'
import { PageHeader, Field, InfoRow, Badge } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import { useToast } from '../../components/Toast'
import { isDirty } from '../../lib/dirty'
import { deleteInvestor } from '../../lib/investments'
import { isApiEnabled } from '../../config/env'
import InvestorListApi from './InvestorListApi'

interface InvestorForm {
  name: string
  phone: string
  email: string
}

const emptyForm = (): InvestorForm => ({ name: '', phone: '', email: '' })

const EDIT_KEYS = ['name', 'phone', 'email']

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function digitsOnly(s: string): string {
  return s.replace(/\D/g, '')
}

/** Normalize for uniqueness: prefer last 10 digits (handles +91 prefix). */
function phoneKey(s: string): string {
  const d = digitsOnly(s)
  if (!d) return ''
  return d.length > 10 ? d.slice(-10) : d
}

function InvestorListDemo() {
  const investors = useCollection('investors')
  const { toast } = useToast()

  const [modalOpen, setModalOpen] = useState(false)
  const [viewTarget, setViewTarget] = useState<Investor | null>(null)
  const [editing, setEditing] = useState<Investor | null>(null)
  const [form, setForm] = useState<InvestorForm>(emptyForm())
  const [baseline, setBaseline] = useState<InvestorForm | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<Investor | null>(null)

  const rows = useMemo(
    () => investors.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    [investors],
  )

  const openCreate = () => {
    setForm(emptyForm())
    setBaseline(null)
    setEditing(null)
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (row: Investor) => {
    const initial: InvestorForm = {
      name: row.name,
      phone: row.phone,
      email: row.email ?? '',
    }
    setForm(initial)
    setBaseline(initial)
    setEditing(row)
    setErrors({})
    setModalOpen(true)
  }

  const validate = (f: InvestorForm): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.name.trim()) e.name = 'Required'

    const key = phoneKey(f.phone)
    if (!f.phone.trim()) e.phone = 'Required'
    else if (key.length < 10) e.phone = 'Enter a valid phone (at least 10 digits)'
    else {
      const phoneDup = investors.some(
        (r) => r.id !== editing?.id && phoneKey(r.phone) === key,
      )
      if (phoneDup) e.phone = 'This phone number is already used by another investor'
    }

    const email = f.email.trim()
    if (email && !EMAIL_RE.test(email)) e.email = 'Enter a valid email'
    if (email) {
      const emailDup = investors.some(
        (r) =>
          r.id !== editing?.id &&
          (r.email ?? '').trim().toLowerCase() === email.toLowerCase(),
      )
      if (emailDup) e.email = 'An investor with this email already exists'
    }
    return e
  }

  const save = () => {
    if (editing && baseline && !isDirty(form, baseline, EDIT_KEYS)) return
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return

    const payload = {
      name: form.name.trim(),
      phone: digitsOnly(form.phone) || form.phone.trim(),
      email: form.email.trim() || undefined,
      status: (editing?.status ?? 'active') as Investor['status'],
    }

    if (editing) {
      update('investors', editing.id, payload)
      toast('Investor updated')
    } else {
      insert('investors', payload)
      toast('Investor created')
    }
    setModalOpen(false)
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    const res = deleteInvestor(deleteTarget)
    if (!res.ok) {
      toast(res.error ?? 'Cannot delete investor', 'error')
      setDeleteTarget(null)
      return
    }
    toast('Investor deleted', 'info')
    setDeleteTarget(null)
  }

  const canSaveEdit = !editing || !baseline || isDirty(form, baseline, EDIT_KEYS)

  const columns: Column<Investor>[] = [
    {
      key: 'name',
      header: 'Name',
      render: (r) => <span className="cell-strong">{r.name}</span>,
    },
    {
      key: 'phone',
      header: 'Phone Number',
      render: (r) => <span className="cell-muted">{r.phone}</span>,
    },
    {
      key: 'email',
      header: 'Email',
      render: (r) =>
        r.email ? <span className="cell-muted">{r.email}</span> : <span className="faint">—</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <span className="row-actions">
          <button className="icon-btn" title="View" onClick={() => setViewTarget(r)}>
            <Eye size={15} />
          </button>
          <button className="icon-btn" title="Edit" onClick={() => openEdit(r)}>
            <Pencil size={15} />
          </button>
          <button
            className="icon-btn icon-btn--danger"
            title="Delete"
            onClick={() => setDeleteTarget(r)}
          >
            <Trash2 size={15} />
          </button>
        </span>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Investor Profile"
        actions={
          <button className="btn btn--primary" onClick={openCreate}>
            <Plus size={16} /> Add Investor
          </button>
        }
      />

      <div className="row" style={{ gap: 8, marginBottom: 16 }}>
        <Badge kind="active">{investors.filter((i) => i.status === 'active').length} active</Badge>
        <span className="chip">{investors.length} total</span>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        searchText={(r) => `${r.name} ${r.phone} ${r.email ?? ''}`}
        searchPlaceholder="Search name / phone / email…"
        emptyTitle="No investors"
        emptyDesc='Click "Add Investor" to create the first profile.'
        pageSize={10}
        exportConfig={{
          filename: 'investors.xlsx',
          headers: ['Name', 'Phone', 'Email', 'Status'],
          mapRow: (r) => ({
            Name: r.name,
            Phone: r.phone,
            Email: r.email ?? '',
            Status: r.status,
          }),
        }}
      />

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Investor' : 'Add Investor'}
        subtitle="Investor Profile"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button className="btn btn--primary" onClick={save} disabled={!canSaveEdit}>
              {editing ? 'Save changes' : 'Create Investor'}
            </button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Name" required error={errors.name} full>
            <input
              className="input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Investor full name"
            />
          </Field>
          <Field label="Phone Number" required error={errors.phone} hint="Must be unique across investors">
            <input
              className="input"
              value={form.phone}
              onChange={(e) => {
                setForm({ ...form, phone: e.target.value })
                if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }))
              }}
              onBlur={() => {
                const e = validate(form)
                if (e.phone) setErrors((prev) => ({ ...prev, phone: e.phone }))
              }}
              placeholder="10-digit mobile"
              inputMode="tel"
            />
          </Field>
          <Field label="Email" error={errors.email}>
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="name@example.com"
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!viewTarget}
        title="Investor Details"
        subtitle={viewTarget?.name}
        onClose={() => setViewTarget(null)}
        footer={
          <>
            <button className="btn" onClick={() => setViewTarget(null)}>
              Close
            </button>
            {viewTarget && (
              <button
                className="btn btn--primary"
                onClick={() => {
                  const row = viewTarget
                  setViewTarget(null)
                  openEdit(row)
                }}
              >
                Edit
              </button>
            )}
          </>
        }
      >
        {viewTarget && (
          <div className="card" style={{ border: 'none', boxShadow: 'none', padding: 0 }}>
            <div className="card__body" style={{ padding: 0 }}>
              <InfoRow label="Name" value={viewTarget.name} />
              <InfoRow label="Phone Number" value={viewTarget.phone} />
              <InfoRow label="Email" value={viewTarget.email || '—'} />
              <InfoRow
                label="Status"
                value={<Badge kind={viewTarget.status}>{viewTarget.status}</Badge>}
              />
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete investor?"
        message={`This will permanently remove "${deleteTarget?.name}". Investors with investments cannot be deleted.`}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}

export default function InvestorList() {
  if (isApiEnabled()) return <InvestorListApi />
  return <InvestorListDemo />
}
