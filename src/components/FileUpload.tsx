import { useRef, useState } from 'react'
import { Upload, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react'
import * as filesApi from '../api/resources/files'
import type { StoredFileDto } from '../api/commonTypes'
import { ApiError } from '../api/client'
import { messageFromApi } from '../lib/apiErrors'
import { useToast } from './Toast'

export type FileUploadPreset = 'image' | 'pdf' | 'excel' | 'csv' | 'all'

const PRESET_ACCEPT: Record<FileUploadPreset, string> = {
  image: 'image/jpeg,image/png,image/gif,image/webp,.jpg,.jpeg,.png,.gif,.webp',
  pdf: 'application/pdf,.pdf',
  excel: 'application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xls,.xlsx',
  csv: 'text/csv,application/csv,.csv',
  all: 'image/jpeg,image/png,image/gif,image/webp,application/pdf,.pdf,.xls,.xlsx,.csv,text/csv',
}

const PRESET_MIME: Record<FileUploadPreset, string[]> = {
  image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  pdf: ['application/pdf'],
  excel: [
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
  csv: ['text/csv', 'application/csv', 'application/vnd.ms-excel'],
  all: [],
}

const DEFAULT_MAX = 10_485_760

function extOk(name: string, preset: FileUploadPreset): boolean {
  const lower = name.toLowerCase()
  if (preset === 'image') return /\.(jpe?g|png|gif|webp)$/.test(lower)
  if (preset === 'pdf') return lower.endsWith('.pdf')
  if (preset === 'excel') return /\.(xlsx?|xls)$/.test(lower)
  if (preset === 'csv') return lower.endsWith('.csv')
  return /\.(jpe?g|png|gif|webp|pdf|xlsx?|xls|csv)$/.test(lower)
}

export interface FileUploadProps {
  module?: string
  preset?: FileUploadPreset
  accept?: string
  maxBytes?: number
  disabled?: boolean
  label?: string
  onUploaded?: (file: StoredFileDto) => void
}

export default function FileUpload({
  module,
  preset = 'all',
  accept,
  maxBytes = DEFAULT_MAX,
  disabled,
  label = 'Upload file',
  onUploaded,
}: FileUploadProps) {
  const { toast } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<StoredFileDto | null>(null)
  const [lastFile, setLastFile] = useState<File | null>(null)

  const validate = (file: File): string | null => {
    if (file.size > maxBytes) {
      return `File exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)} MB limit`
    }
    const allowed = PRESET_MIME[preset]
    if (allowed.length && file.type && !allowed.includes(file.type) && !extOk(file.name, preset)) {
      return 'Unsupported file type'
    }
    if (!allowed.length && !extOk(file.name, preset) && file.type) {
      // soft check for "all"
    }
    if (!extOk(file.name, preset) && (!file.type || (allowed.length > 0 && !allowed.includes(file.type)))) {
      return 'Unsupported file type'
    }
    return null
  }

  const upload = async (file: File) => {
    const validationError = validate(file)
    if (validationError) {
      setError(validationError)
      toast(validationError, 'error')
      return
    }
    setLastFile(file)
    setError(null)
    setDone(null)
    setUploading(true)
    setProgress(0)
    try {
      const meta = await filesApi.uploadFile(file, {
        module,
        onProgress: setProgress,
      })
      setDone(meta)
      toast('Upload successful')
      onUploaded?.(meta)
    } catch (e) {
      const msg = messageFromApi(e, 'Upload failed')
      setError(msg)
      if (e instanceof ApiError && e.status === 403) {
        toast('You do not have permission to upload files', 'error')
      } else {
        toast(msg, 'error')
      }
    } finally {
      setUploading(false)
    }
  }

  const onPick = (file: File | undefined) => {
    if (!file) return
    void upload(file)
  }

  return (
    <div className="file-upload">
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={16} /> {label}
        </button>
        {error && lastFile && (
          <button
            type="button"
            className="btn"
            disabled={disabled || uploading}
            onClick={() => void upload(lastFile)}
          >
            <RefreshCw size={16} /> Retry
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={accept ?? PRESET_ACCEPT[preset]}
          style={{ display: 'none' }}
          disabled={disabled || uploading}
          onChange={(e) => {
            onPick(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>

      {uploading && (
        <div style={{ marginTop: 10, maxWidth: 320 }}>
          <div className="muted" style={{ fontSize: 12.5, marginBottom: 4 }}>Uploading… {progress}%</div>
          <div
            style={{
              height: 6,
              borderRadius: 4,
              background: 'var(--surface-3)',
              overflow: 'hidden',
            }}
          >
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

      {done && !uploading && (
        <div className="row" style={{ gap: 6, marginTop: 10, fontSize: 13, color: 'var(--green)' }}>
          <CheckCircle2 size={15} />
          <span>{done.originalName} ({Math.round(done.sizeBytes / 1024)} KB)</span>
        </div>
      )}

      {error && !uploading && (
        <div className="row" style={{ gap: 6, marginTop: 10, fontSize: 13, color: 'var(--red)' }}>
          <AlertTriangle size={15} />
          <span>{error}</span>
        </div>
      )}
    </div>
  )
}
