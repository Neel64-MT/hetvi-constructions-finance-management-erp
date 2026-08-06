import { isApiEnabled } from '../config/env'
import * as exportsApi from '../api/resources/exports'
import type { ExportFormat } from '../api/commonTypes'
import { downloadBlob, downloadBase64 } from './downloadBlob'
import { downloadSheet } from './excel'
import type { FinanceCsvExportDto } from '../api/commonTypes'

export interface ServerExportInput {
  filename: string
  headers: string[]
  rows: Record<string, unknown>[]
  format?: ExportFormat
  title?: string
  /** When false, always use client-side xlsx even if API is on. */
  preferServer?: boolean
}

/** Map DataTable headers + mapped rows into export columns (key = header string). */
export function rowsFromExportMap(
  headers: string[],
  mapped: Record<string, unknown>[],
): { columns: { key: string; header: string }[]; rows: Record<string, unknown>[] } {
  const columns = headers.map((h) => ({ key: h, header: h }))
  return { columns, rows: mapped }
}

/**
 * Prefer POST /exports (binary) when API is enabled; fall back to client xlsx.
 */
export async function runServerExport(input: ServerExportInput): Promise<void> {
  const format = input.format ?? 'excel'
  const preferServer = input.preferServer !== false

  if (!isApiEnabled() || !preferServer) {
    await downloadSheet(input.filename, input.rows, input.headers)
    return
  }

  const { columns, rows } = rowsFromExportMap(input.headers, input.rows)
  try {
    const result = await exportsApi.createExport({
      format,
      filename: input.filename,
      title: input.title,
      columns,
      rows,
    })
    const name = result.filename
      ?? (format === 'csv'
        ? `${input.filename}.csv`
        : format === 'pdf'
          ? `${input.filename}.pdf`
          : `${input.filename}.xlsx`)
    downloadBlob(result.blob, name)
  } catch {
    // Fallback so users still get a file if export service fails
    await downloadSheet(input.filename, input.rows, input.headers)
  }
}

export function downloadFinanceCsv(dto: FinanceCsvExportDto): void {
  downloadBase64(dto.contentBase64, dto.filename, dto.contentType || 'text/csv')
}
