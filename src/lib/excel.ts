type XlsxModule = typeof import('xlsx')

async function loadXlsx(): Promise<XlsxModule> {
  return import('xlsx')
}

/** Read the first sheet of an uploaded .xlsx/.csv into row objects keyed by header. */
export async function parseSpreadsheet(file: File): Promise<Record<string, string>[]> {
  const XLSX = await loadXlsx()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const wb = XLSX.read(reader.result, { type: 'array' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const rows = XLSX.utils.sheet_to_json<Record<string, string>>(ws, { defval: '', raw: false })
        resolve(rows)
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(file)
  })
}

/** Download rows as an .xlsx file (also used for blank templates). */
export async function downloadSheet(
  filename: string,
  rows: Record<string, any>[],
  headers?: string[],
): Promise<void> {
  const XLSX = await loadXlsx()
  const ws = headers
    ? XLSX.utils.json_to_sheet(rows.length ? rows : [{}], { header: headers })
    : XLSX.utils.json_to_sheet(rows)
  if (headers && rows.length === 0) {
    XLSX.utils.sheet_add_aoa(ws, [headers], { origin: 'A1' })
  }
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1')
  const name = /\.(xlsx|xls|csv)$/i.test(filename) ? filename : `${filename}.xlsx`
  XLSX.writeFile(wb, name)
}

export function norm(s: unknown): string {
  return String(s ?? '').trim()
}

/** case-insensitive name -> id resolver for import FK matching */
export function resolveByName<T extends { id: string; name: string }>(
  rows: T[],
  name: string,
): { id?: string; error?: string } {
  const n = norm(name).toLowerCase()
  if (!n) return {}
  const match = rows.find((r) => r.name.trim().toLowerCase() === n)
  if (!match) return { error: `Unknown "${name}"` }
  return { id: match.id }
}
