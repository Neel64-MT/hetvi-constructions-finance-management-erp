import { describe, expect, it } from 'vitest'
import { UPLOAD_MAX_BYTES, validateUploadFile } from '../../src/lib/fileValidation'

function fakeFile(name: string, size: number, type = ''): File {
  const blob = new Blob([new Uint8Array(Math.min(size, 64))], { type })
  const file = new File([blob], name, { type })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

describe('validateUploadFile', () => {
  it('rejects empty files', () => {
    const file = fakeFile('empty.xlsx', 0, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    expect(validateUploadFile(file, { preset: 'import' })).toBe('File is empty')
  })

  it('rejects oversized files', () => {
    const file = fakeFile('data.xlsx', UPLOAD_MAX_BYTES + 1, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    expect(validateUploadFile(file, { preset: 'import' })).toMatch(/MB limit/)
  })

  it('rejects unsupported extensions for import preset', () => {
    const file = fakeFile('notes.exe', 100, 'application/octet-stream')
    expect(validateUploadFile(file, { preset: 'import' })).toBe('Unsupported file type')
  })

  it('accepts spreadsheet and csv imports within size limit', () => {
    expect(validateUploadFile(fakeFile('a.xlsx', 1024), { preset: 'import' })).toBeNull()
    expect(validateUploadFile(fakeFile('a.xls', 1024), { preset: 'import' })).toBeNull()
    expect(validateUploadFile(fakeFile('a.csv', 1024, 'text/csv'), { preset: 'import' })).toBeNull()
  })
})
