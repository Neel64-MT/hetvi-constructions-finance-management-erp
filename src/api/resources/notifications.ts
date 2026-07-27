import { apiRequest } from '../client'
import type {
  NotificationDto,
  NotificationListParams,
  NotificationTemplateDto,
  SendNotificationBody,
} from '../commonTypes'
import { buildQuery } from '../listParams'
import type { Paginated } from '../types'

export async function listNotifications(params?: NotificationListParams, signal?: AbortSignal) {
  return apiRequest<Paginated<NotificationDto>>(`/notifications${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    status: params?.status,
    channel: params?.channel,
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
  })}`, { signal })
}

export async function getUnreadNotificationCount(signal?: AbortSignal) {
  return apiRequest<{ count: number }>('/notifications/unread-count', { signal })
}

export async function listNotificationTemplates() {
  return apiRequest<NotificationTemplateDto[]>('/notifications/templates')
}

export async function markNotificationRead(id: string) {
  return apiRequest<NotificationDto>(`/notifications/${id}/read`, { method: 'PATCH' })
}

export async function markAllNotificationsRead() {
  return apiRequest<{ count: number }>('/notifications/read-all', { method: 'PATCH' })
}

export async function sendNotification(body: SendNotificationBody) {
  return apiRequest<NotificationDto>('/notifications/send', { method: 'POST', body })
}
