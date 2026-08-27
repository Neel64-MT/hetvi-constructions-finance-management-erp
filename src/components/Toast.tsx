import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, X, Info, AlertTriangle } from 'lucide-react'

type ToastKind = 'success' | 'error' | 'info' | 'warning'
interface ToastItem { id: number; kind: ToastKind; msg: string }

interface ToastCtx {
  toast: (msg: string, kind?: ToastKind) => void
}

const Ctx = createContext<ToastCtx | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const counter = useRef(0)
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const toast = useCallback((msg: string, kind: ToastKind = 'success') => {
    const id = ++counter.current
    if (dismissTimer.current) clearTimeout(dismissTimer.current)
    // Only one toast is visible. A newer message immediately replaces the old one.
    setItems([{ id, kind, msg }])
    dismissTimer.current = setTimeout(() => {
      setItems([])
      dismissTimer.current = null
    }, 3200)
  }, [])

  useEffect(() => () => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current)
  }, [])

  const value = useMemo<ToastCtx>(() => ({ toast }), [toast])

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toast-wrap">
        {items.map((t) => (
          <div key={t.id} className={`toast toast--${t.kind}`}>
            <span className="toast__icon">
              {t.kind === 'success' && <Check size={15} />}
              {t.kind === 'error' && <X size={15} />}
              {t.kind === 'info' && <Info size={15} />}
              {t.kind === 'warning' && <AlertTriangle size={15} />}
            </span>
            <span className="toast__msg">{t.msg}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

export function useToast(): ToastCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
