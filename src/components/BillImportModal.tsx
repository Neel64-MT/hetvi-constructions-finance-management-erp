import { useRef, useState } from 'react'
import { AlertTriangle, FileSpreadsheet, Upload } from 'lucide-react'
import Modal from './Modal'
import { PRESET_ACCEPT, validateUploadFile } from '../lib/fileValidation'
import { importUploadErrorMessage } from '../lib/apiErrors'
import { ApiError } from '../api/client'
import * as billImportApi from '../api/resources/billImport'
import { useBillImport } from '../context/BillImportContext'
import { useToast } from './Toast'

interface BillImportModalProps {
  open: boolean
  onClose: () => void
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export default function BillImportModal({ open, onClose }: BillImportModalProps) {
  const { toast } = useToast()
  const { trackJob, canStartImport, hasActiveJob } = useBillImport()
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
      setError('Choose an Excel file')
      return
    }
    const validationError = validateUploadFile(file, { preset: 'import' })
    if (validationError) {
      setError(validationError)
      toast(validationError, 'error')
      return
    }

    setError(null)
    setUploading(true)
    setProgress(0)
    try {
      const job = await billImportApi.uploadBillImport(file, {
        onProgress: setProgress,
      })
      trackJob(job)
      toast('Bill import queued', 'info')
      reset()
      onClose()
    } catch (e) {
      const msg = importUploadErrorMessage(
        e,
        'Could not start the bill import. Please check the file format.',
      )
      setError(msg)
      if (e instanceof ApiError && e.status === 403) {
        toast('You do not have permission to import bills', 'error')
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
      title="Import Bill Register"
      subtitle="Upload Bill Register Excel — processing continues in the background"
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
          Drag & drop a Bill Register Excel file here, or browse.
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
        </div>
      )}

      <div className="summary-box" style={{ marginTop: 16, fontSize: 12.5 }}>
        <strong>Bill Register (Sheet1):</strong>
        <div className="muted" style={{ marginTop: 6 }}>
          Title row · Total summary row (skipped) · headers · data rows.
          Columns: Date, Party, Ref, Site, Bill No, Item, Purchase, GST, Total, %, Commission,
          Receivable, Payment Date, Paid, Received, Re Date, Pending.
        </div>
        <div className="muted" style={{ marginTop: 6 }}>
          Party names carry forward when blank. Bill No is used only to catch duplicate rows in
          the file and is not saved. Total is used as the Net Amount (no GST) and commission is
          calculated on it. Paid and Received create settlement records only — no cash/bank ledger posts.
        </div>
      </div>
    </Modal>
  )
}
