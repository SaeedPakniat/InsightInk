import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query'

import {
  getNotificationsPage,
  getNotificationUnreadCount,
  notificationCursorFromUrl,
} from '../../api/notifications'
import type { AppNotification, NotificationPage, NotificationUnreadCount } from '../../api/types'

export const NOTIFICATIONS_QUERY_KEY = ['notifications'] as const
export const NOTIFICATION_LIST_QUERY_KEY = [...NOTIFICATIONS_QUERY_KEY, 'list'] as const
export const NOTIFICATION_UNREAD_COUNT_QUERY_KEY = [
  ...NOTIFICATIONS_QUERY_KEY,
  'unread-count',
] as const

export function useNotifications(enabled = true) {
  return useInfiniteQuery({
    queryKey: NOTIFICATION_LIST_QUERY_KEY,
    queryFn: ({ pageParam }) => getNotificationsPage(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => notificationCursorFromUrl(lastPage.next),
    enabled,
    staleTime: 15_000,
  })
}

export function useNotificationUnreadCount(enabled = true) {
  return useQuery({
    queryKey: NOTIFICATION_UNREAD_COUNT_QUERY_KEY,
    queryFn: getNotificationUnreadCount,
    enabled,
    staleTime: 10_000,
  })
}

export function flattenNotifications(pages: NotificationPage[]): AppNotification[] {
  const seen = new Set<number>()
  const notifications: AppNotification[] = []

  for (const page of pages) {
    for (const notification of page.results) {
      if (seen.has(notification.id)) continue
      seen.add(notification.id)
      notifications.push(notification)
    }
  }

  return notifications
}

export function markNotificationReadInCache(
  queryClient: QueryClient,
  notificationId: number,
  readAt: string,
) {
  queryClient.setQueryData<InfiniteData<NotificationPage>>(
    NOTIFICATION_LIST_QUERY_KEY,
    (current) => {
      if (!current) return current

      return {
        ...current,
        pages: current.pages.map((page) => ({
          ...page,
          results: page.results.map((notification) =>
            notification.id === notificationId
              ? {
                  ...notification,
                  read_at: notification.read_at ?? readAt,
                  is_read: true,
                }
              : notification,
          ),
        })),
      }
    },
  )

  queryClient.setQueryData<NotificationUnreadCount>(
    NOTIFICATION_UNREAD_COUNT_QUERY_KEY,
    (current) => (current ? { unread_count: Math.max(0, current.unread_count - 1) } : current),
  )
}

export function markAllNotificationsReadInCache(queryClient: QueryClient, readAt: string) {
  queryClient.setQueryData<InfiniteData<NotificationPage>>(
    NOTIFICATION_LIST_QUERY_KEY,
    (current) => {
      if (!current) return current

      return {
        ...current,
        pages: current.pages.map((page) => ({
          ...page,
          results: page.results.map((notification) =>
            notification.is_read
              ? notification
              : {
                  ...notification,
                  read_at: readAt,
                  is_read: true,
                },
          ),
        })),
      }
    },
  )

  queryClient.setQueryData<NotificationUnreadCount>(NOTIFICATION_UNREAD_COUNT_QUERY_KEY, {
    unread_count: 0,
  })
}
