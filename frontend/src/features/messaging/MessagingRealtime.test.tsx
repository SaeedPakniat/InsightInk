import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SESSION_QUERY_KEY } from '../auth/session'
import {
  SAVED_LIBRARY_QUERY_KEY,
  VIEWER_ENGAGEMENT_BATCH_QUERY_PREFIX,
  viewerEngagementKey,
} from '../engagement/viewerEngagement'
import {
  NOTIFICATION_LIST_QUERY_KEY,
  NOTIFICATION_UNREAD_COUNT_QUERY_KEY,
  NOTIFICATIONS_QUERY_KEY,
} from '../notifications/notificationQueries'
import { MessagingRealtimeProvider } from './MessagingRealtime'
import { useMessagingRealtimeStatus } from './messagingRealtimeContext'
import {
  CONVERSATIONS_QUERY_KEY,
  MESSAGING_QUERY_KEY,
  conversationMessagesQueryKey,
} from './messagingQueries'

class FakeSocket {
  readyState = 0
  onopen: ((event: Event) => unknown) | null = null
  onmessage: ((event: MessageEvent) => unknown) | null = null
  onerror: ((event: Event) => unknown) | null = null
  onclose: ((event: CloseEvent) => unknown) | null = null
  closeCalls: Array<{ code?: number; reason?: string }> = []

  close(code?: number, reason?: string) {
    this.closeCalls.push({ code, reason })
  }

  emitOpen() {
    this.readyState = 1
    this.onopen?.(new Event('open'))
  }

  emitMessage(payload: unknown) {
    this.onmessage?.(
      new MessageEvent('message', {
        data: JSON.stringify(payload),
      }),
    )
  }

  emitClose(code = 1006) {
    this.readyState = 3
    this.onclose?.({ code } as CloseEvent)
  }
}

function StatusProbe() {
  const { status } = useMessagingRealtimeStatus()
  return <span>{status}</span>
}

