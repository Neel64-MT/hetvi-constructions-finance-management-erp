/** Sheet1 Cash Payment Register columns — headers on Excel row 3. */
export const CASH_ENTRY_IMPORT_HEADERS = [
  'Sr.No',
  'Date',
  'Ch No.',
  'Party Name',
  'Income',
  'Expense',
  'Particular',
  'Details-T',
  'Contractor',
  'Site Name',
  'Type',
  'Ref',
  'Paymentor',
  'CAP/OP',
  'Bank Type',
] as const

/** Row 1 = title, row 2 = summary totals (ignored on import), row 3 = headers. */
export const CASH_ENTRY_IMPORT_SUMMARY_ROW = 2
export const CASH_ENTRY_IMPORT_HEADER_ROW = 3

/** Blank rows after sample data so the sheet matches a typical register layout. */
export const CASH_ENTRY_IMPORT_TRAILING_BLANK_ROWS = 7

/**
 * Sample rows matching the Cash Payment Register layout.
 * Summary row 2 totals are derived from these rows in the downloaded template.
 */
export const CASH_ENTRY_IMPORT_SAMPLE_ROWS: Record<string, string>[] = [
  {
    'Sr.No': '1',
    Date: '29-06-2026',
    'Ch No.': 'By Cash',
    'Party Name': 'AU Bank (CC-2406216059630655)',
    Income: '10000',
    Expense: '',
    Particular: 'AU CC',
    'Details-T': 'AU CC',
    Contractor: 'Sample Contractor',
    'Site Name': 'TRF',
    Type: 'TRF',
    Ref: 'Hiteshbhai',
    Paymentor: 'Hiteshbhai',
    'CAP/OP': '-',
    'Bank Type': 'Cash',
  },
  {
    'Sr.No': '2',
    Date: '30-06-2026',
    'Ch No.': 'By Cash',
    'Party Name': 'Kotak Mahindra Bank Ltd',
    Income: '',
    Expense: '20',
    Particular: 'BG Commission',
    'Details-T': 'Against BG 0.01CR NHAI',
    Contractor: 'Sample Contractor',
    'Site Name': 'Auraiya',
    Type: 'Site',
    Ref: 'Korat',
    Paymentor: 'Tarangbhai',
    'CAP/OP': 'Capex',
    'Bank Type': 'Cash',
  },
  {
    'Sr.No': '3',
    Date: '12-03-2026',
    'Ch No.': 'By Cash',
    'Party Name': 'Jignesh Bhuva USL',
    Income: '',
    Expense: '30',
    Particular: 'Capital',
    'Details-T': 'Capital',
    Contractor: 'Sample Contractor',
    'Site Name': 'Hiteshbhai',
    Type: 'Investor',
    Ref: 'Hiteshbhai',
    Paymentor: 'Hiteshbhai',
    'CAP/OP': '-',
    'Bank Type': 'Cash',
  },
]

export const CASH_ENTRY_IMPORT_TEMPLATE_NAME = 'cash-payment-register-import-template.xlsx'
export const CASH_ENTRY_IMPORT_TEMPLATE_TITLE = 'Cash Payment Register'

/** Accepted header spellings (case-insensitive) beyond the canonical names above. */
export const CASH_ENTRY_HEADER_ALIASES: Record<string, readonly string[]> = {
  'Sr.No': ['sr.no', 'sr no', 'srno', 's.no'],
  Date: ['date'],
  'Ch No.': ['ch no.', 'ch no', 'ch.no'],
  'Party Name': ['party name'],
  Income: ['income'],
  Expense: ['expense'],
  Particular: ['particular'],
  'Details-T': ['details-t', 'details t', 'detail-t', 'balance details-t', 'balance details t'],
  Contractor: ['contractor'],
  'Site Name': ['site name', 'site'],
  Type: ['type'],
  Ref: ['ref'],
  Paymentor: ['paymentor'],
  'CAP/OP': ['cap/op', 'cap op', 'capex/opex'],
  'Bank Type': ['bank type'],
}

