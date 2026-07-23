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
  const [loading, setLoading] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const enabled = isApiEnabled() && canReadNotifications(user)

  const load = useCallback(async () => {
    if (!enabled) return
    setLoading(true)
    try {
      const result = await notificationsApi.listNotifications({ page: 1, limit: 15 })
      setItems(result.items)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await logout()
        return
      }
      if (e instanceof ApiError && e.status === 403) return
      // Silent on poll failures; show on manual open
      if (open) toast(messageFromApi(e, 'Could not load notifications'), 'error')
    } finally {
      setLoading(false)
    }
  }, [enabled, logout, open, toast])

  useEffect(() => {
    if (!enabled) return
    void load()
    const id = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      void load()
    }, POLL_MS)
    return () => window.clearInterval(id)
  }, [enabled, load])

  useEffect(() => {
    if (!open) return
    const onDoc = (ev: MouseEvent) => {
      if (!rootRef.current?.contains(ev.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  if (!enabled) return null

  const unread = items.filter((n) => n.status !== 'read' && !n.readAt).length

  const markRead = async (n: NotificationDto) => {
    if (n.status === 'read' || n.readAt) return
    try {
      const updated = await notificationsApi.markNotificationRead(n.id)
      setItems((prev) => prev.map((x) => (x.id === n.id ? updated : x)))
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) await logout()
    }
  }

  return (
    <div className="notif-bell" ref={rootRef} style={{ position: 'relative' }}>
      <button
        type="button"
        className="icon-btn"
        aria-label="Notifications"
        title="Notifications"
        onClick={() => {
          setOpen((o) => !o)
          if (!open) void load()
        }}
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
          <div className="row row--between" style={{ padding: '6px 8px 10px' }}>
            <strong style={{ fontSize: 13.5 }}>Notifications</strong>
            {loading && <span className="muted" style={{ fontSize: 12 }}>Loading…</span>}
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
