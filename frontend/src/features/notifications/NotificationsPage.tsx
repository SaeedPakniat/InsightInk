import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { markAllNotificationsRead, markNotificationRead } from '../../api/notifications'
import type {
  AppNotification,
  CommentNotificationTarget,
  IdeaNotificationTarget,
  MessageNotificationTarget,
} from '../../api/types'
import { Button } from '../../components/ui/Button'
import {
  flattenNotifications,
  markAllNotificationsReadInCache,
  markNotificationReadInCache,
  NOTIFICATION_LIST_QUERY_KEY,
  NOTIFICATION_UNREAD_COUNT_QUERY_KEY,
  useNotifications,
  useNotificationUnreadCount,
} from './notificationQueries'

function notificationTargetPath(notification: AppNotification): string | null {
  if (!notification.target) return null

  if (notification.type === 'message_received') {
    const target = notification.target as MessageNotificationTarget
    return `/messages/${target.conversation_id}`
  }

  if (notification.type === 'comment_received') {
    const target = notification.target as CommentNotificationTarget
    return `/ideas/${target.idea_id}`
  }

  if (notification.type === 'idea_hidden') {
    const target = notification.target as IdeaNotificationTarget
    return `/studio/ideas/${target.idea_id}/edit`
  }

  if (notification.type === 'idea_restored') {
    const target = notification.target as IdeaNotificationTarget
    return `/ideas/${target.idea_id}`
  }

  return null
}

function NotificationText({ notification }: { notification: AppNotification }) {
  const { t } = useTranslation()
  const actor = notification.actor?.display_name || t('notifications.someone')

  if (notification.type === 'idea_hidden') {
    const title = (notification.target as IdeaNotificationTarget | null)?.title
    return (
      <>
        {title ? (
          <>
            {t('notifications.ideaPrefix')}{' '}
            <bdi className="notification-item__subject" dir="auto">
              “{title}”
            </bdi>{' '}
          </>
        ) : (
          <>{t('notifications.ideaGenericPrefix')} </>
        )}
        {t('notifications.ideaHiddenSuffix')}
      </>
    )
  }

  if (notification.type === 'idea_restored') {
    const title = (notification.target as IdeaNotificationTarget | null)?.title
    return (
      <>
        {title ? (
          <>
            {t('notifications.ideaPrefix')}{' '}
            <bdi className="notification-item__subject" dir="auto">
              “{title}”
            </bdi>{' '}
          </>
        ) : (
          <>{t('notifications.ideaGenericPrefix')} </>
        )}
        {t('notifications.ideaRestoredSuffix')}
      </>
    )
  }

  return (
    <>
      <bdi className="notification-item__actor" dir="auto">
        {actor}
      </bdi>{' '}
      {t(`notifications.type.${notification.type}`)}
    </>
  )
}

