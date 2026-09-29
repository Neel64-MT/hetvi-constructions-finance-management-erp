import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FilePlus2, FileSpreadsheet, FolderOpen, Pencil, Trash2, Upload } from 'lucide-react'
import { PageHeader, Field, Badge, EmptyState } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import Modal from '../../components/Modal'
import ConfirmDialog from '../../components/ConfirmDialog'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { isApiEnabled } from '../../config/env'
import type { SpreadsheetScope, SpreadsheetSummary } from '../../api/excelSheetTypes'
import {
  createSpreadsheet,
  deleteSpreadsheet,
  renameSpreadsheet,
  spreadsheetConflictOf,
} from '../../api/resources/excelSheets'
import { messageFromApi } from '../../lib/apiErrors'
import { canWriteSpreadsheets } from '../../lib/permissions'
import ImportSheetModal from './components/ImportSheetModal'
import { useSpreadsheetList } from './hooks/useSpreadsheetList'
import './excelSheets.css'

const SCOPES: { value: SpreadsheetScope; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'recent', label: 'Recent' },
  { value: 'owned', label: 'Owned by me' },
  { value: 'shared', label: 'Shared with me' },
]

const ROLE_LABEL = { owner: 'Owner', editor: 'Editor', viewer: 'Viewer' } as const
const ROLE_BADGE = { owner: 'active', editor: 'credit', viewer: 'inactive' } as const

