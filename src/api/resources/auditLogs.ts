import { apiRequest } from '../client'
import type { AuditLogDto, AuditLogListParams } from '../commonTypes'
import { buildQuery } from '../listParams'
import type { Paginated } from '../types'

export async function listAuditLogs(params?: AuditLogListParams) {
  return apiRequest<Paginated<AuditLogDto>>(`/audit-logs${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    actorUserId: params?.actorUserId,
    action: params?.action,
    resourceType: params?.resourceType,
    resourceId: params?.resourceId,
    fromDate: params?.fromDate,
    toDate: params?.toDate,
    sortBy: params?.sortBy ?? 'createdAt',
    sortOrder: params?.sortOrder ?? 'desc',
  })}`)
}
