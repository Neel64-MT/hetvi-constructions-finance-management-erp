import { useEffect, useRef, useState } from 'react'

interface CountUpProps {
  value: number
  duration?: number
  decimals?: number
  /** format the (rounded) number for display; defaults to en-IN number */
  format?: (n: number) => string
}

/** Animates from the previous value (0 on first mount) up to `value`. */
export default function CountUp({ value, duration = 900, decimals = 0, format }: CountUpProps) {
  const [display, setDisplay] = useState(0)
  const fromRef = useRef(0)

  useEffect(() => {
    const from = fromRef.current
    const to = value
    // No animation for a zero value — show ₹0 straight away.
    if (to === 0) { fromRef.current = 0; setDisplay(0); return }
    if (from === to) { setDisplay(to); return }
    let raf = 0
    let start: number | null = null
    const tick = (t: number) => {
      if (start === null) start = t
      const p = Math.min(1, (t - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3) // easeOutCubic
      setDisplay(from + (to - from) * eased)
      if (p < 1) raf = requestAnimationFrame(tick)
      else { fromRef.current = to; setDisplay(to) }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])

  const factor = Math.pow(10, decimals)
  const shown = Math.round(display * factor) / factor
  return <>{format ? format(shown) : shown.toLocaleString('en-IN')}</>
}
