import { useRef, useState } from 'react'
import { Download, Upload, FileSpreadsheet, CheckCircle2, AlertTriangle } from 'lucide-react'
import Modal from './Modal'
import { parseSpreadsheet, downloadSheet } from '../lib/excel'
import { PRESET_ACCEPT, validateUploadFile } from '../lib/fileValidation'
import { useToast } from './Toast'

export interface MappedResult<T> {
  data?: T
  errors: string[]
}

interface ImportModalProps<T> {
  open: boolean
  onClose: () => void
  title: string
  templateName: string
  headers: string[]
  sampleRow: Record<string, string>
  mapRow: (raw: Record<string, string>, index: number) => MappedResult<T>
  onCommit: (rows: T[]) => void
}

interface PreviewRow<T> {
  raw: Record<string, string>
  result: MappedResult<T>
}

export default function ImportModal<T>({
  open, onClose, title, templateName, headers, sampleRow, mapRow, onCommit,
}: ImportModalProps<T>) {
  const [preview, setPreview] = useState<PreviewRow<T>[] | null>(null)
  const [fileName, setFileName] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()

  const reset = () => { setPreview(null); setFileName('') }

  const handleFile = async (file: File) => {
    const validationError = validateUploadFile(file, { preset: 'import' })
    if (validationError) {
      toast(validationError, 'error')
      return
    }
    try {
      const raw = await parseSpreadsheet(file)
      if (raw.length === 0) { toast('No rows found in file', 'error'); return }
      setFileName(file.name)
      setPreview(raw.map((r, i) => ({ raw: r, result: mapRow(r, i) })))
    } catch {
      toast('Could not read file. Use the template format.', 'error')
    }
  }

  const validRows = (preview ?? []).filter((p) => p.result.errors.length === 0 && p.result.data)
  const errorCount = (preview ?? []).length - validRows.length

  const commit = () => {
    onCommit(validRows.map((p) => p.result.data as T))
    toast(`Imported ${validRows.length} row${validRows.length === 1 ? '' : 's'}`)
    reset()
    onClose()
  }

  const close = () => { reset(); onClose() }

  return (
    <Modal
      open={open}
      title={title}
      subtitle="Download the template, fill it in Excel, then upload. Unknown master names are flagged."
      size="lg"
      onClose={close}
      footer={
        <div className="row row--between" style={{ width: '100%' }}>
          <div className="muted" style={{ fontSize: 12.5 }}>
            {preview ? `${validRows.length} valid · ${errorCount} with errors` : 'No file loaded'}
          </div>
          <div className="row" style={{ gap: 10 }}>
            <button className="btn" onClick={close}>Cancel</button>
            <button className="btn btn--primary" disabled={validRows.length === 0} onClick={commit}>
              Import {validRows.length > 0 ? validRows.length : ''} rows
            </button>
          </div>
        </div>
      }
    >
      <div className="row" style={{ gap: 10, marginBottom: 18 }}>
        <button className="btn" onClick={() => void downloadSheet(templateName, [sampleRow], headers)}>
          <Download size={15} /> Download template
        </button>
        <button className="btn btn--primary" onClick={() => fileRef.current?.click()}>
          <Upload size={15} /> Upload file
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={PRESET_ACCEPT.import}
          style={{ display: 'none' }}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); e.target.value = '' }}
        />
        {fileName && <span className="chip"><FileSpreadsheet size={14} /> {fileName}</span>}
      </div>

      {!preview && (
        <div className="summary-box" style={{ fontSize: 13 }}>
          <strong>Expected columns:</strong>
          <div className="muted" style={{ marginTop: 6 }}>{headers.join(' · ')}</div>
        </div>
      )}

      {preview && (
        <div style={{ overflowX: 'auto', maxHeight: 360 }}>
          <table className="import-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Status</th>
                {headers.map((h) => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {preview.map((p, i) => {
                const ok = p.result.errors.length === 0
                return (
                  <tr key={i} className={ok ? '' : 'import-row-error'}>
                    <td>{i + 1}</td>
                    <td>
                      {ok ? (
                        <span style={{ color: 'var(--green)', display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                          <CheckCircle2 size={14} /> OK
                        </span>
                      ) : (
                        <span className="import-cell-error" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                          <AlertTriangle size={14} /> {p.result.errors.join('; ')}
                        </span>
                      )}
                    </td>
                    {headers.map((h) => <td key={h}>{p.raw[h] ?? ''}</td>)}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  )
}