export function relativeTime(iso: string | null, now = Date.now()): string {
  if (!iso) return '—'
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return '—'
  const s = Math.max(0, Math.round((now - t) / 1000))
  if (s < 60) return 'Just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hr ago`
  const d = Math.round(h / 24)
  if (d < 7) return `${d} day${d === 1 ? '' : 's'} ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function validateSpreadsheetName(name: string): string | null {
  const n = name.trim()
  if (!n) return 'Name is required'
  if (n.length > 255) return 'Name must be 255 characters or fewer'
  return null
}

type NameDialog = { mode: 'create' } | { mode: 'rename'; target: SpreadsheetSummary }

export default function ExcelSheetsPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user } = useAuth()
  const list = useSpreadsheetList()
  const canWrite = canWriteSpreadsheets(user)

  const [nameDialog, setNameDialog] = useState<NameDialog | null>(null)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<SpreadsheetSummary | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [importOpen, setImportOpen] = useState(false)

  if (!isApiEnabled()) {
    return (
      <EmptyState
        icon={<FileSpreadsheet size={26} />}
        title="Excel Sheet needs the backend"
        desc="Spreadsheets are stored on the server. Configure the API to use this module."
      />
    )
  }

  const open = (s: SpreadsheetSummary) => navigate(`/excel-sheets/${s.id}`)

  const openCreate = () => {
    setName('Untitled spreadsheet')
    setNameError(null)
    setNameDialog({ mode: 'create' })
  }

  const openRename = (s: SpreadsheetSummary) => {
    setName(s.name)
    setNameError(null)
    setNameDialog({ mode: 'rename', target: s })
  }

  const submitName = async () => {
    if (!nameDialog) return
    const err = validateSpreadsheetName(name)
    setNameError(err)
    if (err) return
    setSaving(true)
    try {
      if (nameDialog.mode === 'create') {
        const created = await createSpreadsheet(name.trim())
        toast('Spreadsheet created')
        setNameDialog(null)
        navigate(`/excel-sheets/${created.id}`)
        return
      }
      await renameSpreadsheet(nameDialog.target.id, name.trim(), nameDialog.target.version)
      toast('Spreadsheet renamed')
      setNameDialog(null)
      await list.refresh()
    } catch (e) {
      const conflict = spreadsheetConflictOf(e)
      if (conflict?.reason === 'VERSION_CONFLICT') {
        toast('Someone else changed this spreadsheet. The list has been refreshed; please try again.', 'warning')
        setNameDialog(null)
        await list.refresh()
      } else {
        setNameError(messageFromApi(e, 'Could not save the name'))
      }
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteSpreadsheet(deleteTarget.id)
      toast('Spreadsheet deleted', 'info')
      setDeleteTarget(null)
      await list.refresh()
    } catch (e) {
      toast(messageFromApi(e, 'Could not delete the spreadsheet'), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const columns: Column<SpreadsheetSummary>[] = [
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      render: (s) => (
        <span className="xs-name-cell">
          <FileSpreadsheet size={16} className="xs-name-cell__icon" aria-hidden />
          <span className="cell-strong">{s.name}</span>
        </span>
      ),
    },
    { key: 'owner', header: 'Owner', render: (s) => (s.owner.id === user?.id ? 'Me' : s.owner.name) },
    { key: 'role', header: 'Access', width: 110, render: (s) => <Badge kind={ROLE_BADGE[s.role]}>{ROLE_LABEL[s.role]}</Badge> },
    { key: 'sheetCount', header: 'Sheets', width: 80, align: 'right', render: (s) => s.sheetCount },
    { key: 'lastOpenedAt', header: 'Last opened', sortable: true, width: 140, render: (s) => relativeTime(s.lastOpenedAt) },
    { key: 'updatedAt', header: 'Modified', sortable: true, width: 140, render: (s) => relativeTime(s.updatedAt) },
    {
      key: 'actions',
      header: '',
      width: 148,
      align: 'right',
      className: 'actions-cell',
      render: (s) => (
        <div className="row-actions" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <button type="button" className="icon-btn" title="Open" aria-label={`Open ${s.name}`} onClick={() => open(s)}>
            <FolderOpen size={15} />
          </button>
          {canWrite && s.role === 'owner' && (
            <>
              <button type="button" className="icon-btn" title="Rename" aria-label={`Rename ${s.name}`} onClick={() => openRename(s)}>
                <Pencil size={15} />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--danger"
                title="Delete"
                aria-label={`Delete ${s.name}`}
                onClick={() => setDeleteTarget(s)}
              >
                <Trash2 size={15} />
              </button>
            </>
          )}
        </div>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title="Excel Sheet"
        desc="Create, import and share spreadsheets. Changes are saved automatically."
        actions={
          canWrite ? (
            <>
              <button type="button" className="btn" onClick={() => setImportOpen(true)}>
                <Upload size={16} /> Import .xlsx
              </button>
              <button type="button" className="btn btn--primary" onClick={openCreate}>
                <FilePlus2 size={16} /> New spreadsheet
              </button>
            </>
          ) : null
        }
      />

      {list.error && (
        <div className="xs-banner xs-banner--error" role="alert">
          {list.error}
          <button type="button" className="btn btn--sm" onClick={() => void list.refresh()}>Retry</button>
        </div>
      )}

      <div className="card xs-list">
        <div className="card__body">
          <DataTable
            columns={columns}
            rows={list.items}
            rowKey={(s) => s.id}
            serverSide
            loading={list.loading}
            total={list.total}
            page={list.page}
            onPageChange={list.setPage}
            pageSize={list.limit}
            onPageSizeChange={list.setLimit}
            searchQuery={list.search}
            onSearchChange={list.setSearch}
            searchPlaceholder="Search spreadsheets…"
            sortBy={list.scope === 'recent' ? 'lastOpenedAt' : list.sortBy}
            sortOrder={list.sortOrder}
            onSortChange={(by, order) => {
              if (by === 'name' || by === 'updatedAt' || by === 'lastOpenedAt') list.setSortBy(by)
              list.setSortOrder(order === 'asc' ? 'asc' : 'desc')
            }}
            onRowClick={open}
            emptyTitle={list.loading ? 'Loading…' : list.search ? 'No matching spreadsheets' : 'No spreadsheets yet'}
            emptyDesc={
              list.loading
                ? undefined
                : list.search
                  ? 'Try a different search.'
                  : canWrite
                    ? 'Create a new spreadsheet or import an Excel file to get started.'
                    : 'Spreadsheets shared with you will appear here.'
            }
            toolbarStart={
              <div className="report-tabs" role="tablist" aria-label="Spreadsheet filter">
                {SCOPES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    role="tab"
                    aria-selected={list.scope === s.value}
                    className={`btn${list.scope === s.value ? '' : ' btn--ghost'}`}
                    onClick={() => list.setScope(s.value)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            }
          />
        </div>
      </div>

      <Modal
        open={nameDialog !== null}
        title={nameDialog?.mode === 'rename' ? 'Rename spreadsheet' : 'New spreadsheet'}
        size="sm"
        onClose={() => !saving && setNameDialog(null)}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setNameDialog(null)} disabled={saving}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={() => void submitName()} disabled={saving}>
              {saving ? 'Saving…' : nameDialog?.mode === 'rename' ? 'Rename' : 'Create'}
            </button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submitName()
          }}
        >
          <Field label="Name" required error={nameError ?? undefined} full>
            <input
              className="input"
              value={name}
              maxLength={255}
              onChange={(e) => setName(e.target.value)}
              onFocus={(e) => e.target.select()}
              aria-invalid={!!nameError}
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete spreadsheet?"
        message={`"${deleteTarget?.name ?? ''}" will be removed for everyone it is shared with.`}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ImportSheetModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(s) => {
          setImportOpen(false)
          toast(`Imported "${s.name}"`)
          navigate(`/excel-sheets/${s.id}`)
        }}
      />
    </>
  )
}
