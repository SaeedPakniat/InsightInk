import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppNotification, NotificationPage } from '../../api/types'
import { changeUiLanguage } from '../../i18n'
import { NotificationBell } from './NotificationBell'
import { NotificationsPage } from './NotificationsPage'

const {
  getNotificationsPageMock,
  getNotificationUnreadCountMock,
  markNotificationReadMock,
  markAllNotificationsReadMock,
} = vi.hoisted(() => ({
  getNotificationsPageMock: vi.fn(),
  getNotificationUnreadCountMock: vi.fn(),
  markNotificationReadMock: vi.fn(),
  markAllNotificationsReadMock: vi.fn(),
}))

vi.mock('../../api/notifications', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/notifications')>()
  return {
    ...original,
    getNotificationsPage: getNotificationsPageMock,
    getNotificationUnreadCount: getNotificationUnreadCountMock,
    markNotificationRead: markNotificationReadMock,
    markAllNotificationsRead: markAllNotificationsReadMock,
  }
})

function notification(
  overrides: Partial<AppNotification> & Pick<AppNotification, 'id' | 'type'>,
): AppNotification {
  return {
    actor: null,
    target: null,
    created_at: '2026-11-22T08:00:00Z',
    read_at: null,
    is_read: false,
    ...overrides,
  }
}

const fiveNotifications: AppNotification[] = [
  notification({
    id: 5,
    type: 'message_received',
    actor: { id: 12, display_name: 'Sara' },
    target: { message_id: 91, conversation_id: 44 },
  }),
  notification({
    id: 4,
    type: 'creator_followed',
    actor: { id: 13, display_name: 'Ali' },
    target: { creator_id: 7 },
  }),
  notification({
    id: 3,
    type: 'comment_received',
    actor: { id: 14, display_name: 'Mina' },
    target: { comment_id: 81, idea_id: 33 },
  }),
  notification({
    id: 2,
    type: 'idea_hidden',
    actor: null,
    target: { idea_id: 22, title: 'Hidden Idea' },
  }),
  notification({
    id: 1,
    type: 'idea_restored',
    actor: null,
    target: { idea_id: 21, title: 'Restored Idea' },
  }),
]

function page(results: AppNotification[], next: string | null = null): NotificationPage {
  return { next, previous: null, results }
}

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location">{location.pathname}</span>
}

function renderPage(initialEntry = '/notifications') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <NotificationBell />
          <LocationProbe />
          <Routes>
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/messages/:conversationId" element={<div>Message target</div>} />
            <Route path="/ideas/:ideaId" element={<div>Idea target</div>} />
            <Route path="/studio/ideas/:ideaId/edit" element={<div>Studio target</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  }
}

async function rowWithText(text: string) {
  let row: HTMLLIElement | null = null

  await waitFor(() => {
    const textNode = [
      ...document.querySelectorAll<HTMLElement>('.notification-item__message'),
    ].find((element) => element.textContent?.includes(text))
    expect(textNode).toBeTruthy()
    row = textNode?.closest('li') as HTMLLIElement | null
    expect(row).toBeTruthy()
  })

  if (!row) throw new Error(`No notification row for ${text}`)
  return row
}

beforeEach(async () => {
  vi.clearAllMocks()
  await changeUiLanguage('en')
  getNotificationsPageMock.mockResolvedValue(page(fiveNotifications))
  getNotificationUnreadCountMock.mockResolvedValue({ unread_count: 5 })
  markNotificationReadMock.mockImplementation(async (id: number) => {
    const item = fiveNotifications.find((candidate) => candidate.id === id)
    if (!item) throw new Error('missing notification fixture')
    return {
      ...item,
      read_at: '2026-11-22T09:00:00Z',
      is_read: true,
    }
  })
  markAllNotificationsReadMock.mockResolvedValue({
    marked_read: 5,
    read_at: '2026-11-22T09:00:00Z',
  })
})

afterEach(() => {
  cleanup()
})

