import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { useNotificationUnreadCount } from './notificationQueries'

export function NotificationBell() {
  const { i18n, t } = useTranslation()
  const unreadQuery = useNotificationUnreadCount()
  const unreadCount = unreadQuery.data?.unread_count ?? 0
  const formatter = new Intl.NumberFormat(i18n.language.startsWith('en') ? 'en' : 'fa')
  const visibleCount = unreadCount > 99 ? `${formatter.format(99)}+` : formatter.format(unreadCount)

  return (
    <Link
      className={`notification-bell${unreadCount > 0 ? ' notification-bell--unread' : ''}`}
      to="/notifications"
      aria-label={
        unreadCount > 0
          ? t('notifications.bellUnreadLabel', { count: formatter.format(unreadCount) })
          : t('notifications.bellLabel')
      }
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </svg>
      {unreadCount > 0 && (
        <span className="notification-bell__badge" aria-hidden="true">
          {visibleCount}
        </span>
      )}
    </Link>
  )
}
