export type FileUploadPreset = 'image' | 'pdf' | 'excel' | 'csv' | 'import' | 'all'

export const UPLOAD_MAX_BYTES = 10_485_760

export const PRESET_ACCEPT: Record<FileUploadPreset, string> = {
  image: 'image/jpeg,image/png,image/gif,image/webp,.jpg,.jpeg,.png,.gif,.webp',
  pdf: 'application/pdf,.pdf',
  excel: 'application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xls,.xlsx',
  csv: 'text/csv,application/csv,.csv',
  import: '.xlsx,.xls,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv',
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
  import: [
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'application/csv',
  ],
  all: [],
}

export function extOk(name: string, preset: FileUploadPreset): boolean {
  const lower = name.toLowerCase()
  if (preset === 'image') return /\.(jpe?g|png|gif|webp)$/.test(lower)
  if (preset === 'pdf') return lower.endsWith('.pdf')
  if (preset === 'excel') return /\.(xlsx?|xls)$/.test(lower)
  if (preset === 'csv') return lower.endsWith('.csv')
  if (preset === 'import') return /\.(xlsx?|xls|csv)$/.test(lower)
  return /\.(jpe?g|png|gif|webp|pdf|xlsx?|xls|csv)$/.test(lower)
}

/** Client-side file validation (size + type). Server still enforces. */
export function validateUploadFile(
  file: File,
  options: { preset?: FileUploadPreset; maxBytes?: number } = {},
): string | null {
  const preset = options.preset ?? 'all'
  const maxBytes = options.maxBytes ?? UPLOAD_MAX_BYTES

  if (file.size <= 0) {
    return 'File is empty'
  }

  if (file.size > maxBytes) {
    return `File exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)} MB limit`
  }

  const allowed = PRESET_MIME[preset]
  if (allowed.length && file.type && !allowed.includes(file.type) && !extOk(file.name, preset)) {
    return 'Unsupported file type'
  }
  if (!extOk(file.name, preset) && (!file.type || (allowed.length > 0 && !allowed.includes(file.type)))) {
    return 'Unsupported file type'
  }
  return null
}
