import { ApiError, apiDownload, apiRequest, apiUpload, type DownloadResult } from '../client'
import { buildQuery } from '../listParams'
import type {
  AccessEntry,
  BatchResult,
  CellChange,
  CellRange,
  ChangesResult,
  RangeResult,
  ShareCandidate,
  SheetDto,
  SpreadsheetConflict,
  SpreadsheetDetail,
  SpreadsheetListParams,
  SpreadsheetListResult,
  SpreadsheetSummary,
  StructureResult,
  UpdateSheetBody,
} from '../excelSheetTypes'

const BASE = '/excel-sheets'
const sheetPath = (id: string, sheetId: string) => `${BASE}/${id}/sheets/${sheetId}`

export async function listSpreadsheets(params?: SpreadsheetListParams, signal?: AbortSignal): Promise<SpreadsheetListResult> {
  const q = buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    scope: params?.scope ?? 'all',
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
  })
  return apiRequest<SpreadsheetListResult>(`${BASE}${q}`, { signal })
}

export async function createSpreadsheet(name: string): Promise<SpreadsheetDetail> {
  return apiRequest<SpreadsheetDetail>(BASE, { method: 'POST', body: { name } })
}

export async function getSpreadsheet(id: string, signal?: AbortSignal): Promise<SpreadsheetDetail> {
  return apiRequest<SpreadsheetDetail>(`${BASE}/${id}`, { signal })
}

export async function renameSpreadsheet(id: string, name: string, version: number): Promise<SpreadsheetSummary> {
  return apiRequest<SpreadsheetSummary>(`${BASE}/${id}`, { method: 'PATCH', body: { name, version } })
}

export async function deleteSpreadsheet(id: string): Promise<void> {
  await apiRequest<null>(`${BASE}/${id}`, { method: 'DELETE' })
}

export async function importSpreadsheet(
  file: File,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<SpreadsheetDetail> {
  const form = new FormData()
  form.append('file', file)
  return apiUpload<SpreadsheetDetail>(`${BASE}/import`, form, { onProgress, signal })
}

export async function exportSpreadsheet(id: string): Promise<DownloadResult> {
  return apiDownload(`${BASE}/${id}/export`)
}

export async function createSheet(id: string, name?: string): Promise<SheetDto> {
  return apiRequest<SheetDto>(`${BASE}/${id}/sheets`, { method: 'POST', body: name ? { name } : {} })
}

export async function updateSheet(id: string, sheetId: string, body: UpdateSheetBody): Promise<SheetDto> {
  return apiRequest<SheetDto>(sheetPath(id, sheetId), { method: 'PATCH', body })
}

export async function deleteSheet(id: string, sheetId: string): Promise<void> {
  await apiRequest<null>(sheetPath(id, sheetId), { method: 'DELETE' })
}

export async function duplicateSheet(id: string, sheetId: string): Promise<SheetDto> {
  return apiRequest<SheetDto>(`${sheetPath(id, sheetId)}/duplicate`, { method: 'POST' })
}

export async function readCells(id: string, sheetId: string, range: CellRange, signal?: AbortSignal): Promise<RangeResult> {
  const q = buildQuery({ r1: range.r1, c1: range.c1, r2: range.r2, c2: range.c2 })
  return apiRequest<RangeResult>(`${sheetPath(id, sheetId)}/cells${q}`, { signal })
}

export async function updateCells(
  id: string,
  sheetId: string,
  body: { clientBatchId: string; structureVersion: number; changes: CellChange[] },
): Promise<BatchResult> {
  return apiRequest<BatchResult>(`${sheetPath(id, sheetId)}/cells`, { method: 'PATCH', body })
}

export async function clearCells(
  id: string,
  sheetId: string,
  body: { clientBatchId: string; structureVersion: number; range: CellRange; clearFormat?: boolean },
): Promise<BatchResult> {
  return apiRequest<BatchResult>(`${sheetPath(id, sheetId)}/cells/clear`, { method: 'POST', body })
}

export async function getChanges(id: string, sheetId: string, sinceRevision: number, signal?: AbortSignal): Promise<ChangesResult> {
  return apiRequest<ChangesResult>(`${sheetPath(id, sheetId)}/changes${buildQuery({ sinceRevision })}`, { signal })
}

export async function changeStructure(
  id: string,
  sheetId: string,
  axis: 'rows' | 'columns',
  body: { clientBatchId: string; structureVersion: number; op: 'insert' | 'delete'; index: number; count: number },
): Promise<StructureResult> {
  return apiRequest<StructureResult>(`${sheetPath(id, sheetId)}/${axis}`, { method: 'POST', body })
}

export async function listAccess(id: string): Promise<AccessEntry[]> {
  return apiRequest<AccessEntry[]>(`${BASE}/${id}/access`)
}

export async function setAccess(id: string, userId: string, role: 'editor' | 'viewer'): Promise<AccessEntry> {
  return apiRequest<AccessEntry>(`${BASE}/${id}/access/${userId}`, { method: 'PUT', body: { role } })
}

export async function revokeAccess(id: string, userId: string): Promise<void> {
  await apiRequest<null>(`${BASE}/${id}/access/${userId}`, { method: 'DELETE' })
}

export async function searchShareCandidates(search: string, signal?: AbortSignal): Promise<ShareCandidate[]> {
  return apiRequest<ShareCandidate[]>(`${BASE}/share-candidates${buildQuery({ search })}`, { signal })
}

/** Extracts the structured 409 payload (`errors.details`) from a spreadsheet API error. */
export function spreadsheetConflictOf(err: unknown): SpreadsheetConflict | null {
  if (!(err instanceof ApiError) || err.status !== 409) return null
  const details = (err.errors as { details?: unknown } | null)?.details
  if (!details || typeof details !== 'object' || !('reason' in details)) return null
  return details as SpreadsheetConflict
}
