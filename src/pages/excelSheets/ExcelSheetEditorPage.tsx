import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Cloud, CloudOff, Download, FileSpreadsheet, Share2 } from 'lucide-react'
import { Badge, EmptyState } from '../../components/ui'
import ConfirmDialog from '../../components/ConfirmDialog'
import PageLoadingInset from '../../components/PageLoadingInset'
import { useToast } from '../../components/Toast'
import { useAuth } from '../../context/AuthContext'
import { isApiEnabled } from '../../config/env'
import { ApiError } from '../../api/client'
import type { SheetDto, SpreadsheetDetail } from '../../api/excelSheetTypes'
import {
  createSheet,
  deleteSheet,
  duplicateSheet,
  exportSpreadsheet,
  getSpreadsheet,
  renameSpreadsheet,
  spreadsheetConflictOf,
  updateSheet,
} from '../../api/resources/excelSheets'
import { messageFromApi } from '../../lib/apiErrors'
import { downloadBlob } from '../../lib/downloadBlob'
import { canWriteSpreadsheets } from '../../lib/permissions'
import SheetTabs from './components/SheetTabs'
import SheetWorkspace, { type WorkspaceHandle } from './components/SheetWorkspace'
import ShareDialog from './components/ShareDialog'
import type { SaveStatus } from './hooks/useAutosave'
import { validateSpreadsheetName } from './ExcelSheetsPage'
import './excelSheets.css'

const ROLE_LABEL = { owner: 'Owner', editor: 'Editor', viewer: 'View only' } as const

function SaveIndicator({ status, retryAt, onRetry }: { status: SaveStatus; retryAt: number | null; onRetry: () => void }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!retryAt) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [retryAt])
  const secs = retryAt ? Math.max(0, Math.ceil((retryAt - now) / 1000)) : 0
  const content = {
    saved: <><Check size={14} /> All changes saved</>,
    pending: <><Cloud size={14} /> Unsaved changes</>,
    saving: <><Cloud size={14} className="xs-pulse" /> Saving…</>,
    error: <><CloudOff size={14} /> Save failed{secs ? ` — retrying in ${secs}s` : ''}</>,
    offline: <><CloudOff size={14} /> Offline{secs ? ` — retrying in ${secs}s` : ''}</>,
  }[status]
  return (
    <span className={`xs-save xs-save--${status}`} role="status" aria-live="polite">
      {content}
      {(status === 'error' || status === 'offline') && (
        <button type="button" className="linkish xs-save__retry" onClick={onRetry}>Retry now</button>
      )}
    </span>
  )
}

