import { useRef, useState } from 'react'
import { AlertTriangle, Download, FileSpreadsheet, Upload } from 'lucide-react'
import Modal from './Modal'
import {
  CASH_ENTRY_IMPORT_HEADERS,
  downloadCashEntryImportTemplate,
} from '../lib/cashEntryImportTemplate'
import { PRESET_ACCEPT, validateUploadFile } from '../lib/fileValidation'
import { importUploadErrorMessage } from '../lib/apiErrors'
import { validateCashEntryImportWorkbook } from '../lib/cashEntryImportValidate'
import { ApiError } from '../api/client'
import * as cashEntryImportApi from '../api/resources/cashEntryImport'
import { useCashEntryImport } from '../context/CashEntryImportContext'
import { useToast } from './Toast'

interface CashEntryImportModalProps {
  open: boolean
  onClose: () => void
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export default function CashEntryImportModal({ open, onClose }: CashEntryImportModalProps) {
  const { toast } = useToast()
  const { trackJob, canStartImport, hasActiveJob } = useCashEntryImport()
  const fileRef = useRef<HTMLInputElement>(null)

  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [dragOver, setDragOver] = useState(false)

  const reset = () => {
    setFile(null)
    setError(null)
    setUploading(false)
    setProgress(0)
    setDragOver(false)
  }

  const close = () => {
    if (uploading) return
    reset()
    onClose()
  }

  const pickFile = (next: File | undefined) => {
    if (!next) return
    const validationError = validateUploadFile(next, { preset: 'import' })
    if (validationError) {
      setFile(null)
      setError(validationError)
      toast(validationError, 'error')
      return
    }
    setFile(next)
    setError(null)
  }

  const upload = async () => {
    if (!canStartImport || uploading) return
    if (!file) {
      setError('Choose an Excel or CSV file')
      return
    }
    const validationError = validateUploadFile(file, { preset: 'import' })
    if (validationError) {
      setError(validationError)
      toast(validationError, 'error')
      return
    }

    setError(null)

    const formatError = await validateCashEntryImportWorkbook(file)
    if (formatError) {
      setError(formatError)
      toast(formatError, 'warning')
      return
    }

    setUploading(true)
    setProgress(0)
    try {
      const job = await cashEntryImportApi.uploadCashEntryImport(file, {
        onProgress: setProgress,
      })
      trackJob(job)
      toast('Cash import queued', 'info')
      reset()
      onClose()
    } catch (e) {
      const msg = importUploadErrorMessage(
        e,
        'Could not start the cash import. Please try again, or download the template and check the file format.',
      )
      setError(msg)
      if (e instanceof ApiError && e.status === 403) {
        toast('You do not have permission to import cash entries', 'error')
      } else if (e instanceof ApiError && e.status === 409) {
        toast(msg, 'warning')
      } else {
        toast(msg, 'warning')
      }
    } finally {
      setUploading(false)
    }
  }

  const disabled = uploading || hasActiveJob || !canStartImport

  return (
    <Modal
      open={open}
      title="Import Cash Entries"
      subtitle="Upload Cash Payment Register — processing continues in the background"
      size="lg"
      onClose={close}
      footer={
        <div className="row row--between" style={{ width: '100%' }}>
          <div className="muted" style={{ fontSize: 12.5 }}>
            {hasActiveJob
              ? 'An import is already running'
              : file
                ? file.name
                : 'No file selected'}
          </div>
          <div className="row" style={{ gap: 10 }}>
            <button type="button" className="btn" onClick={close} disabled={uploading}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={disabled || !file}
              onClick={() => void upload()}
            >
              {uploading ? `Uploading… ${progress}%` : 'Upload'}
            </button>
          </div>
        </div>
      }
    >
      <div className="row" style={{ gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn"
          disabled={uploading}
          onClick={() => void downloadCashEntryImportTemplate()}
        >
          <Download size={15} /> Download template
        </button>
      </div>

      {hasActiveJob && (
        <div className="row" style={{ gap: 6, marginBottom: 14, color: 'var(--orange)', fontSize: 13 }}>
          <AlertTriangle size={15} />
          Wait for the current import to finish before starting another.
        </div>
      )}

      <div
        className={`bank-import-dropzone${dragOver ? ' is-dragover' : ''}${disabled ? ' is-disabled' : ''}`}
        onDragEnter={(e) => {
          e.preventDefault()
          if (!disabled) setDragOver(true)
        }}
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setDragOver(true)
        }}
        onDragLeave={(e) => {
          e.preventDefault()
          setDragOver(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          if (disabled) return
          pickFile(e.dataTransfer.files?.[0])
        }}
      >
        <p style={{ margin: '0 0 10px', fontSize: 13.5 }}>
          Drag & drop a Cash Payment Register Excel file here, or browse.
        </p>
        <button
          type="button"
          className="btn btn--primary"
          disabled={disabled}
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={15} /> Browse file
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={PRESET_ACCEPT.import}
          style={{ display: 'none' }}
          disabled={disabled}
          onChange={(e) => {
            pickFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>

      {file && (
        <div className="row" style={{ gap: 8, marginTop: 14, fontSize: 13 }}>
          <span className="chip">
            <FileSpreadsheet size={14} /> {file.name}
          </span>
          <span className="muted">{formatBytes(file.size)}</span>
        </div>
      )}

      {uploading && (
        <div style={{ marginTop: 14 }}>
          <div className="muted" style={{ fontSize: 12.5, marginBottom: 4 }}>
            Uploading… {progress}%
          </div>
          <div style={{ height: 6, borderRadius: 4, background: 'var(--surface-3)', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${progress}%`,
                background: 'var(--blue)',
                transition: 'width 120ms linear',
              }}
            />
          </div>
        </div>
      )}

      {error && (
        <div
          className="summary-box"
          style={{
            marginTop: 14,
            fontSize: 13,
            borderColor: 'color-mix(in srgb, var(--red) 35%, var(--border))',
            background: 'color-mix(in srgb, var(--red) 6%, var(--surface))',
          }}
        >
          <div className="row" style={{ gap: 6, color: 'var(--red)', marginBottom: 6 }}>
            <AlertTriangle size={15} />
            <strong>Import could not be started</strong>
          </div>
          <div style={{ color: 'var(--text)', lineHeight: 1.45 }}>{error}</div>
          <button
            type="button"
            className="btn"
            style={{ marginTop: 10 }}
            disabled={uploading}
            onClick={() => void downloadCashEntryImportTemplate()}
          >
            <Download size={15} /> Download template
          </button>
        </div>
      )}

      <div className="summary-box" style={{ marginTop: 16, fontSize: 12.5 }}>
        <strong>Cash Payment Register (Sheet1):</strong>
        <div className="muted" style={{ marginTop: 6 }}>
          Title on row 1 · summary totals on row 2 (not imported) · headers on row 3 ·{' '}
          {CASH_ENTRY_IMPORT_HEADERS.join(' · ')}
        </div>
        <div className="muted" style={{ marginTop: 6 }}>
          Required: Date, Party Name, Income or Expense (not both). Site Name is matched as a whole
          value against Site and Reference Site masters (e.g. Amethi-2 stays Amethi-2).
          Ref → Employee. Contractor → Vendor. Paymentor → Employee.
          Cash W/d rows import as expense. Ch No. and Bank Type are not stored.
        </div>
      </div>
    </Modal>
  )
}