export const CASH_ENTRY_IMPORT_COLUMN_WIDTHS = [
  6, 12, 10, 36, 10, 10, 14, 28, 12, 14, 12, 12, 8, 10,
] as const

function parseAmount(raw: string): number {
  const n = Number(String(raw ?? '').replace(/,/g, '').trim())
  return Number.isFinite(n) ? n : 0
}

/** Summary row: income/expense totals, net, and balance (row 2 in the register). */
export function buildCashRegisterSummaryRow(
  sampleRows: Record<string, string>[],
  openingBalance = 7000,
): (string | number)[] {
  const totalIncome = sampleRows.reduce((sum, row) => sum + parseAmount(row.Income ?? ''), 0)
  const totalExpense = sampleRows.reduce((sum, row) => sum + parseAmount(row.Expense ?? ''), 0)
  const net = Math.round((totalIncome - totalExpense + Number.EPSILON) * 100) / 100
  const balance = Math.round((openingBalance + net + Number.EPSILON) * 100) / 100

  const row = new Array<string | number>(CASH_ENTRY_IMPORT_HEADERS.length).fill('')
  row[4] = totalIncome
  row[5] = totalExpense
  row[6] = net
  row[7] = 'Balance'
  row[8] = balance
  return row
}

export function normalizeCashImportHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function cashImportHeaderPresent(expected: string, foundHeaders: string[]): boolean {
  const found = foundHeaders.map(normalizeCashImportHeader).filter(Boolean)
  const aliases = CASH_ENTRY_HEADER_ALIASES[expected] ?? [normalizeCashImportHeader(expected)]
  return aliases.some((alias) => found.includes(alias))
}

export async function downloadCashEntryImportTemplate(): Promise<void> {
  const XLSX = await import('xlsx')
  const headers = [...CASH_ENTRY_IMPORT_HEADERS]
  const colCount = headers.length
  const dataStartRow = CASH_ENTRY_IMPORT_HEADER_ROW + 1
  const dataRows = CASH_ENTRY_IMPORT_SAMPLE_ROWS.map((row) => headers.map((h) => row[h] ?? ''))
  const trailingBlankRows = Array.from(
    { length: CASH_ENTRY_IMPORT_TRAILING_BLANK_ROWS },
    () => Array(colCount).fill(''),
  )
  const lastRow = dataStartRow + dataRows.length + CASH_ENTRY_IMPORT_TRAILING_BLANK_ROWS - 1

  const summaryRow = buildCashRegisterSummaryRow(CASH_ENTRY_IMPORT_SAMPLE_ROWS)
  const aoa: (string | number)[][] = [
    [CASH_ENTRY_IMPORT_TEMPLATE_TITLE],
    summaryRow,
    headers,
    ...dataRows,
    ...trailingBlankRows,
  ]

  const ws = XLSX.utils.aoa_to_sheet(aoa)

  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } }]
  ws['!cols'] = CASH_ENTRY_IMPORT_COLUMN_WIDTHS.map((wch) => ({ wch }))

  const summaryExcelRow = CASH_ENTRY_IMPORT_SUMMARY_ROW
  const totalIncome = summaryRow[4] as number
  const totalExpense = summaryRow[5] as number
  const net = summaryRow[6] as number
  const balance = summaryRow[8] as number

  ws[`E${summaryExcelRow}`] = {
    t: 'n',
    f: `SUM(E${dataStartRow}:E${lastRow})`,
    v: totalIncome,
  }
  ws[`F${summaryExcelRow}`] = {
    t: 'n',
    f: `SUM(F${dataStartRow}:F${lastRow})`,
    v: totalExpense,
  }
  ws[`G${summaryExcelRow}`] = {
    t: 'n',
    f: `E${summaryExcelRow}-F${summaryExcelRow}`,
    v: net,
  }
  ws[`H${summaryExcelRow}`] = { t: 's', v: 'Balance' }
  ws[`I${summaryExcelRow}`] = { t: 'n', v: balance }

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1')
  XLSX.writeFile(wb, CASH_ENTRY_IMPORT_TEMPLATE_NAME)
}