function renderRealtime({
  userId = 7,
  reconnectDelays = [10, 20] as const,
}: {
  userId?: number | null
  reconnectDelays?: readonly number[]
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const sockets: FakeSocket[] = []
  const factory = () => {
    const socket = new FakeSocket()
    sockets.push(socket)
    return socket as unknown as WebSocket
  }

  const view = render(
    <QueryClientProvider client={queryClient}>
      <MessagingRealtimeProvider
        userId={userId}
        enabled
        socketFactory={factory}
        reconnectDelays={reconnectDelays}
      >
        <StatusProbe />
      </MessagingRealtimeProvider>
    </QueryClientProvider>,
  )

  return { ...view, queryClient, sockets, factory, reconnectDelays }
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('MessagingRealtimeProvider', () => {
  it('invalidates authoritative REST queries for every backend messaging event', async () => {
    const { queryClient, sockets } = renderRealtime()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    await waitFor(() => expect(sockets).toHaveLength(1))
    act(() => sockets[0]?.emitOpen())
    expect(screen.getByText('connected')).toBeInTheDocument()

    invalidate.mockClear()
    act(() =>
      sockets[0]?.emitMessage({
        type: 'message.created',
        message: { conversation_id: 44 },
      }),
    )
    expect(invalidate).toHaveBeenCalledWith({ queryKey: CONVERSATIONS_QUERY_KEY })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: conversationMessagesQueryKey(44),
    })

    invalidate.mockClear()
    act(() =>
      sockets[0]?.emitMessage({
        type: 'conversation.created',
        conversation: { id: 45 },
      }),
    )
    expect(invalidate).toHaveBeenCalledWith({ queryKey: CONVERSATIONS_QUERY_KEY })

    invalidate.mockClear()
    act(() =>
      sockets[0]?.emitMessage({
        type: 'messages.read',
        conversation_id: 44,
      }),
    )
    expect(invalidate).toHaveBeenCalledWith({ queryKey: CONVERSATIONS_QUERY_KEY })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: conversationMessagesQueryKey(44),
    })

    invalidate.mockClear()
    act(() =>
      sockets[0]?.emitMessage({
        type: 'notification.created',
        notification_id: 91,
        notification_type: 'message_received',
      }),
    )
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: NOTIFICATION_LIST_QUERY_KEY,
    })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: NOTIFICATION_UNREAD_COUNT_QUERY_KEY,
    })

    invalidate.mockClear()
    act(() => sockets[0]?.emitMessage({ type: 'sync.required', reason: 'connected' }))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: MESSAGING_QUERY_KEY })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: NOTIFICATIONS_QUERY_KEY })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: SAVED_LIBRARY_QUERY_KEY })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: VIEWER_ENGAGEMENT_BATCH_QUERY_PREFIX,
    })
  })

  it('patches existing Save state immediately while preserving Spark and invalidating authoritative Save queries', async () => {
    const { queryClient, sockets } = renderRealtime()
    const targetKey = viewerEngagementKey(123)
    const otherKey = viewerEngagementKey(456)
    queryClient.setQueryData(targetKey, {
      idea_id: 123,
      sparked: true,
      saved: false,
    })
    queryClient.setQueryData(otherKey, {
      idea_id: 456,
      sparked: false,
      saved: true,
    })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    await waitFor(() => expect(sockets).toHaveLength(1))
    invalidate.mockClear()

    act(() =>
      sockets[0]?.emitMessage({
        type: 'library.save.changed',
        idea_id: 123,
        saved: true,
      }),
    )

    expect(queryClient.getQueryData(targetKey)).toEqual({
      idea_id: 123,
      sparked: true,
      saved: true,
    })
    expect(queryClient.getQueryData(otherKey)).toEqual({
      idea_id: 456,
      sparked: false,
      saved: true,
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: SAVED_LIBRARY_QUERY_KEY })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: VIEWER_ENGAGEMENT_BATCH_QUERY_PREFIX,
    })
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: MESSAGING_QUERY_KEY })
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: NOTIFICATIONS_QUERY_KEY })

    act(() =>
      sockets[0]?.emitMessage({
        type: 'library.save.changed',
        idea_id: 123,
        saved: false,
      }),
    )

    expect(queryClient.getQueryData(targetKey)).toEqual({
      idea_id: 123,
      sparked: true,
      saved: false,
    })
  })

  it('refetches active Library and engagement batch queries after a Save event', async () => {
    const { queryClient, sockets } = renderRealtime()
    let libraryFetches = 0
    let batchFetches = 0

    const libraryObserver = new QueryObserver(queryClient, {
      queryKey: SAVED_LIBRARY_QUERY_KEY,
      queryFn: async () => {
        libraryFetches += 1
        return []
      },
      staleTime: Infinity,
    })
    const batchKey = [...VIEWER_ENGAGEMENT_BATCH_QUERY_PREFIX, '123'] as const
    const batchObserver = new QueryObserver(queryClient, {
      queryKey: batchKey,
      queryFn: async () => {
        batchFetches += 1
        return { items: [{ idea_id: 123, sparked: true, saved: false }] }
      },
      staleTime: Infinity,
    })

    const unsubscribeLibrary = libraryObserver.subscribe(() => {})
    const unsubscribeBatch = batchObserver.subscribe(() => {})

    try {
      await waitFor(() => {
        expect(libraryFetches).toBe(1)
        expect(batchFetches).toBe(1)
        expect(sockets).toHaveLength(1)
      })

      act(() =>
        sockets[0]?.emitMessage({
          type: 'library.save.changed',
          idea_id: 123,
          saved: true,
        }),
      )

      await waitFor(() => {
        expect(libraryFetches).toBe(2)
        expect(batchFetches).toBe(2)
      })
    } finally {
      unsubscribeLibrary()
      unsubscribeBatch()
    }
  })

  it('does not synthesize unknown engagement state for a Save event', async () => {
    const { queryClient, sockets } = renderRealtime()
    const key = viewerEngagementKey(999)

    await waitFor(() => expect(sockets).toHaveLength(1))
    expect(queryClient.getQueryData(key)).toBeUndefined()

    act(() =>
      sockets[0]?.emitMessage({
        type: 'library.save.changed',
        idea_id: 999,
        saved: true,
      }),
    )

    expect(queryClient.getQueryData(key)).toBeUndefined()
  })

  it('uses notification.created only as an invalidation signal and does not synthesize rows', async () => {
    const { queryClient, sockets } = renderRealtime()
    queryClient.setQueryData(NOTIFICATION_LIST_QUERY_KEY, {
      pages: [
        {
          next: null,
          previous: null,
          results: [
            {
              id: 4,
              type: 'creator_followed',
              actor: { id: 2, display_name: 'Existing Follower' },
              target: { creator_id: 8 },
              created_at: '2026-11-22T08:00:00Z',
              read_at: null,
              is_read: false,
            },
          ],
        },
      ],
      pageParams: [null],
    })

    await waitFor(() => expect(sockets).toHaveLength(1))
    const before = queryClient.getQueryData(NOTIFICATION_LIST_QUERY_KEY)

    act(() =>
      sockets[0]?.emitMessage({
        type: 'notification.created',
        notification_id: 99,
        notification_type: 'comment_received',
      }),
    )

    expect(queryClient.getQueryData(NOTIFICATION_LIST_QUERY_KEY)).toEqual(before)
    expect(queryClient.getQueryState(NOTIFICATION_LIST_QUERY_KEY)?.isInvalidated).toBe(true)
  })

  it('reconnects with bounded backoff and refetches through sync.required after reconnect', async () => {
    vi.useFakeTimers()
    const { queryClient, sockets } = renderRealtime({ reconnectDelays: [10, 20] })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    expect(sockets).toHaveLength(1)
    act(() => sockets[0]?.emitClose())
    expect(screen.getByText('reconnecting')).toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(sockets).toHaveLength(2)

    act(() => sockets[1]?.emitClose())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(19)
    })
    expect(sockets).toHaveLength(2)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(sockets).toHaveLength(3)

    act(() => sockets[2]?.emitOpen())
    invalidate.mockClear()
    act(() => sockets[2]?.emitMessage({ type: 'sync.required', reason: 'connected' }))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: MESSAGING_QUERY_KEY })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: NOTIFICATIONS_QUERY_KEY })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: SAVED_LIBRARY_QUERY_KEY })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: VIEWER_ENGAGEMENT_BATCH_QUERY_PREFIX,
    })
  })

  it('stops reconnecting and closes the account socket when the session is removed', async () => {
    vi.useFakeTimers()
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    const sockets: FakeSocket[] = []
    const factory = () => {
      const socket = new FakeSocket()
      sockets.push(socket)
      return socket as unknown as WebSocket
    }
    const reconnectDelays = [10] as const

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <MessagingRealtimeProvider
          userId={7}
          enabled
          socketFactory={factory}
          reconnectDelays={reconnectDelays}
        >
          <StatusProbe />
        </MessagingRealtimeProvider>
      </QueryClientProvider>,
    )

    expect(sockets).toHaveLength(1)
    act(() => sockets[0]?.emitClose())
    rerender(
      <QueryClientProvider client={queryClient}>
        <MessagingRealtimeProvider
          userId={null}
          enabled
          socketFactory={factory}
          reconnectDelays={reconnectDelays}
        >
          <StatusProbe />
        </MessagingRealtimeProvider>
      </QueryClientProvider>,
    )

    expect(screen.getByText('disconnected')).toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100)
    })
    expect(sockets).toHaveLength(1)
  })

  it('treats a 4401 close as session loss instead of reconnecting aggressively', async () => {
    vi.useFakeTimers()
    const { queryClient, sockets } = renderRealtime({ reconnectDelays: [10] })
    queryClient.setQueryData(SESSION_QUERY_KEY, { id: 7 })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    act(() => sockets[0]?.emitClose(4401))
    expect(screen.getByText('disconnected')).toBeInTheDocument()
    expect(queryClient.getQueryData(SESSION_QUERY_KEY)).toBeNull()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: SESSION_QUERY_KEY })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100)
    })
    expect(sockets).toHaveLength(1)
  })
})
