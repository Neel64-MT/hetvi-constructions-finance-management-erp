import { useEffect, useRef, useState } from 'react'

interface CountUpProps {
  value: number
  duration?: number
  decimals?: number
  /** format the (rounded) number for display; defaults to en-IN number */
  format?: (n: number) => string
  /** Change this to force the count-up animation to replay (e.g. after Refresh). */
  replayKey?: number | string
}

/** Animates from the previous value (0 on first mount / replay) up to `value`. */
export default function CountUp({
  value,
  duration = 900,
  decimals = 0,
  format,
  replayKey,
}: CountUpProps) {
  const [display, setDisplay] = useState(0)
  const fromRef = useRef(0)
  const replayRef = useRef(replayKey)

  useEffect(() => {
    const isReplay = replayKey !== replayRef.current
    replayRef.current = replayKey

    const from = isReplay ? 0 : fromRef.current
    const to = value

    // No animation for a zero target — show ₹0 straight away.
    if (to === 0) {
      fromRef.current = 0
      setDisplay(0)
      return
    }
    if (from === to) {
      setDisplay(to)
      return
    }

    // Snap to start so refresh/replay is visible even when the end value is unchanged.
    fromRef.current = from
    setDisplay(from)

    let raf = 0
    let start: number | null = null
    const tick = (t: number) => {
      if (start === null) start = t
      const p = Math.min(1, (t - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3) // easeOutCubic
      const next = from + (to - from) * eased
      setDisplay(next)
      if (p < 1) {
        raf = requestAnimationFrame(tick)
      } else {
        fromRef.current = to
        setDisplay(to)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration, replayKey])

  const factor = Math.pow(10, decimals)
  const shown = Math.round(display * factor) / factor
  return <>{format ? format(shown) : shown.toLocaleString('en-IN')}</>
}
