import { apiRequest } from './client'
import type {
  AppNotification,
  NotificationPage,
  NotificationReadAllResult,
  NotificationUnreadCount,
} from './types'

function cursorFromUrl(url: string | null): string | null {
  if (!url) return null

  try {
    return new URL(url, window.location.origin).searchParams.get('cursor')
  } catch {
    return null
  }
}

export function notificationCursorFromUrl(url: string | null): string | null {
  return cursorFromUrl(url)
}

export function getNotificationsPage(cursor: string | null = null): Promise<NotificationPage> {
  const suffix = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return apiRequest<NotificationPage>(`/notifications/${suffix}`)
}

export function getNotificationUnreadCount(): Promise<NotificationUnreadCount> {
  return apiRequest<NotificationUnreadCount>('/notifications/unread-count/')
}

export function markNotificationRead(notificationId: number): Promise<AppNotification> {
  return apiRequest<AppNotification>(`/notifications/${notificationId}/read/`, {
    method: 'POST',
    body: JSON.stringify({}),
  })
}

export function markAllNotificationsRead(): Promise<NotificationReadAllResult> {
  return apiRequest<NotificationReadAllResult>('/notifications/read-all/', {
    method: 'POST',
    body: JSON.stringify({}),
  })
}
