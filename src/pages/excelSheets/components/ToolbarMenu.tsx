import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

interface Props {
  label: ReactNode
  title: string
  disabled?: boolean
  children: (close: () => void) => ReactNode
  className?: string
}

/** Small toolbar dropdown; closes on outside click and Escape. */
export default function ToolbarMenu({ label, title, disabled, children, className }: Props) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)

  // Fixed positioning keeps the popup visible when the toolbar scrolls horizontally (narrow screens).
  useLayoutEffect(() => {
    if (!open) {
      setPos(null)
      return
    }
    const btn = ref.current?.querySelector('button')
    const pop = popRef.current
    if (!btn || !pop) return
    const r = btn.getBoundingClientRect()
    setPos({ left: Math.max(4, Math.min(r.left, window.innerWidth - pop.offsetWidth - 8)), top: r.bottom + 4 })
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onScroll = (e: Event) => {
      if (!popRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onResize = () => setOpen(false)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [open])

  return (
    <div className={`xs-tmenu ${className ?? ''}`} ref={ref}>
      <button
        type="button"
        className={`xs-tbtn xs-tbtn--menu${open ? ' is-on' : ''}`}
        title={title}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        <ChevronDown size={12} aria-hidden />
      </button>
      {open && (
        <div
          ref={popRef}
          className="xs-tmenu__pop"
          role="menu"
          style={pos ?? { visibility: 'hidden', left: 0, top: 0 }}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}