export default function ExcelSheetEditorPage() {
  const { id = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user } = useAuth()
  const workspaceRef = useRef<WorkspaceHandle>(null)

  const [doc, setDoc] = useState<SpreadsheetDetail | null>(null)
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [retryAt, setRetryAt] = useState<number | null>(null)
  const [lostAccess, setLostAccess] = useState<string | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [titleEdit, setTitleEdit] = useState<string | null>(null)
  const [deleteSheetTarget, setDeleteSheetTarget] = useState<SheetDto | null>(null)
  const docRef = useRef(doc)
  docRef.current = doc

  const load = useCallback(async (): Promise<SpreadsheetDetail | null> => {
    try {
      const d = await getSpreadsheet(id)
      setDoc(d)
      setLoadError(null)
      setActiveId((cur) => (cur && d.sheets.some((s) => s.id === cur) ? cur : [...d.sheets].sort((a, b) => a.position - b.position)[0]?.id ?? null))
      return d
    } catch (e) {
      setLoadError({ status: e instanceof ApiError ? e.status : 0, message: messageFromApi(e, 'Could not open the spreadsheet') })
      return null
    }
  }, [id])

  useEffect(() => {
    if (isApiEnabled()) void load()
  }, [load])

  const canEdit = !!doc && canWriteSpreadsheets(user) && doc.role !== 'viewer' && !lostAccess
  const isOwner = !!doc && doc.role === 'owner' && canWriteSpreadsheets(user)
  const activeSheet = doc?.sheets.find((s) => s.id === activeId) ?? null

  const replaceSheet = useCallback((sheet: SheetDto) => {
    setDoc((d) => (d ? { ...d, sheets: d.sheets.map((s) => (s.id === sheet.id ? sheet : s)) } : d))
  }, [])

  const reloadForSheet = useCallback(async (): Promise<SheetDto | null> => {
    const d = await load()
    return d?.sheets.find((s) => s.id === activeId) ?? null
  }, [activeId, load])

  const onStatus = useCallback((s: SaveStatus, at: number | null) => {
    setStatus(s)
    setRetryAt(at)
  }, [])

  const flush = useCallback(async () => (workspaceRef.current ? workspaceRef.current.flush() : true), [])

  const switchSheet = async (sheetId: string) => {
    if (sheetId === activeId) return
    if (!(await flush())) toast('Some changes are not saved yet. They will keep retrying in the background.', 'warning')
    setActiveId(sheetId)
  }

  const handleSheetError = async (e: unknown, fallback: string) => {
    const c = spreadsheetConflictOf(e)
    if (c?.reason === 'VERSION_CONFLICT') {
      toast('This sheet was changed by someone else. Reloaded the latest version.', 'warning')
      await load()
    } else {
      toast(messageFromApi(e, fallback), 'error')
    }
  }

  const addSheet = async () => {
    try {
      await flush()
      const sheet = await createSheet(id)
      setDoc((d) => (d ? { ...d, sheets: [...d.sheets, sheet], sheetCount: d.sheetCount + 1 } : d))
      setActiveId(sheet.id)
    } catch (e) {
      await handleSheetError(e, 'Could not add a sheet')
    }
  }

  const renameSheetTo = async (sheet: SheetDto, name: string) => {
    try {
      replaceSheet(await updateSheet(id, sheet.id, { version: sheet.version, name }))
    } catch (e) {
      await handleSheetError(e, 'Could not rename the sheet')
    }
  }

  const duplicate = async (sheet: SheetDto) => {
    try {
      await flush()
      const copy = await duplicateSheet(id, sheet.id)
      await load()
      setActiveId(copy.id)
      toast(`Created "${copy.name}"`)
    } catch (e) {
      await handleSheetError(e, 'Could not duplicate the sheet')
    }
  }

  const moveSheet = async (sheet: SheetDto, position: number) => {
    try {
      await updateSheet(id, sheet.id, { version: sheet.version, position })
      await load()
    } catch (e) {
      await handleSheetError(e, 'Could not move the sheet')
    }
  }

  const confirmDeleteSheet = async () => {
    const target = deleteSheetTarget
    if (!target) return
    setDeleteSheetTarget(null)
    try {
      if (target.id === activeId) {
        const other = doc?.sheets.filter((s) => s.id !== target.id).sort((a, b) => a.position - b.position)[0]
        if (other) setActiveId(other.id)
      }
      await deleteSheet(id, target.id)
      await load()
      toast(`Deleted "${target.name}"`, 'info')
    } catch (e) {
      await handleSheetError(e, 'Could not delete the sheet')
    }
  }

  const saveTitle = async () => {
    if (titleEdit === null || !doc) return
    const name = titleEdit.trim()
    setTitleEdit(null)
    if (name === doc.name) return
    const err = validateSpreadsheetName(name)
    if (err) return toast(err, 'error')
    try {
      const updated = await renameSpreadsheet(doc.id, name, doc.version)
      setDoc((d) => (d ? { ...d, ...updated } : d))
    } catch (e) {
      if (spreadsheetConflictOf(e)?.reason === 'VERSION_CONFLICT') {
        toast('Someone else renamed this spreadsheet. Showing the latest name.', 'warning')
        await load()
      } else {
        toast(messageFromApi(e, 'Could not rename the spreadsheet'), 'error')
      }
    }
  }

  const doExport = async () => {
    if (!doc) return
    setExporting(true)
    try {
      if (!(await flush())) toast('Exporting the last saved version; some recent edits are not saved yet.', 'warning')
      const file = await exportSpreadsheet(doc.id)
      downloadBlob(file.blob, file.filename ?? `${doc.name}.xlsx`)
    } catch (e) {
      toast(messageFromApi(e, 'Export failed'), 'error')
    } finally {
      setExporting(false)
    }
  }

  if (!isApiEnabled()) {
    return <EmptyState icon={<FileSpreadsheet size={26} />} title="Excel Sheet needs the backend" desc="Configure the API to open spreadsheets." />
  }
  if (loadError && !doc) {
    return (
      <div className="xs-editor xs-editor--message">
        <EmptyState
          icon={<FileSpreadsheet size={26} />}
          title={loadError.status === 404 ? 'Spreadsheet not found' : 'Could not open the spreadsheet'}
          desc={loadError.status === 404 ? 'It may have been deleted, or it has not been shared with you.' : loadError.message}
          action={
            <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
              <Link to="/excel-sheets" className="btn">Back to spreadsheets</Link>
              {loadError.status !== 404 && <button type="button" className="btn btn--primary" onClick={() => void load()}>Retry</button>}
            </div>
          }
        />
      </div>
    )
  }
  if (!doc || !activeSheet) return <PageLoadingInset />

  return (
    <div className="xs-editor">
      <header className="xs-editor__head">
        <button type="button" className="icon-btn" title="Back to spreadsheets" aria-label="Back to spreadsheets" onClick={() => navigate('/excel-sheets')}>
          <ArrowLeft size={18} />
        </button>
        <FileSpreadsheet size={22} className="xs-editor__icon" aria-hidden />
        <div className="xs-editor__title">
          {titleEdit !== null ? (
            <input
              className="input xs-title-input"
              value={titleEdit}
              maxLength={255}
              autoFocus
              aria-label="Spreadsheet name"
              onChange={(e) => setTitleEdit(e.target.value)}
              onBlur={() => void saveTitle()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void saveTitle()
                if (e.key === 'Escape') setTitleEdit(null)
              }}
            />
          ) : (
            <button
              type="button"
              className="xs-title"
              title={isOwner ? 'Rename' : doc.name}
              disabled={!isOwner}
              onClick={() => setTitleEdit(doc.name)}
            >
              {doc.name}
            </button>
          )}
          <div className="xs-editor__meta">
            <Badge kind={doc.role === 'viewer' ? 'inactive' : 'active'}>{ROLE_LABEL[doc.role]}</Badge>
            {canEdit && <SaveIndicator status={status} retryAt={retryAt} onRetry={() => void flush()} />}
          </div>
        </div>
        <div className="xs-editor__actions">
          <button type="button" className="btn" onClick={() => void doExport()} disabled={exporting}>
            <Download size={16} /> {exporting ? 'Exporting…' : 'Export .xlsx'}
          </button>
          {isOwner && (
            <button type="button" className="btn btn--primary" onClick={() => setShareOpen(true)}>
              <Share2 size={16} /> Share
            </button>
          )}
        </div>
      </header>

      {(lostAccess || doc.role === 'viewer' || !canWriteSpreadsheets(user)) && (
        <div className="xs-banner xs-banner--info" role="status">
          {lostAccess ?? 'You have view-only access to this spreadsheet. You can browse, copy and export.'}
        </div>
      )}

      <SheetWorkspace
        key={activeSheet.id}
        ref={workspaceRef}
        spreadsheetId={doc.id}
        sheet={activeSheet}
        canEdit={canEdit}
        onSheetChange={replaceSheet}
        onStatus={onStatus}
        onReloadSpreadsheet={reloadForSheet}
        onLostAccess={setLostAccess}
      />

      <SheetTabs
        sheets={doc.sheets}
        activeId={activeSheet.id}
        canEdit={canEdit}
        onSelect={(sid) => void switchSheet(sid)}
        onAdd={() => void addSheet()}
        onRename={(s, name) => void renameSheetTo(s, name)}
        onDuplicate={(s) => void duplicate(s)}
        onDelete={setDeleteSheetTarget}
        onMove={(s, pos) => void moveSheet(s, pos)}
      />

      <ConfirmDialog
        open={deleteSheetTarget !== null}
        title="Delete sheet?"
        message={`"${deleteSheetTarget?.name ?? ''}" and all of its cells will be deleted for everyone.`}
        confirmLabel="Delete"
        danger
        onConfirm={() => void confirmDeleteSheet()}
        onCancel={() => setDeleteSheetTarget(null)}
      />
      {isOwner && <ShareDialog open={shareOpen} spreadsheetId={doc.id} spreadsheetName={doc.name} onClose={() => setShareOpen(false)} />}
    </div>
  )
}
