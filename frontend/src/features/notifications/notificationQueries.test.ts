import { QueryClient, type InfiniteData } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import type { AppNotification, NotificationPage } from '../../api/types'
import {
  flattenNotifications,
  markAllNotificationsReadInCache,
  markNotificationReadInCache,
  NOTIFICATION_LIST_QUERY_KEY,
  NOTIFICATION_UNREAD_COUNT_QUERY_KEY,
} from './notificationQueries'

function notification(id: number, isRead = false): AppNotification {
  return {
    id,
    type: 'creator_followed',
    actor: { id: 100 + id, display_name: `Actor ${id}` },
    target: { creator_id: 9 },
    created_at: `2026-11-22T08:00:${String(id).padStart(2, '0')}Z`,
    read_at: isRead ? '2026-11-22T09:00:00Z' : null,
    is_read: isRead,
  }
}

describe('notification query helpers', () => {
  it('deduplicates authoritative notification IDs across cursor pages', () => {
    const pages: NotificationPage[] = [
      {
        next: 'next',
        previous: null,
        results: [notification(5), notification(4), notification(3)],
      },
      {
        next: null,
        previous: 'previous',
        results: [notification(3), notification(2), notification(1)],
      },
    ]

    expect(flattenNotifications(pages).map((item) => item.id)).toEqual([5, 4, 3, 2, 1])
  })

  it('marks one cached notification read and decrements unread count safely', () => {
    const queryClient = new QueryClient()
    const data: InfiniteData<NotificationPage> = {
      pages: [
        {
          next: null,
          previous: null,
          results: [notification(2), notification(1, true)],
        },
      ],
      pageParams: [null],
    }
    queryClient.setQueryData(NOTIFICATION_LIST_QUERY_KEY, data)
    queryClient.setQueryData(NOTIFICATION_UNREAD_COUNT_QUERY_KEY, {
      unread_count: 1,
    })

    markNotificationReadInCache(queryClient, 2, '2026-11-22T09:05:00Z')

    const cached = queryClient.getQueryData<InfiniteData<NotificationPage>>(
      NOTIFICATION_LIST_QUERY_KEY,
    )
    expect(cached?.pages[0]?.results[0]).toMatchObject({
      id: 2,
      is_read: true,
      read_at: '2026-11-22T09:05:00Z',
    })
    expect(queryClient.getQueryData(NOTIFICATION_UNREAD_COUNT_QUERY_KEY)).toEqual({
      unread_count: 0,
    })
  })

  it('marks all loaded notifications read and sets unread count to zero', () => {
    const queryClient = new QueryClient()
    const data: InfiniteData<NotificationPage> = {
      pages: [
        {
          next: null,
          previous: null,
          results: [notification(2), notification(1, true)],
        },
      ],
      pageParams: [null],
    }
    queryClient.setQueryData(NOTIFICATION_LIST_QUERY_KEY, data)
    queryClient.setQueryData(NOTIFICATION_UNREAD_COUNT_QUERY_KEY, {
      unread_count: 8,
    })

    markAllNotificationsReadInCache(queryClient, '2026-11-22T09:10:00Z')

    const cached = queryClient.getQueryData<InfiniteData<NotificationPage>>(
      NOTIFICATION_LIST_QUERY_KEY,
    )
    expect(cached?.pages[0]?.results.every((item) => item.is_read)).toBe(true)
    expect(queryClient.getQueryData(NOTIFICATION_UNREAD_COUNT_QUERY_KEY)).toEqual({
      unread_count: 0,
    })
  })
})
