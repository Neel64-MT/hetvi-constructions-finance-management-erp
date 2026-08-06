import { describe, expect, it } from 'vitest'
import { ApiError } from '../../src/api/client'
import {
  importUploadErrorMessage,
  sanitizeImportErrorMessage,
} from '../../src/lib/apiErrors'
import {
  cashImportSummaryMessage,
  cashImportStatusLabel,
} from '../../src/lib/cashEntryImportPoll'
import {
  CASH_ENTRY_IMPORT_HEADERS,
  CASH_ENTRY_IMPORT_HEADER_ROW,
  CASH_ENTRY_IMPORT_SAMPLE_ROWS,
  buildCashRegisterSummaryRow,
} from '../../src/lib/cashEntryImportTemplate'
import { validateCashEntryImportWorkbook } from '../../src/lib/cashEntryImportValidate'

describe('importUploadErrorMessage', () => {
  it('hides database and server infrastructure errors', () => {
    const err = new ApiError('Database operation failed', 503, { code: 'DATABASE_ERROR' })
    expect(importUploadErrorMessage(err, 'Could not start import')).toBe('Could not start import')
  })

  it('surfaces field validation details from upload errors', () => {
    const err = new ApiError('Validation failed', 422, [
      { field: 'file', message: 'Missing columns: Date, Party Name' },
    ])
    expect(importUploadErrorMessage(err, 'Upload failed')).toBe('Missing columns: Date, Party Name')
  })

  it('keeps actionable business messages', () => {
    const err = new ApiError('An import is already running', 409)
    expect(importUploadErrorMessage(err, 'Upload failed')).toBe('An import is already running')
  })
})

describe('sanitizeImportErrorMessage', () => {
  it('replaces internal errors with fallback', () => {
    expect(
      sanitizeImportErrorMessage('Database operation failed', 'Import failed'),
    ).toBe('Import failed')
    expect(sanitizeImportErrorMessage('Missing mandatory headers', 'Import failed')).toBe(
      'Missing mandatory headers',
    )
  })
})

describe('cash import summary messages', () => {
  it('sanitizes failed job technical errors', () => {
    expect(
      cashImportSummaryMessage({
        status: 'failed',
        successCount: 0,
        skippedCount: 0,
        failedCount: 0,
        errorSummary: 'Database operation failed',
      }),
    ).toMatch(/Cash import failed/)
    expect(
      cashImportSummaryMessage({
        status: 'failed',
        successCount: 0,
        skippedCount: 0,
        failedCount: 0,
        errorSummary: 'Database operation failed',
      }),
    ).not.toMatch(/Database operation failed/)
  })

  it('labels statuses', () => {
    expect(cashImportStatusLabel('processing')).toBe('Processing')
    expect(cashImportStatusLabel('needs_master_mapping')).toBe('Needs master mapping')
    expect(cashImportStatusLabel('partial')).toBe('Completed with errors')
  })
})

describe('cash register template layout', () => {
  it('builds summary row with income, expense, net, and balance', () => {
    const summary = buildCashRegisterSummaryRow(CASH_ENTRY_IMPORT_SAMPLE_ROWS)
    expect(summary[4]).toBe(10000)
    expect(summary[5]).toBe(50)
    expect(summary[6]).toBe(9950)
    expect(summary[7]).toBe('Balance')
    expect(summary[8]).toBe(16950)
  })
})

describe('validateCashEntryImportWorkbook', () => {
  async function buildWorkbook(
    rows: (string | number)[][],
    name = 'register.xlsx',
  ): Promise<File> {
    const XLSX = await import('xlsx')
    const ws = XLSX.utils.aoa_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1')
    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
    return new File([buffer], name, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  }

  it('accepts a valid Cash Payment Register layout', async () => {
    const headers = [...CASH_ENTRY_IMPORT_HEADERS]
    const file = await buildWorkbook([
      ['Cash Payment Register'],
      buildCashRegisterSummaryRow(CASH_ENTRY_IMPORT_SAMPLE_ROWS),
      headers,
      ...CASH_ENTRY_IMPORT_SAMPLE_ROWS.map((row) => headers.map((h) => row[h] ?? '')),
    ])
    expect(await validateCashEntryImportWorkbook(file)).toBeNull()
  })

  it('accepts summary totals on row 2', async () => {
    const headers = [...CASH_ENTRY_IMPORT_HEADERS]
    const file = await buildWorkbook([
      ['Cash Payment Register'],
      ['', '', '', '', 10000, 50, 9950, 'Balance', 16950],
      headers,
      ['1', '29-06-2026', 'By Cash', 'AU Bank', '10000', '', 'AU CC', 'AU CC', 'Sample Contractor', 'TRF', 'Hiteshbhai', 'Hiteshbhai', '-', 'Cash'],
    ])
    expect(await validateCashEntryImportWorkbook(file)).toBeNull()
  })

  it('accepts blank row 2, spare columns, and Balance Details-T header', async () => {
    const file = await buildWorkbook([
      ['Cash Payment Register'],
      [],
      [
        'Sr.No',
        'Date',
        'Ch No.',
        'Party Name',
        '',
        'Income',
        'Expense',
        'Particular',
        'Balance Details-T',
        'Contractor',
        'Site Name',
        'Ref',
        'Paymentor',
        'CAP/OP',
        'Bank Type',
      ],
      [
        '1',
        '12/05/2026',
        'By Cash',
        'Northbridge Supplies Pvt Ltd',
        '',
        '',
        '87500',
        'Materials',
        'Cement batch',
        'Summit Infra',
        'Riverbend Site',
        'Anil',
        'Anil',
        'Opex',
        'Cash',
      ],
    ])
    expect(await validateCashEntryImportWorkbook(file)).toBeNull()
  })

  it('reports missing headers on row 3', async () => {
    const file = await buildWorkbook([
      ['Cash Payment Register'],
      [],
      [],
      ['12/05/2026', 'Party A'],
    ])
    const msg = await validateCashEntryImportWorkbook(file)
    expect(msg).toMatch(new RegExp(`row ${CASH_ENTRY_IMPORT_HEADER_ROW}`, 'i'))
  })

  it('reports missing required columns', async () => {
    const file = await buildWorkbook([
      ['Cash Payment Register'],
      [],
      ['Date', 'Party Name'],
      ['12/05/2026', 'Party A'],
    ])
    expect(await validateCashEntryImportWorkbook(file)).toMatch(/Missing columns/)
  })

  it('reports empty data rows', async () => {
    const file = await buildWorkbook([
      ['Cash Payment Register'],
      [],
      [...CASH_ENTRY_IMPORT_HEADERS],
    ])
    expect(await validateCashEntryImportWorkbook(file)).toMatch(/no data rows/i)
  })

  it('skips validation for csv files', async () => {
    const file = new File(['Date,Party Name\n2026-01-01,Test'], 'data.csv', { type: 'text/csv' })
    expect(await validateCashEntryImportWorkbook(file)).toBeNull()
  })
})
