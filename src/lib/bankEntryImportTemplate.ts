/** Sheet1 Bank Payment Register columns (Backend SHEET1_HEADERS). Headers must be on Excel row 3. */
export const BANK_ENTRY_IMPORT_HEADERS = [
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

/**
 * Fictional demo rows matching Bank Payment Register layout only.
 * Names and amounts are random reference data — not from any live register file.
 */
export const BANK_ENTRY_IMPORT_SAMPLE_ROWS: Record<string, string>[] = [
  {
    'Sr.No': '1',
    Date: '12/05/2026',
    'Ch No.': 'By Net',
    'Party Name': 'Northbridge Supplies Pvt Ltd',
    Income: '',
    Expense: '87500',
    Particular: 'Materials',
    'Details-T': 'Cement batch',
    Contractor: 'Summit Infra',
    'Site Name': 'Riverbend Site',
    Type: 'Site',
    Ref: 'Anil',
    Paymentor: 'Anil',
    'CAP/OP': 'Opex',
    'Bank Type': 'Alpha-01',
  },
  {
    'Sr.No': '2',
    Date: '13/05/2026',
    'Ch No.': 'RTGS',
    'Party Name': 'Oakridge Client Deposit',
    Income: '245000',
    Expense: '',
    Particular: 'Receipt',
    'Details-T': 'Milestone 2',
    Contractor: '',
    'Site Name': 'Hilltop Camp',
    Type: 'Site',
    Ref: 'Meera',
    Paymentor: 'Meera',
    'CAP/OP': '-',
    'Bank Type': 'Beta-22',
  },
  {
    'Sr.No': '3',
    Date: '14/05/2026',
    'Ch No.': 'By Net',
    'Party Name': 'Cascade Engineering',
    Income: '',
    Expense: '13240',
    Particular: 'Sub Work',
    'Details-T': 'Fabrication',
    Contractor: 'Cascade Engineering',
    'Site Name': 'East Yard',
    Type: 'Secondary',
    Ref: 'Ravi',
    Paymentor: 'Ravi',
    'CAP/OP': 'Capex',
    'Bank Type': 'Gamma-9',
  },
  {
    'Sr.No': '4',
    Date: '15/05/2026',
    'Ch No.': '',
    'Party Name': 'Cash W/d',
    Income: '',
    Expense: '5000',
    Particular: 'Cash W/d',
    'Details-T': '',
    Contractor: '',
    'Site Name': '',
    Type: '',
    Ref: '',
    Paymentor: '',
    'CAP/OP': 'other',
    'Bank Type': 'Alpha-01',
  },
]

export const BANK_ENTRY_IMPORT_TEMPLATE_NAME = 'bank-payment-register-import-template.xlsx'

export const BANK_ENTRY_IMPORT_TEMPLATE_TITLE = 'Bank Payment Register'

/** 1-based Excel row where Backend expects headers. */
export const BANK_ENTRY_IMPORT_HEADER_ROW = 3

/** Download Sheet1 template: title row 1, blank/summary row 2, headers row 3, samples from row 4. */
export async function downloadBankEntryImportTemplate(): Promise<void> {
  const XLSX = await import('xlsx')
  const headers = [...BANK_ENTRY_IMPORT_HEADERS]
  const aoa: (string | number)[][] = [
    [BANK_ENTRY_IMPORT_TEMPLATE_TITLE],
    ['', '', '', '', '', '', '', 'Balance', ''],
    headers,
    ...BANK_ENTRY_IMPORT_SAMPLE_ROWS.map((row) => headers.map((h) => row[h] ?? '')),
  ]
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1')
  XLSX.writeFile(wb, BANK_ENTRY_IMPORT_TEMPLATE_NAME)
}
