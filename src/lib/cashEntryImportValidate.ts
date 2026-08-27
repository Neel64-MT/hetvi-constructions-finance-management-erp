import {
  CASH_ENTRY_IMPORT_HEADERS,
  CASH_ENTRY_IMPORT_HEADER_ROW,
  CASH_ENTRY_IMPORT_SUMMARY_ROW,
  cashImportHeaderPresent,
  normalizeCashImportHeader,
} from './cashEntryImportTemplate'

function cellText(value: unknown): string {
  if (value == null) return ''
  return String(value).trim()
}

/**
 * Client-side Cash Payment Register layout check before upload.
 * Row 1 = title, row 2 is skipped, headers on row 3, data from row 4.
 */
export async function validateCashEntryImportWorkbook(file: File): Promise<string | null> {
  if (!/\.(xlsx?|xls)$/i.test(file.name)) {
    return null
  }

  try {
    const XLSX = await import('xlsx')
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
    const sheetName = wb.SheetNames[0]
    if (!sheetName) {
      return 'The Excel file has no worksheets. Use the Cash Payment Register template.'
    }

    const ws = wb.Sheets[sheetName]
    const rows = XLSX.utils.sheet_to_json<(string | number)[]>(ws, { header: 1, defval: '' })
    const headerRow = rows[CASH_ENTRY_IMPORT_HEADER_ROW - 1]
    if (!headerRow?.some((cell) => cellText(cell))) {
      return `Column headers must be on row ${CASH_ENTRY_IMPORT_HEADER_ROW} (row ${CASH_ENTRY_IMPORT_SUMMARY_ROW} is summary only). Download the template and match the Cash Payment Register layout.`
    }

    const headers: string[] = []
    for (const cell of headerRow) {
      headers.push(cellText(cell))
    }
    while (headers.length && !headers[headers.length - 1]) headers.pop()

    const found = headers.map(normalizeCashImportHeader).filter(Boolean)
    const missing = CASH_ENTRY_IMPORT_HEADERS.filter(
      (expected) => expected !== 'Type' && !cashImportHeaderPresent(expected, found),
    )
    if (missing.length) {
      return `This file does not match the Cash Payment Register format. Missing columns: ${missing.join(', ')}. Download the template for the correct layout.`
    }

    const dataRows = rows.slice(CASH_ENTRY_IMPORT_HEADER_ROW).filter((row) =>
      Array.isArray(row) && row.some((cell) => cellText(cell)),
    )
    if (dataRows.length === 0) {
      return 'The file has no data rows after the header. Add at least one cash entry row before importing.'
    }

    return null
  } catch {
    return 'Could not read this Excel file. It may be corrupted or password-protected. Try re-saving from Excel or use the download template.'
  }
}
