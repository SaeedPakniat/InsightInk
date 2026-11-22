import { beforeEach, describe, expect, it, vi } from 'vitest'

import { clearCsrfToken } from './client'
import {
  getNotificationsPage,
  getNotificationUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
  notificationCursorFromUrl,
} from './notifications'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('notifications API', () => {
  beforeEach(() => {
    clearCsrfToken()
    vi.restoreAllMocks()
  })

  it('loads cursor-paginated notifications and unread count from exact endpoints', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ next: null, previous: null, results: [] }))
      .mockResolvedValueOnce(jsonResponse({ unread_count: 3 }))

    await getNotificationsPage('next-token')
    await getNotificationUnreadCount()

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/notifications/?cursor=next-token')
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/v1/notifications/unread-count/')
  })

  it('marks one notification read with session CSRF protection', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ csrfToken: 'notif-csrf' }))
      .mockResolvedValueOnce(
        jsonResponse({
          id: 12,
          type: 'creator_followed',
          actor: { id: 3, display_name: 'Ali' },
          target: { creator_id: 5 },
          created_at: '2026-11-22T08:00:00Z',
          read_at: '2026-11-22T08:05:00Z',
          is_read: true,
        }),
      )

    await markNotificationRead(12)

    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/v1/notifications/12/read/')
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify({}),
    })
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get('X-CSRFToken')).toBe('notif-csrf')
  })

  it('marks all notifications read through the dedicated endpoint', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ csrfToken: 'all-csrf' }))
      .mockResolvedValueOnce(
        jsonResponse({
          marked_read: 7,
          read_at: '2026-11-22T08:05:00Z',
        }),
      )

    await markAllNotificationsRead()

    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/v1/notifications/read-all/')
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({}),
    })
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get('X-CSRFToken')).toBe('all-csrf')
  })

  it('extracts cursor values from absolute or relative backend URLs', () => {
    expect(
      notificationCursorFromUrl('https://example.test/api/v1/notifications/?cursor=abc%2B123'),
    ).toBe('abc+123')
    expect(notificationCursorFromUrl('/api/v1/notifications/?cursor=older')).toBe('older')
    expect(notificationCursorFromUrl(null)).toBeNull()
  })
})
