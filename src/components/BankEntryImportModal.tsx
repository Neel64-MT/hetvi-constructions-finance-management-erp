import { useRef, useState } from 'react'
import { AlertTriangle, Download, FileSpreadsheet, Upload } from 'lucide-react'
import Modal from './Modal'
import {
  BANK_ENTRY_IMPORT_HEADERS,
  downloadBankEntryImportTemplate,
} from '../lib/bankEntryImportTemplate'
import { PRESET_ACCEPT, validateUploadFile } from '../lib/fileValidation'
import { messageFromApi } from '../lib/apiErrors'
import { ApiError } from '../api/client'
import * as bankEntryImportApi from '../api/resources/bankEntryImport'
import { useBankEntryImport } from '../context/BankEntryImportContext'
import { useToast } from './Toast'

interface BankEntryImportModalProps {
  open: boolean
  onClose: () => void
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export default function BankEntryImportModal({ open, onClose }: BankEntryImportModalProps) {
  const { toast } = useToast()
  const { trackJob, canStartImport, hasActiveJob } = useBankEntryImport()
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

    setUploading(true)
    setProgress(0)
    setError(null)
    try {
      const job = await bankEntryImportApi.uploadBankEntryImport(file, {
        onProgress: setProgress,
      })
      trackJob(job)
      toast('Bank import queued', 'info')
      reset()
      onClose()
    } catch (e) {
      const msg = messageFromApi(e, 'Upload failed')
      setError(msg)
      if (e instanceof ApiError && e.status === 403) {
        toast('You do not have permission to import bank entries', 'error')
      } else if (e instanceof ApiError && e.status === 409) {
        toast(msg, 'warning')
      } else {
        toast(msg, 'error')
      }
    } finally {
      setUploading(false)
    }
  }

  const disabled = uploading || hasActiveJob || !canStartImport

  return (
    <Modal
      open={open}
      title="Import Bank Entries"
      subtitle="Upload Bank Payment Register — processing continues in the background"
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
          onClick={() => void downloadBankEntryImportTemplate()}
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
          Drag & drop a Bank Payment Register Excel file here, or browse.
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
        <div className="row" style={{ gap: 6, marginTop: 14, color: 'var(--red)', fontSize: 13 }}>
          <AlertTriangle size={15} /> {error}
        </div>
      )}

      <div className="summary-box" style={{ marginTop: 16, fontSize: 12.5 }}>
        <strong>Excel format (Sheet1)</strong>
        <ul className="muted" style={{ margin: '8px 0 0', paddingLeft: 18, lineHeight: 1.55 }}>
          <li>Headers on <strong>row 3</strong></li>
          <li>
            Required: <strong>Date</strong>, <strong>Party Name</strong>, <strong>Bank Type</strong>, and either{' '}
            <strong>Income</strong> or <strong>Expense</strong> (not both)
          </li>
          <li>
            Expense mapping: <strong>Particular</strong> → Category, <strong>Details-T</strong> → Sub Category
            (comma = multiple)
          </li>
          <li>
            Special <strong>Type</strong>: Site / Secondary → Bank Register · Investment / Upad → Investment + Cash ·
            Cash W/d skipped
          </li>
          <li>Not saved: Contractor, Paymentor, Ch No.</li>
        </ul>
        <div className="muted" style={{ marginTop: 8, fontSize: 11.5 }}>
          Columns: {BANK_ENTRY_IMPORT_HEADERS.join(', ')}
        </div>
      </div>
    </Modal>
  )
}