describe('NotificationsPage', () => {
  it('renders all five backend notification types without private preview fields', async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument()

    expect(await rowWithText('Sara sent you a message.')).toHaveTextContent(
      'Sara sent you a message.',
    )
    expect(await rowWithText('Ali followed you.')).toHaveTextContent('Ali followed you.')
    expect(await rowWithText('Mina commented on your Idea.')).toHaveTextContent(
      'Mina commented on your Idea.',
    )
    expect(await rowWithText('Hidden Idea')).toHaveTextContent(
      'Your Idea “Hidden Idea” was hidden by moderation.',
    )
    expect(await rowWithText('Restored Idea')).toHaveTextContent(
      'Your Idea “Restored Idea” was restored.',
    )

    expect(screen.queryByText(/comment body/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/message body/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/moderator/i)).not.toBeInTheDocument()
    expect(screen.getAllByText('Unread')).toHaveLength(5)
  })

  it('renders the localized empty state', async () => {
    getNotificationsPageMock.mockResolvedValue(page([]))
    getNotificationUnreadCountMock.mockResolvedValue({ unread_count: 0 })

    renderPage()

    expect(await screen.findByText('You are all caught up')).toBeInTheDocument()
    expect(screen.getByText('New account activity will appear here.')).toBeInTheDocument()
  })

  it('shows loading and then a retryable list error', async () => {
    let rejectRequest: ((reason?: unknown) => void) | undefined
    getNotificationsPageMock.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectRequest = reject
        }),
    )
    getNotificationUnreadCountMock.mockResolvedValue({ unread_count: 0 })

    renderPage()
    expect(screen.getByText('Loading notifications…')).toBeInTheDocument()

    rejectRequest?.(new Error('offline'))

    expect(await screen.findByText('Notifications could not be loaded')).toBeInTheDocument()

    getNotificationsPageMock.mockResolvedValueOnce(page([]))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('You are all caught up')).toBeInTheDocument()
  })

  it('loads the next cursor page without duplicating an existing notification id', async () => {
    const first = notification({
      id: 10,
      type: 'creator_followed',
      actor: { id: 20, display_name: 'First Follower' },
      target: { creator_id: 7 },
    })
    const second = notification({
      id: 9,
      type: 'creator_followed',
      actor: { id: 21, display_name: 'Second Follower' },
      target: { creator_id: 7 },
    })
    getNotificationsPageMock
      .mockResolvedValueOnce(page([first], 'http://test/api/v1/notifications/?cursor=next-token'))
      .mockResolvedValueOnce(page([first, second]))
    getNotificationUnreadCountMock.mockResolvedValue({ unread_count: 2 })

    renderPage()

    expect(await screen.findByText(/First Follower/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Load more notifications' }))

    expect(await screen.findByText(/Second Follower/)).toBeInTheDocument()
    expect(getNotificationsPageMock).toHaveBeenNthCalledWith(2, 'next-token')
    expect(screen.getAllByText(/First Follower/)).toHaveLength(1)
  })

  it('marks an unread message notification read before navigating to its conversation', async () => {
    getNotificationsPageMock.mockResolvedValue(page([fiveNotifications[0]!]))
    getNotificationUnreadCountMock
      .mockResolvedValueOnce({ unread_count: 1 })
      .mockResolvedValue({ unread_count: 0 })

    renderPage()

    const row = await rowWithText('Sara sent you a message.')
    await userEvent.click(within(row).getByRole('button'))

    await waitFor(() => expect(markNotificationReadMock).toHaveBeenCalledWith(5))
    expect(await screen.findByText('Message target')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/messages/44')
  })

  it('keeps creator-followed informational while still allowing an unread row to be marked read', async () => {
    const followed = fiveNotifications[1]!
    getNotificationsPageMock.mockResolvedValueOnce(page([followed])).mockResolvedValue(
      page([
        {
          ...followed,
          is_read: true,
          read_at: '2026-11-22T09:00:00Z',
        },
      ]),
    )
    getNotificationUnreadCountMock
      .mockResolvedValueOnce({ unread_count: 1 })
      .mockResolvedValue({ unread_count: 0 })

    renderPage()

    const row = await rowWithText('Ali followed you.')
    await userEvent.click(within(row).getByRole('button'))

    await waitFor(() => expect(markNotificationReadMock).toHaveBeenCalledWith(4))
    expect(screen.getByTestId('location')).toHaveTextContent('/notifications')
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Notifications' })).toBeInTheDocument(),
    )
  })

  it.each([
    [fiveNotifications[2]!, '/ideas/33', 'Idea target', 'Mina commented on your Idea.'],
    [fiveNotifications[3]!, '/studio/ideas/22/edit', 'Studio target', 'Hidden Idea'],
    [fiveNotifications[4]!, '/ideas/21', 'Idea target', 'Restored Idea'],
  ])(
    'uses the safe existing destination for %s',
    async (item, expectedPath, targetText, rowText) => {
      getNotificationsPageMock.mockResolvedValue(page([item]))
      getNotificationUnreadCountMock.mockResolvedValue({ unread_count: 1 })

      renderPage()

      const row = await rowWithText(rowText)
      await userEvent.click(within(row).getByRole('button'))

      expect(await screen.findByText(targetText)).toBeInTheDocument()
      expect(screen.getByTestId('location')).toHaveTextContent(expectedPath)
    },
  )

  it('marks all unread notifications read and refreshes the shared badge', async () => {
    getNotificationsPageMock
      .mockResolvedValueOnce(page(fiveNotifications.slice(0, 2)))
      .mockResolvedValue(
        page(
          fiveNotifications.slice(0, 2).map((item) => ({
            ...item,
            is_read: true,
            read_at: '2026-11-22T09:00:00Z',
          })),
        ),
      )
    getNotificationUnreadCountMock
      .mockResolvedValueOnce({ unread_count: 2 })
      .mockResolvedValue({ unread_count: 0 })
    markAllNotificationsReadMock.mockResolvedValue({
      marked_read: 2,
      read_at: '2026-11-22T09:00:00Z',
    })

    renderPage()

    expect(await screen.findByRole('link', { name: 'Notifications, 2 unread' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Mark all as read' }))

    await waitFor(() => expect(markAllNotificationsReadMock).toHaveBeenCalledTimes(1))
    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeInTheDocument()
    expect(screen.queryByText('Unread')).not.toBeInTheDocument()
  })

  it('surfaces mark-one and mark-all failures without silently navigating', async () => {
    getNotificationsPageMock.mockResolvedValue(page([fiveNotifications[0]!]))
    getNotificationUnreadCountMock.mockResolvedValue({ unread_count: 1 })
    markNotificationReadMock.mockRejectedValueOnce(new Error('read failed'))
    markAllNotificationsReadMock.mockRejectedValueOnce(new Error('read-all failed'))

    renderPage()

    const row = await rowWithText('Sara sent you a message.')
    await userEvent.click(within(row).getByRole('button'))

    expect(
      await screen.findByText('This notification could not be marked as read.'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/notifications')

    await userEvent.click(screen.getByRole('button', { name: 'Mark all as read' }))
    expect(
      await screen.findByText('Notifications could not all be marked as read. Try again.'),
    ).toBeInTheDocument()
  })

  it('preserves Persian RTL while actor names and Idea titles use content direction', async () => {
    await changeUiLanguage('fa')
    getNotificationsPageMock.mockResolvedValue(
      page([
        notification({
          id: 20,
          type: 'message_received',
          actor: { id: 2, display_name: 'Sara' },
          target: { message_id: 1, conversation_id: 2 },
        }),
        notification({
          id: 19,
          type: 'idea_hidden',
          target: { idea_id: 5, title: 'English Idea Title' },
        }),
      ]),
    )
    getNotificationUnreadCountMock.mockResolvedValue({ unread_count: 2 })

    renderPage()

    expect(await screen.findByRole('heading', { name: 'اعلان‌ها' })).toBeInTheDocument()
    expect(document.documentElement.dir).toBe('rtl')
    expect(await screen.findByText('Sara')).toHaveAttribute('dir', 'auto')
    expect(await screen.findByText(/English Idea Title/)).toHaveAttribute('dir', 'auto')
  })
})
