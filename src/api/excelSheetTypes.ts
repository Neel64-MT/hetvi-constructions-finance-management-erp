import type { Paginated } from './types'

export type SpreadsheetRole = 'owner' | 'editor' | 'viewer'
export type SpreadsheetCellType = 'text' | 'number' | 'boolean' | 'date' | 'formula' | 'error'
export type SpreadsheetScope = 'all' | 'owned' | 'shared' | 'recent'

export type BorderStyle = 'thin' | 'medium' | 'thick' | 'dashed' | 'dotted'
export type BorderLine = { s: BorderStyle; c?: string }
export type NumberFormatKind = 'general' | 'number' | 'decimal' | 'currency' | 'percent' | 'date' | 'datetime' | 'text'
export type DateFormatKind = 'dd/mm/yyyy' | 'mm/dd/yyyy' | 'yyyy-mm-dd' | 'dd-mmm-yyyy'

/** Compact cell formatting, mirrored 1:1 with the backend `CellFormat`. */
export interface CellFormat {
  b?: boolean
  i?: boolean
  u?: boolean
  s?: boolean
  fs?: number
  ha?: 'left' | 'center' | 'right'
  va?: 'top' | 'middle' | 'bottom'
  wrap?: boolean
  nf?: NumberFormatKind
  dp?: number
  df?: DateFormatKind
  fc?: string
  bg?: string
  bd?: { t?: BorderLine; r?: BorderLine; b?: BorderLine; l?: BorderLine }
}

export type CellValueInput =
  | { type: 'text'; v: string }
  | { type: 'number'; v: number }
  | { type: 'boolean'; v: boolean }
  | { type: 'date'; v: string }
  | { type: 'formula'; v: string }

export interface CellDto {
  row: number
  col: number
  type: SpreadsheetCellType | null
  v: string | number | boolean | null
  format: CellFormat | null
  version: number
}

export interface SheetDto {
  id: string
  name: string
  position: number
  rowCount: number
  columnCount: number
  frozenRows: number
  frozenCols: number
  columnWidths: Record<string, number>
  rowHeights: Record<string, number>
  merges: CellRange[]
  validations: DropdownRule[]
  filter: SheetFilter | null
  revision: number
  structureVersion: number
  version: number
}

export type FilterConditionType =
  | 'empty' | 'notEmpty'
  | 'textContains' | 'textNotContains' | 'textStartsWith' | 'textEndsWith' | 'textIs'
  | 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'between'

export interface FilterCondition {
  type: FilterConditionType
  a?: string
  b?: string
}

export interface FilterColumn {
  col: number
  hidden?: string[]
  visible?: string[]
  condition?: FilterCondition
}

export interface SheetFilter {
  range: CellRange
  columns: FilterColumn[]
}

export interface DropdownOption {
  value: string
  color?: string
}

export interface DropdownRule {
  id: string
  range: CellRange
  type: 'list'
  options: DropdownOption[]
  strict: boolean
}

export interface SpreadsheetSummary {
  id: string
  name: string
  role: SpreadsheetRole
  owner: { id: string; name: string }
  sheetCount: number
  version: number
  lastOpenedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface SpreadsheetDetail extends SpreadsheetSummary {
  sheets: SheetDto[]
}

export type SpreadsheetListResult = Paginated<SpreadsheetSummary>

export interface SpreadsheetListParams {
  page?: number
  limit?: number
  search?: string
  scope?: SpreadsheetScope
  sortBy?: 'updatedAt' | 'name' | 'createdAt' | 'lastOpenedAt'
  sortOrder?: 'asc' | 'desc'
}

export interface CellRange {
  r1: number
  c1: number
  r2: number
  c2: number
}

export interface RangeResult {
  range: CellRange
  revision: number
  structureVersion: number
  rowCount: number
  columnCount: number
  cells: CellDto[]
}

export interface CellChange {
  row: number
  col: number
  baseVersion: number
  value?: CellValueInput | null
  format?: CellFormat | null
}

export interface BatchResult {
  revision: number
  structureVersion: number
  rowCount: number
  columnCount: number
  cells: { row: number; col: number; version: number }[]
  replayed?: boolean
  resync?: boolean
}

export interface StructureResult extends BatchResult {
  sheet: SheetDto
}

export interface ChangesResult {
  revision: number
  structureVersion: number
  version: number
  rowCount: number
  columnCount: number
  cells: CellDto[]
  resync: boolean
}

export interface UpdateSheetBody {
  version: number
  name?: string
  position?: number
  columnWidths?: Record<string, number>
  rowHeights?: Record<string, number>
  frozenRows?: number
  frozenCols?: number
  merges?: CellRange[]
  validations?: DropdownRule[]
  filter?: SheetFilter | null
}

export interface AccessEntry {
  userId: string
  name: string
  email: string
  role: SpreadsheetRole
  grantedAt?: string
}

export interface ShareCandidate {
  id: string
  name: string
  email: string
}

/** `errors` payload on 409 responses from the spreadsheet API. */
export type SpreadsheetConflict =
  | { reason: 'CELL_CONFLICT'; revision: number; structureVersion: number; cells: CellDto[] }
  | { reason: 'STRUCTURE_CHANGED'; revision: number; structureVersion: number }
  | { reason: 'VERSION_CONFLICT'; version?: number; name?: string; sheet?: SheetDto | null }
  | { reason: 'DUPLICATE_NAME' }
