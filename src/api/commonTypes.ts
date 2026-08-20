import type { Paginated } from './types'

/** Stored file metadata from POST/GET /files */
export interface StoredFileDto {
  id: string
  originalName: string
  storedName: string
  mimeType: string
  sizeBytes: number
  storageProvider: string
  storageKey: string
  checksum: string | null
  uploadedById: string | null
  module: string | null
  createdAt: string
}

export type ExportFormat = 'csv' | 'excel' | 'pdf'

export interface ExportColumn {
  key: string
  header: string
  width?: number
}

export interface ExportAdHocBody {
  format: ExportFormat
  filename?: string
  title?: string
  columns: ExportColumn[]
  rows: Record<string, unknown>[]
}

export interface ExportResourceBody {
  format: ExportFormat
  filename?: string
  title?: string
  resource: string
  filters?: Record<string, unknown>
}

export type ExportBody = ExportAdHocBody | ExportResourceBody

/** Finance list ?export=csv JSON payload */
export interface FinanceCsvExportDto {
  export: true
  format: string
  filename: string
  contentType: string
  rowCount: number
  contentBase64: string
}

export interface ImportRowError {
  row: number
  field?: string
  message: string
}

export interface ImportResultDto {
  total: number
  success: number
  failed: number
  skipped?: number
  errors: ImportRowError[]
  insertedIds?: string[]
  dryRun: boolean
}

export type NotificationChannel = 'in_app' | 'email' | 'sms' | 'push'
export type NotificationStatus = 'pending' | 'sent' | 'failed' | 'read'

export interface NotificationDto {
  id: string
  userId: string
  channel: NotificationChannel | string
  templateKey: string | null
  title: string
  body: string
  payload: unknown
  status: NotificationStatus | string
  attempts: number
  lastError: string | null
  scheduledAt: string | null
  sentAt: string | null
  readAt: string | null
  createdAt: string
}

export interface NotificationTemplateDto {
  id: string
  key: string
  channel: NotificationChannel | string
  subject: string
  bodyTemplate: string
  createdAt: string
  updatedAt: string
}

export interface SendNotificationBody {
  userId: string
  channel?: NotificationChannel
  templateKey?: string
  title?: string
  body?: string
  data?: Record<string, unknown>
  payload?: Record<string, unknown>
}

export interface NotificationListParams {
  page?: number
  limit?: number
  search?: string
  status?: NotificationStatus | string
  channel?: NotificationChannel | string
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

export interface ActorRef {
  id: string
  name: string
  email: string
}

export interface AuditLogDto {
  id: string
  actorUserId: string | null
  actor: ActorRef | null
  action: string
  resourceType: string
  resourceId: string | null
  previousValue: unknown
  newValue: unknown
  metadata: unknown
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
}

export interface AuditLogListParams {
  page?: number
  limit?: number
  search?: string
  actorUserId?: string
  action?: string
  resourceType?: string
  resourceId?: string
  fromDate?: string
  toDate?: string
  sortBy?: 'createdAt' | 'action'
  sortOrder?: 'asc' | 'desc'
}

export type ActivityCategory = 'user' | 'api' | 'system'

export interface ActivityLogDto {
  id: string
  actorUserId: string | null
  actor: ActorRef | null
  category: ActivityCategory | string
  action: string
  module: string | null
  resourceType: string | null
  resourceId: string | null
  message: string | null
  metadata: unknown
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
}

export interface ActivityLogListParams {
  page?: number
  limit?: number
  search?: string
  category?: ActivityCategory
  actorUserId?: string
  action?: string
  module?: string
  fromDate?: string
  toDate?: string
  sortBy?: 'createdAt' | 'action'
  sortOrder?: 'asc' | 'desc'
}

export interface SearchHitDto {
  type: string
  id: string
  title: string
  subtitle?: string
  status?: string
}

export interface SearchResultDto {
  q: string
  items: SearchHitDto[]
}

export interface HealthDto {
  status: 'ok' | 'degraded'
  database: 'up' | 'down'
  version: string
  uptimeSeconds: number
  timestamp: string
}

export interface DiagnosticsDto extends HealthDto {
  nodeVersion: string
  platform: string
  environment: Record<string, string | number | boolean>
  memory: {
    rss: number
    heapUsed: number
    heapTotal: number
  }
}

export type { Paginated }
