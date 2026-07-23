import { useEffect, useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, Eye } from 'lucide-react'
import { PageHeader, Field, InfoRow, Badge } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { useSyncPageLoading } from '../../context/PageLoadingContext'
import { isDirty } from '../../lib/dirty'
import type { InvestorRow } from '../../lib/investmentMappers'
import { canWriteInvestments } from '../../lib/permissions'
import { useServerInvestors, type InvestorListFilters } from './useServerInvestors'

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

function phoneKey(s: string): string {
  const d = digitsOnly(s)
  if (!d) return ''
  return d.length > 10 ? d.slice(-10) : d
}

const emptyFilters = (): InvestorListFilters => ({ status: '' })

export default function InvestorListApi() {
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const investors = useServerInvestors()
  useSyncPageLoading(investors.loading || investors.saving)
  const canWrite = canWriteInvestments(user)

  const [filters] = useState(emptyFilters)
  const [modalOpen, setModalOpen] = useState(false)
  const [viewTarget, setViewTarget] = useState<InvestorRow | null>(null)
  const [editing, setEditing] = useState<InvestorRow | null>(null)
  const [form, setForm] = useState<InvestorForm>(emptyForm())
  const [baseline, setBaseline] = useState<InvestorForm | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [deleteTarget, setDeleteTarget] = useState<InvestorRow | null>(null)

  const handleAuthError = async (e: unknown) => {
    const { fieldErrors, message, status } = investors.parseApiError(e)
    if (status === 401) {
      await logout()
      return
    }
    if (status === 403) {
      toast('You do not have permission for this action', 'error')
      return
    }
    setErrors(fieldErrors)
    toast(message, 'error')
  }

  useEffect(() => {
    void investors.refresh(filters).catch((e) => {
      void handleAuthError(e)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when list query inputs change
  }, [filters, investors.page, investors.debouncedSearch, investors.refresh])

  const openCreate = () => {
    if (!canWrite) {
      toast('You do not have permission for this action', 'error')
      return
    }
    setForm(emptyForm())
    setBaseline(null)
    setEditing(null)
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (row: InvestorRow) => {
    if (!canWrite) {
      toast('You do not have permission for this action', 'error')
      return
    }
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

    const email = f.email.trim()
    if (email && !EMAIL_RE.test(email)) e.email = 'Enter a valid email'
    return e
  }

  const save = async () => {
    if (editing && baseline && !isDirty(form, baseline, EDIT_KEYS)) return
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return

    try {
      if (editing) {
        await investors.updateInvestor(editing.id, {
          name: form.name,
          phone: form.phone,
          email: form.email,
          status: editing.status,
        })
        toast('Investor updated')
      } else {
        await investors.createInvestor({
          name: form.name,
          phone: form.phone,
          email: form.email,
          status: 'active',
        })
        toast('Investor created')
      }
      setModalOpen(false)
      await investors.refresh(filters)
    } catch (err) {
      await handleAuthError(err)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await investors.removeInvestor(deleteTarget.id)
      toast('Investor deleted', 'info')
      setDeleteTarget(null)
      await investors.refresh(filters)
    } catch (err) {
      await handleAuthError(err)
      setDeleteTarget(null)
    }
  }

  const canSaveEdit = !editing || !baseline || isDirty(form, baseline, EDIT_KEYS)

  const columns: Column<InvestorRow>[] = useMemo(() => [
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
            onClick={() => {
              if (!canWrite) {
                toast('You do not have permission for this action', 'error')
                return
              }
              setDeleteTarget(r)
            }}
          >
            <Trash2 size={15} />
          </button>
        </span>
      ),
    },
  ], [canWrite, toast])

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
        <span className="chip">{investors.total} total</span>
      </div>

      <DataTable
        columns={columns}
        rows={investors.items}
        rowKey={(r) => r.id}
        searchQuery={investors.search}
        onSearchChange={investors.setSearch}
        searchPlaceholder="Search name / phone / email…"
        emptyTitle="No investors"
        emptyDesc='Click "Add Investor" to create the first profile.'
        pageSize={investors.limit}
        serverSide
        total={investors.total}
        page={investors.page}
        onPageChange={investors.setPage}
        onPageSizeChange={(size) => { investors.setLimit(size); investors.setPage(1) }}
        loading={investors.loading}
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
            <button className="btn" onClick={() => setModalOpen(false)} disabled={investors.saving}>
              Cancel
            </button>
            <button
              className="btn btn--primary"
              onClick={() => void save()}
              disabled={!canSaveEdit || investors.saving}
            >
              {investors.saving
                ? editing
                  ? 'Saving…'
                  : 'Creating…'
                : editing
                  ? 'Save changes'
                  : 'Create Investor'}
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
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
