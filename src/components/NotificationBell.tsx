import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import * as notificationsApi from '../api/resources/notifications'
import type { NotificationDto } from '../api/commonTypes'
import { ApiError } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { canReadNotifications } from '../lib/permissions'
import { isApiEnabled } from '../config/env'
import { formatDate } from '../lib/format'
import { messageFromApi } from '../lib/apiErrors'
import { useToast } from './Toast'

const POLL_MS = 60_000

export default function NotificationBell() {
  const { user, logout } = useAuth()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<NotificationDto[]>([])
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(false)
  const [markingAll, setMarkingAll] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const enabled = isApiEnabled() && canReadNotifications(user)
  const logoutRef = useRef(logout)
  logoutRef.current = logout

  const refreshCount = useCallback(async () => {
    if (!enabled) return
    try {
      const { count } = await notificationsApi.getUnreadNotificationCount()
      setUnread(count)
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      if (e instanceof ApiError && e.status === 401) {
        await logoutRef.current()
        return
      }
      if (e instanceof ApiError && e.status === 403) return
      // Silent on poll failures
    }
  }, [enabled])

  const loadList = useCallback(async () => {
    if (!enabled) return
    setLoading(true)
    try {
      const [result, unreadResult] = await Promise.all([
        notificationsApi.listNotifications({ page: 1, limit: 15 }),
        notificationsApi.getUnreadNotificationCount(),
      ])
      setItems(result.items)
      setUnread(unreadResult.count)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await logoutRef.current()
        return
      }
      if (e instanceof ApiError && e.status === 403) return
      toast(messageFromApi(e, 'Could not load notifications'), 'error')
    } finally {
      setLoading(false)
    }
  }, [enabled, toast])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void (async () => {
      try {
        const { count } = await notificationsApi.getUnreadNotificationCount()
        if (!cancelled) setUnread(count)
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        if (cancelled) return
        if (e instanceof ApiError && e.status === 401) {
          await logoutRef.current()
          return
        }
        if (e instanceof ApiError && e.status === 403) return
      }
    })()
    const id = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      void refreshCount()
    }, POLL_MS)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [enabled, refreshCount])

  useEffect(() => {
    if (!open) return
    const onDoc = (ev: MouseEvent) => {
      if (!rootRef.current?.contains(ev.target as Node)) setOpen(false)
    }
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDoc)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!enabled) return null

  const markRead = async (n: NotificationDto) => {
    if (n.status === 'read' || n.readAt) return
    try {
      const updated = await notificationsApi.markNotificationRead(n.id)
      setItems((prev) => prev.map((x) => (x.id === n.id ? updated : x)))
      setUnread((c) => Math.max(0, c - 1))
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) await logout()
    }
  }

  const markAllRead = async () => {
    if (unread === 0 || markingAll) return
    setMarkingAll(true)
    try {
      await notificationsApi.markAllNotificationsRead()
      const readAt = new Date().toISOString()
      setItems((prev) =>
        prev.map((n) =>
          n.status === 'read' && n.readAt
            ? n
            : { ...n, status: 'read' as const, readAt: n.readAt ?? readAt },
        ),
      )
      setUnread(0)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await logout()
        return
      }
      toast(messageFromApi(e, 'Could not mark notifications as read'), 'error')
    } finally {
      setMarkingAll(false)
    }
  }

  const toggle = () => {
    setOpen((o) => {
      const next = !o
      if (next) void loadList()
      return next
    })
  }

  return (
    <div className="notif-bell" ref={rootRef} style={{ position: 'relative' }}>
      <button
        ref={buttonRef}
        type="button"
        className="icon-btn"
        aria-label="Notifications"
        aria-expanded={open}
        aria-haspopup="true"
        title="Notifications"
        onClick={toggle}
      >
        <Bell size={18} />
        {unread > 0 && (
          <span
            style={{
              position: 'absolute',
              top: 2,
              right: 2,
              minWidth: 16,
              height: 16,
              borderRadius: 8,
              background: 'var(--red)',
              color: '#fff',
              fontSize: 10,
              fontWeight: 700,
              display: 'grid',
              placeItems: 'center',
              padding: '0 4px',
            }}
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="notif-panel"
          role="region"
          aria-label="Notification list"
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 8px)',
            width: 340,
            maxHeight: 420,
            overflow: 'auto',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            boxShadow: '0 12px 32px rgba(0,0,0,.12)',
            zIndex: 50,
            padding: 8,
          }}
        >
          <div className="row row--between" style={{ padding: '6px 8px 10px', gap: 8 }}>
            <strong style={{ fontSize: 13.5 }}>Notifications</strong>
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              {loading && <span className="muted" style={{ fontSize: 12 }}>Loading…</span>}
              {unread > 0 && (
                <button
                  type="button"
                  className="btn btn--sm"
                  disabled={markingAll || loading}
                  onClick={() => void markAllRead()}
                  style={{ fontSize: 12, padding: '4px 8px' }}
                >
                  {markingAll ? 'Marking…' : 'Mark all as read'}
                </button>
              )}
            </div>
          </div>
          {items.length === 0 ? (
            <div className="muted" style={{ padding: 16, fontSize: 13, textAlign: 'center' }}>
              No notifications
            </div>
          ) : (
            items.map((n) => {
              const isUnread = n.status !== 'read' && !n.readAt
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => void markRead(n)}
                  style={{
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    border: 'none',
                    background: isUnread ? 'var(--surface-2)' : 'transparent',
                    borderRadius: 8,
                    padding: '10px 10px',
                    cursor: 'pointer',
                    marginBottom: 2,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: isUnread ? 650 : 500 }}>{n.title}</div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 2, lineHeight: 1.35 }}>
                    {n.body}
                  </div>
                  <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                    {formatDate(n.createdAt)}
                  </div>
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
