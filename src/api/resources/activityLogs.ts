import { apiRequest } from '../client'
import type { ActivityLogDto, ActivityLogListParams } from '../commonTypes'
import { buildQuery } from '../listParams'
import type { Paginated } from '../types'

export async function listActivityLogs(params?: ActivityLogListParams) {
  return apiRequest<Paginated<ActivityLogDto>>(`/activity-logs${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    category: params?.category,
    actorUserId: params?.actorUserId,
    action: params?.action,
    module: params?.module,
    fromDate: params?.fromDate,
    toDate: params?.toDate,
    sortBy: params?.sortBy ?? 'createdAt',
    sortOrder: params?.sortOrder ?? 'desc',
  })}`)
}
