import { describe, expect, it } from 'vitest'
import type { SheetDto } from '../../src/api/excelSheetTypes'
import { buildOffsets, clamp, indexAt, sizeOf } from '../../src/lib/spreadsheet/gridMetrics'
import { jumpTarget } from '../../src/lib/spreadsheet/navigation'
import { defaultDecimals, patchFormat, sameFormat, withBorders } from '../../src/lib/spreadsheet/formatOps'
import { backoffDelay } from '../../src/pages/excelSheets/hooks/useAutosave'
import { blockRowsFor } from '../../src/pages/excelSheets/hooks/useSheetData'
import { validateSpreadsheetFile } from '../../src/pages/excelSheets/components/ImportSheetModal'
import { sheetNameError } from '../../src/pages/excelSheets/components/SheetTabs'
import { relativeTime, validateSpreadsheetName } from '../../src/pages/excelSheets/ExcelSheetsPage'

describe('gridMetrics', () => {
  const offsets = buildOffsets(5, { '1': 50, '3': 10 }, 20)

  it('builds prefix sums with custom sizes', () => {
    expect(Array.from(offsets)).toEqual([0, 20, 70, 90, 100, 120])
    expect(sizeOf(offsets, 1)).toBe(50)
    expect(sizeOf(offsets, 4)).toBe(20)
  })

  it('finds the item at a position', () => {
    expect(indexAt(offsets, -5)).toBe(0)
    expect(indexAt(offsets, 0)).toBe(0)
    expect(indexAt(offsets, 19.9)).toBe(0)
    expect(indexAt(offsets, 20)).toBe(1)
    expect(indexAt(offsets, 69)).toBe(1)
    expect(indexAt(offsets, 95)).toBe(3)
    expect(indexAt(offsets, 500)).toBe(4)
  })

  it('clamps', () => {
    expect(clamp(5, 0, 3)).toBe(3)
    expect(clamp(-1, 0, 3)).toBe(0)
  })
})

describe('jumpTarget (Ctrl+Arrow)', () => {
  const filled = new Set(['0:2', '0:3', '0:4', '0:8'])
  const isFilled = (r: number, c: number) => filled.has(`${r}:${c}`)

  it('jumps to the next filled cell from blank space', () => {
    expect(jumpTarget(isFilled, 0, 0, 0, 1, 99, 25)).toEqual({ row: 0, col: 2 })
  })

  it('jumps to the end of a filled block', () => {
    expect(jumpTarget(isFilled, 0, 2, 0, 1, 99, 25)).toEqual({ row: 0, col: 4 })
  })

  it('jumps from the end of a block to the next filled cell', () => {
    expect(jumpTarget(isFilled, 0, 4, 0, 1, 99, 25)).toEqual({ row: 0, col: 8 })
  })

  it('jumps to the sheet edge when nothing is filled', () => {
    expect(jumpTarget(isFilled, 0, 8, 0, 1, 99, 25)).toEqual({ row: 0, col: 25 })
    expect(jumpTarget(isFilled, 5, 0, 1, 0, 99, 25)).toEqual({ row: 99, col: 0 })
  })

  it('stays put at the edge', () => {
    expect(jumpTarget(isFilled, 0, 0, -1, 0, 99, 25)).toEqual({ row: 0, col: 0 })
  })
})

