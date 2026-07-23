import { useRef, useState } from 'react'
import { Upload, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react'
import * as filesApi from '../api/resources/files'
import type { StoredFileDto } from '../api/commonTypes'
import { ApiError } from '../api/client'
import { messageFromApi } from '../lib/apiErrors'
import {
  PRESET_ACCEPT,
  UPLOAD_MAX_BYTES,
  validateUploadFile,
  type FileUploadPreset,
} from '../lib/fileValidation'
import { useToast } from './Toast'

export type { FileUploadPreset }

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
  maxBytes = UPLOAD_MAX_BYTES,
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

  const upload = async (file: File) => {
    const validationError = validateUploadFile(file, { preset, maxBytes })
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
