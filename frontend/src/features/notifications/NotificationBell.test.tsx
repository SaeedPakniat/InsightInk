import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { changeUiLanguage } from '../../i18n'
import { NotificationBell } from './NotificationBell'

const { getNotificationUnreadCountMock } = vi.hoisted(() => ({
  getNotificationUnreadCountMock: vi.fn(),
}))

vi.mock('../../api/notifications', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/notifications')>()
  return {
    ...original,
    getNotificationUnreadCount: getNotificationUnreadCountMock,
  }
})

function renderBell() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(async () => {
  vi.clearAllMocks()
  await changeUiLanguage('en')
})

afterEach(() => {
  cleanup()
})

describe('NotificationBell', () => {
  it('renders the authoritative unread count and notification route', async () => {
    getNotificationUnreadCountMock.mockResolvedValue({ unread_count: 3 })
    renderBell()

    const bell = await screen.findByRole('link', {
      name: 'Notifications, 3 unread',
    })
    expect(bell).toHaveAttribute('href', '/notifications')
    expect(bell).toHaveTextContent('3')
  })

  it('shows no visual badge when the backend unread count is zero', async () => {
    getNotificationUnreadCountMock.mockResolvedValue({ unread_count: 0 })
    const view = renderBell()

    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeInTheDocument()
    expect(view.container.querySelector('.notification-bell__badge')).not.toBeInTheDocument()
  })

  it('bounds large visible counts to 99+ while preserving the exact accessible count', async () => {
    getNotificationUnreadCountMock.mockResolvedValue({ unread_count: 143 })
    renderBell()

    const bell = await screen.findByRole('link', {
      name: 'Notifications, 143 unread',
    })
    expect(bell).toHaveTextContent('99+')
  })
})