function formatNotificationTime(value: string, isEnglishUi: boolean) {
  return new Intl.DateTimeFormat(isEnglishUi ? 'en' : 'fa', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export function NotificationsPage() {
  const { i18n, t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [readErrorId, setReadErrorId] = useState<number | null>(null)
  const notificationsQuery = useNotifications()
  const unreadQuery = useNotificationUnreadCount()
  const notifications = notificationsQuery.data
    ? flattenNotifications(notificationsQuery.data.pages)
    : []
  const unreadCount = unreadQuery.data?.unread_count ?? 0
  const isEnglishUi = i18n.language.startsWith('en')

  const markReadMutation = useMutation({
    mutationFn: (notification: AppNotification) => markNotificationRead(notification.id),
    onSuccess: async (updated, original) => {
      setReadErrorId(null)
      markNotificationReadInCache(
        queryClient,
        updated.id,
        updated.read_at ?? new Date().toISOString(),
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: NOTIFICATION_LIST_QUERY_KEY }),
        queryClient.invalidateQueries({
          queryKey: NOTIFICATION_UNREAD_COUNT_QUERY_KEY,
        }),
      ])

      const targetPath = notificationTargetPath(original)
      if (targetPath) navigate(targetPath)
    },
    onError: (_error, notification) => {
      setReadErrorId(notification.id)
    },
  })

  const markAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: async (result) => {
      markAllNotificationsReadInCache(queryClient, result.read_at)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: NOTIFICATION_LIST_QUERY_KEY }),
        queryClient.invalidateQueries({
          queryKey: NOTIFICATION_UNREAD_COUNT_QUERY_KEY,
        }),
      ])
    },
  })

  const openNotification = (notification: AppNotification) => {
    const targetPath = notificationTargetPath(notification)

    if (notification.is_read) {
      if (targetPath) navigate(targetPath)
      return
    }

    if (!markReadMutation.isPending) {
      setReadErrorId(null)
      markReadMutation.mutate(notification)
    }
  }

  return (
    <section className="notifications-page" aria-labelledby="notifications-title">
      <div className="notifications-page__rail">
        <header className="notifications-page__header">
          <div>
            <p className="eyebrow">{t('notifications.eyebrow')}</p>
            <h1 id="notifications-title">{t('notifications.title')}</h1>
            <p>{t('notifications.body')}</p>
          </div>

          {unreadCount > 0 && (
            <Button
              variant="secondary"
              disabled={markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
            >
              {markAllMutation.isPending
                ? t('notifications.markingAll')
                : t('notifications.markAll')}
            </Button>
          )}
        </header>

        {unreadQuery.isError && (
          <div className="notifications-page__count-error" role="alert">
            <span>{t('notifications.countError')}</span>
            <button type="button" onClick={() => void unreadQuery.refetch()}>
              {t('common.retry')}
            </button>
          </div>
        )}

        {markAllMutation.isError && (
          <div className="notifications-page__mutation-error" role="alert">
            {t('notifications.markAllError')}
          </div>
        )}

        {notificationsQuery.isPending ? (
          <div className="notifications-page__state" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <span>{t('notifications.loading')}</span>
          </div>
        ) : notificationsQuery.isError ? (
          <div className="notifications-page__state" role="alert">
            <strong>{t('notifications.loadErrorTitle')}</strong>
            <p>{t('notifications.loadErrorBody')}</p>
            <Button variant="secondary" onClick={() => void notificationsQuery.refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="notifications-page__state notifications-page__state--empty">
            <span aria-hidden="true">◇</span>
            <strong>{t('notifications.emptyTitle')}</strong>
            <p>{t('notifications.emptyBody')}</p>
          </div>
        ) : (
          <>
            <ol className="notification-list" aria-label={t('notifications.listLabel')}>
              {notifications.map((notification) => {
                const targetPath = notificationTargetPath(notification)
                const actionable = !notification.is_read || Boolean(targetPath)
                const pending =
                  markReadMutation.isPending && markReadMutation.variables?.id === notification.id

                return (
                  <li
                    className={`notification-item${notification.is_read ? '' : ' notification-item--unread'}`}
                    key={notification.id}
                  >
                    {actionable ? (
                      <button
                        className="notification-item__button"
                        type="button"
                        disabled={pending}
                        onClick={() => openNotification(notification)}
                      >
                        <NotificationItemContent
                          notification={notification}
                          isEnglishUi={isEnglishUi}
                        />
                      </button>
                    ) : (
                      <div className="notification-item__button notification-item__button--static">
                        <NotificationItemContent
                          notification={notification}
                          isEnglishUi={isEnglishUi}
                        />
                      </div>
                    )}

                    {readErrorId === notification.id && (
                      <div className="notification-item__error" role="alert">
                        <span>{t('notifications.markReadError')}</span>
                        <button
                          type="button"
                          disabled={markReadMutation.isPending}
                          onClick={() => {
                            setReadErrorId(null)
                            markReadMutation.mutate(notification)
                          }}
                        >
                          {t('common.retry')}
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>

            {notificationsQuery.hasNextPage && (
              <div className="notifications-page__more">
                <Button
                  variant="ghost"
                  disabled={notificationsQuery.isFetchingNextPage}
                  onClick={() => void notificationsQuery.fetchNextPage()}
                >
                  {notificationsQuery.isFetchingNextPage
                    ? t('notifications.loadingMore')
                    : t('notifications.loadMore')}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function NotificationItemContent({
  notification,
  isEnglishUi,
}: {
  notification: AppNotification
  isEnglishUi: boolean
}) {
  const { t } = useTranslation()

  return (
    <>
      <span className="notification-item__marker" aria-hidden="true" />
      <span className="notification-item__content">
        <span className="notification-item__message">
          <NotificationText notification={notification} />
        </span>
        <span className="notification-item__meta">
          <time dateTime={notification.created_at}>
            {formatNotificationTime(notification.created_at, isEnglishUi)}
          </time>
          {!notification.is_read && (
            <span className="notification-item__unread-label">{t('notifications.unread')}</span>
          )}
        </span>
      </span>
    </>
  )
}
