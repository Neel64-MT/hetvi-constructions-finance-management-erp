import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, Power } from 'lucide-react'
import { PageHeader, StatusBadge, Field, EmptyState } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchSelect from '../../components/SearchSelect'
import { PasswordInput } from '../../components/PasswordInput'
import { useToast } from '../../components/Toast'
import { useLookups } from '../../data/hooks'
import { toOptions } from '../../lib/refs'
import { fetchAllPages } from '../../api/listParams'
import * as usersApi from '../../api/resources/users'
import * as rolesApi from '../../api/resources/roles'
import { ApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { hasPermission } from '../../lib/permissions'
import { fieldErrorsFromApi, messageFromApi } from '../../lib/apiErrors'
import { validatePassword } from '../../lib/authValidation'
import { isApiEnabled } from '../../config/env'
import type { AdminUser, Role } from '../../types'
import { useSyncPageLoading } from '../../context/PageLoadingContext'
import { syncRolesFromApi } from '../../data/rolesSync'

type Row = AdminUser

export default function UsersPage() {
  if (!isApiEnabled()) {
    return <EmptyState title="Users" desc="Connect to the backend API to manage users." />
  }

  return <UsersPageContent />
}

function UsersPageContent() {
  const { user } = useAuth()
  const canManage = hasPermission(user, 'auth:manage')

  if (!canManage) {
    return <EmptyState title="Users" desc="You do not have permission to manage users." />
  }

  return <UsersPageBody />
}

function UsersPageBody() {
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const lookups = useLookups()
  const canManage = true

  const [items, setItems] = useState<Row[]>([])
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [loading, setLoading] = useState(false)
  useSyncPageLoading(loading)
  const [filterRole, setFilterRole] = useState<string | null>(null)
  const [filterDistrict, setFilterDistrict] = useState<string | null>(null)
  const [filterAgency, setFilterAgency] = useState<string | null>(null)
  const [filterActive, setFilterActive] = useState<string | null>(null)

  const [roles, setRoles] = useState<Role[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Row | null>(null)
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    roleId: '',
    districtId: null as string | null,
    agencyId: null as string | null,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(t)
  }, [search])

  const loadRoles = useCallback(async () => {
    try {
      const list = await fetchAllPages((p, lim) =>
        rolesApi.listRoles({ page: p, limit: lim, sortBy: 'name', sortOrder: 'asc' }),
      )
      setRoles(list)
      void syncRolesFromApi().catch(() => { /* lookups optional */ })
    } catch {
      // Fall back to cached lookups without re-binding this callback to them
      // (avoids reload loops that remount the modal and steal input focus).
      setRoles((prev) => (prev.length ? prev : (lookups.roles as Role[])))
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- intentional: load once / on demand

  useEffect(() => {
    if (canManage) void loadRoles()
  }, [canManage, loadRoles])

  const handleAuthError = async (e: unknown) => {
    if (e instanceof ApiError && e.status === 401) {
      await logout()
      return
    }
    if (e instanceof ApiError && e.status === 403) {
      toast('You do not have permission for this action', 'error')
      return
    }
    setErrors(fieldErrorsFromApi(e))
    toast(messageFromApi(e), 'error')
  }

  const currentUserId = user?.id

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const result = await usersApi.listUsers({
        page,
        limit,
        search: debouncedSearch || undefined,
        roleId: filterRole ?? undefined,
        districtId: filterDistrict ?? undefined,
        agencyId: filterAgency ?? undefined,
        isActive: filterActive === 'true' ? true : filterActive === 'false' ? false : undefined,
        sortBy: 'name',
        sortOrder: 'asc',
      })
      const others = currentUserId
        ? result.items.filter((row) => row.id !== currentUserId)
        : result.items
      setItems(others)
      setTotal(Math.max(0, result.total - (currentUserId ? 1 : 0)))
    } catch (e) {
      await handleAuthError(e)
    } finally {
      setLoading(false)
    }
  }, [page, limit, debouncedSearch, filterRole, filterDistrict, filterAgency, filterActive, currentUserId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const rolePool = roles.length ? roles : (lookups.roles as Role[])

  const filterRoleOptions = useMemo(
    () => toOptions(rolePool, { selectedId: filterRole }),
    [rolePool, filterRole],
  )

  const formRoleOptions = useMemo(
    () => toOptions(rolePool, { selectedId: form.roleId }),
    [rolePool, form.roleId],
  )

  const formAgencyOptions = useMemo(() => {
    const rows = lookups.agencies.filter((a) => !form.districtId || a.districtId === form.districtId)
    return toOptions(rows, { selectedId: form.agencyId })
  }, [lookups.agencies, form.districtId, form.agencyId])

  const openCreate = () => {
    setEditing(null)
    setForm({ name: '', email: '', password: '', phone: '', roleId: '', districtId: null, agencyId: null })
    setErrors({})
    setModalOpen(true)
    void loadRoles()
  }

  const resolveRoleId = useCallback(
    (row: Pick<Row, 'roleId' | 'roleCode'>) => {
      if (row.roleId) return row.roleId
      const pool = roles.length ? roles : (lookups.roles as Role[])
      return pool.find((r) => r.code === row.roleCode)?.id ?? ''
    },
    [roles, lookups.roles],
  )

  const openEdit = async (row: Row) => {
    if (currentUserId && row.id === currentUserId) {
      toast('You cannot edit your own account here', 'warning')
      return
    }
    setErrors({})
    setModalOpen(true)
    setEditing(row)
    setForm({
      name: row.name,
      email: row.email,
      password: '',
      phone: row.phone ?? '',
      roleId: resolveRoleId(row),
      districtId: row.districtId ?? null,
      agencyId: row.agencyId ?? null,
    })
    void loadRoles()
    try {
      const fresh = await usersApi.getUser(row.id)
      setForm({
        name: fresh.name,
        email: fresh.email,
        password: '',
        phone: fresh.phone ?? '',
        roleId: resolveRoleId(fresh),
        districtId: fresh.districtId ?? null,
        agencyId: fresh.agencyId ?? null,
      })
    } catch (e) {
      await handleAuthError(e)
      setModalOpen(false)
    }
  }

  const save = async () => {
    if (editing && currentUserId && editing.id === currentUserId) {
      toast('You cannot edit your own account here', 'warning')
      return
    }
    const e: Record<string, string> = {}
    if (!form.name.trim()) e.name = 'Required'
    if (!form.email.trim()) e.email = 'Required'
    if (!editing) {
      const passwordErr = validatePassword(form.password)
      if (passwordErr) e.password = passwordErr
    } else if (form.password) {
      const passwordErr = validatePassword(form.password)
      if (passwordErr) e.password = passwordErr
    }
    if (!form.roleId) e.roleId = 'Required'
    setErrors(e)
    if (Object.keys(e).length) return

    setSaving(true)
    try {
      if (editing) {
        const patch: usersApi.UserUpdateInput = {
          name: form.name.trim(),
          email: form.email.trim(),
          roleId: form.roleId,
          phone: form.phone.trim() || undefined,
          districtId: form.districtId,
          agencyId: form.agencyId,
        }
        if (form.password) patch.password = form.password
        await usersApi.updateUser(editing.id, patch)
        toast(form.roleId !== editing.roleId ? 'User role updated' : 'User updated')
      } else {
        await usersApi.createUser({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          roleId: form.roleId,
          phone: form.phone.trim() || undefined,
          districtId: form.districtId,
          agencyId: form.agencyId,
        })
        toast('User created')
      }
      setForm((f) => ({ ...f, password: '' }))
      setModalOpen(false)
      await refresh()
    } catch (err) {
      await handleAuthError(err)
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (row: Row) => {
    if (currentUserId && row.id === currentUserId) {
      toast('You cannot deactivate your own account', 'warning')
      return
    }
    try {
      await usersApi.setUserStatus(row.id, !row.isActive)
      toast(`User ${row.isActive ? 'deactivated' : 'activated'}`, 'info')
      await refresh()
    } catch (e) {
      await handleAuthError(e)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    if (currentUserId && deleteTarget.id === currentUserId) {
      toast('You cannot delete your own account', 'warning')
      setDeleteTarget(null)
      return
    }
    try {
      await usersApi.deleteUser(deleteTarget.id)
      toast('User deleted', 'info')
      setDeleteTarget(null)
      await refresh()
    } catch (e) {
      await handleAuthError(e)
    }
  }

  const columns: Column<Row>[] = [
    { key: 'name', header: 'Name', render: (r) => <span className="cell-strong">{r.name}</span> },
    { key: 'email', header: 'Email', render: (r) => r.email },
    { key: 'role', header: 'Role', render: (r) => <span className="cell-muted">{r.displayRole || r.roleCode}</span> },
    { key: 'district', header: 'District', render: (r) => r.districtName ?? '—' },
    { key: 'agency', header: 'Agency', render: (r) => r.agencyName ?? '—' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.isActive ? 'active' : 'inactive'} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <span className="row-actions">
          {canManage && (
            <>
              <button type="button" className="icon-btn" title="Edit" onClick={() => void openEdit(r)}><Pencil size={15} /></button>
              <button type="button" className="icon-btn" title={r.isActive ? 'Deactivate' : 'Activate'} onClick={() => void toggleActive(r)}>
                <Power size={15} />
              </button>
              <button type="button" className="icon-btn icon-btn--danger" title="Delete" onClick={() => setDeleteTarget(r)}><Trash2 size={15} /></button>
            </>
          )}
        </span>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Users"
        desc="Create users and assign roles here. Role Master only edits role definitions (system role names stay fixed)."
        actions={canManage ? <button type="button" className="btn btn--primary" onClick={openCreate}><Plus size={16} /> Add user</button> : undefined}
      />

      <div className="grid-2" style={{ marginBottom: 16, gap: 12 }}>
        <Field label="Filter by role">
          <SearchSelect
            options={filterRoleOptions}
            value={filterRole}
            onChange={(v) => { setFilterRole(v); setPage(1) }}
            placeholder="All roles"
          />
        </Field>
        <Field label="Active">
          <SearchSelect
            options={[
              { value: 'true', label: 'Active' },
              { value: 'false', label: 'Inactive' },
            ]}
            value={filterActive}
            onChange={(v) => { setFilterActive(v); setPage(1) }}
            placeholder="All"
          />
        </Field>
        <Field label="District">
          <SearchSelect
            options={toOptions(lookups.districts, { selectedId: filterDistrict })}
            value={filterDistrict}
            onChange={(v) => { setFilterDistrict(v); setFilterAgency(null); setPage(1) }}
            placeholder="All districts"
          />
        </Field>
        <Field label="Agency">
          <SearchSelect
            options={toOptions(
              lookups.agencies.filter((a) => !filterDistrict || a.districtId === filterDistrict),
              { selectedId: filterAgency },
            )}
            value={filterAgency}
            onChange={(v) => { setFilterAgency(v); setPage(1) }}
            placeholder="All agencies"
          />
        </Field>
      </div>

      <DataTable
        columns={columns}
        rows={items}
        rowKey={(r) => r.id}
        searchText={(r) => `${r.name} ${r.email}`}
        searchQuery={search}
        onSearchChange={(q) => { setSearch(q); setPage(1) }}
        serverSide
        total={total}
        page={page}
        pageSize={limit}
        onPageSizeChange={(size) => { setLimit(size); setPage(1) }}
        onPageChange={setPage}
        loading={false}
        emptyTitle="No users"
        emptyDesc="Add a user to get started."
      />

      <Modal
        open={modalOpen}
        title={editing ? 'Edit user' : 'Add user'}
        subtitle="User administration"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={saving || !canManage}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create user'}
            </button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Name" required error={errors.name}>
            <input className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </Field>
          <Field label="Email" required error={errors.email}>
            <input className="input" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          </Field>
          <Field label="Password" required={!editing} hint={editing ? 'Leave blank to keep current password' : 'Min 8 chars, upper, lower, digit'} error={errors.password}>
            <PasswordInput
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              autoComplete="new-password"
            />
          </Field>
          <Field label="Phone">
            <input className="input" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          </Field>
          <Field label="Role" required error={errors.roleId} hint="Select or change the user’s assigned role">
            <SearchSelect
              options={formRoleOptions}
              value={form.roleId || null}
              onChange={(v) => setForm((f) => ({ ...f, roleId: v ?? '' }))}
              placeholder="Select role"
              clearable={false}
            />
          </Field>
          <Field label="District">
            <SearchSelect
              options={toOptions(lookups.districts, { selectedId: form.districtId })}
              value={form.districtId}
              onChange={(v) => setForm((f) => ({ ...f, districtId: v, agencyId: null }))}
              placeholder="Optional"
            />
          </Field>
          <Field label="Agency">
            <SearchSelect
              options={formAgencyOptions}
              value={form.agencyId}
              onChange={(v) => setForm((f) => ({ ...f, agencyId: v }))}
              placeholder="Optional"
            />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete user?"
        message={`Remove "${deleteTarget?.name}"? They will no longer be able to sign in.`}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