describe('formatOps', () => {
  const range = { r1: 0, c1: 0, r2: 1, c2: 1 }

  it('applies outer borders only on the range edges', () => {
    expect(withBorders(null, 'outer', range, 0, 0)?.bd).toEqual({ t: { s: 'thin' }, l: { s: 'thin' } })
    expect(withBorders(null, 'outer', range, 1, 1)?.bd).toEqual({ b: { s: 'thin' }, r: { s: 'thin' } })
  })

  it('applies inner borders between cells', () => {
    expect(withBorders(null, 'inner', range, 0, 0)?.bd).toEqual({ b: { s: 'thin' }, r: { s: 'thin' } })
    expect(withBorders(null, 'inner', range, 1, 1)).toBeNull()
  })

  it('removes borders but keeps other formatting', () => {
    const current = { b: true, bd: { t: { s: 'thin' as const } } }
    expect(withBorders(current, 'none', range, 0, 0)).toEqual({ b: true })
  })

  it('patches formats and removes cleared keys', () => {
    expect(patchFormat({ b: true, i: true }, { b: false, ha: 'center' })).toEqual({ i: true, ha: 'center' })
    expect(patchFormat({ b: true }, { b: undefined })).toBeNull()
  })

  it('knows default decimals and compares formats', () => {
    expect(defaultDecimals({ nf: 'currency' })).toBe(2)
    expect(defaultDecimals({ nf: 'number' })).toBe(0)
    expect(defaultDecimals({ nf: 'decimal', dp: 4 })).toBe(4)
    expect(sameFormat({ b: true }, { b: true })).toBe(true)
    expect(sameFormat(null, {})).toBe(true)
    expect(sameFormat({ b: true }, { i: true })).toBe(false)
  })
})

describe('autosave and loading helpers', () => {
  it('backs off exponentially with a cap', () => {
    expect(backoffDelay(1)).toBe(1000)
    expect(backoffDelay(2)).toBe(2000)
    expect(backoffDelay(4)).toBe(8000)
    expect(backoffDelay(20)).toBe(30000)
  })

  it('sizes row blocks from the column count', () => {
    expect(blockRowsFor(26)).toBe(1000)
    expect(blockRowsFor(500)).toBe(200)
    expect(blockRowsFor(16384)).toBe(50)
  })
})

describe('landing and tab validation', () => {
  const file = (name: string, size = 100) => new File([new Uint8Array(size)], name)

  it('accepts only .xlsx workbooks', () => {
    expect(validateSpreadsheetFile(file('book.xlsx'))).toBeNull()
    expect(validateSpreadsheetFile(file('old.xls'))).toMatch(/not supported/)
    expect(validateSpreadsheetFile(file('data.csv'))).toMatch(/\.xlsx/)
  })

  it('rejects oversized workbooks', () => {
    expect(validateSpreadsheetFile(file('big.xlsx', 11 * 1024 * 1024))).not.toBeNull()
  })

  it('validates spreadsheet names', () => {
    expect(validateSpreadsheetName('  ')).toBe('Name is required')
    expect(validateSpreadsheetName('x'.repeat(256))).toMatch(/255/)
    expect(validateSpreadsheetName('Budget')).toBeNull()
  })

  it('formats relative times', () => {
    const now = Date.parse('2026-09-29T12:00:00Z')
    expect(relativeTime(null, now)).toBe('—')
    expect(relativeTime('2026-09-29T11:59:30Z', now)).toBe('Just now')
    expect(relativeTime('2026-09-29T11:45:00Z', now)).toBe('15 min ago')
    expect(relativeTime('2026-09-29T09:00:00Z', now)).toBe('3 hr ago')
    expect(relativeTime('2026-09-28T12:00:00Z', now)).toBe('1 day ago')
  })

  it('validates sheet names like Excel', () => {
    const sheets = [{ id: 'a', name: 'Sheet1' }, { id: 'b', name: 'Data' }] as SheetDto[]
    expect(sheetNameError('', sheets)).toMatch(/required/)
    expect(sheetNameError('a/b', sheets)).toMatch(/cannot contain/)
    expect(sheetNameError("'x", sheets)).toMatch(/apostrophe/)
    expect(sheetNameError('x'.repeat(32), sheets)).toMatch(/31/)
    expect(sheetNameError('data', sheets)).toMatch(/already exists/)
    expect(sheetNameError('data', sheets, 'b')).toBeNull()
    expect(sheetNameError('Summary', sheets)).toBeNull()
  })
})
