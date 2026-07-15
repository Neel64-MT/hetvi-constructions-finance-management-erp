import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { Check, X, Info } from 'lucide-react'

type ToastKind = 'success' | 'error' | 'info'
interface ToastItem { id: number; kind: ToastKind; msg: string }

interface ToastCtx {
  toast: (msg: string, kind?: ToastKind) => void
}

const Ctx = createContext<ToastCtx | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const counter = useRef(0)

  const toast = useCallback((msg: string, kind: ToastKind = 'success') => {
    const id = ++counter.current
    setItems((prev) => [...prev, { id, kind, msg }])
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 3200)
  }, [])

  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <div className="toast-wrap">
        {items.map((t) => (
          <div key={t.id} className={`toast toast--${t.kind}`}>
            <span className="toast__icon">
              {t.kind === 'success' && <Check size={15} />}
              {t.kind === 'error' && <X size={15} />}
              {t.kind === 'info' && <Info size={15} />}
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
