import { useEffect, useState, type ReactNode } from 'react'

function useCountUp(target: number, duration = 1400, delay = 200) {
  const [value, setValue] = useState(0)

  useEffect(() => {
    let frame = 0
    let startAt = 0
    const timeout = window.setTimeout(() => {
      startAt = performance.now()
      const tick = (now: number) => {
        const progress = Math.min(1, (now - startAt) / duration)
        // ease-out cubic
        const eased = 1 - (1 - progress) ** 3
        setValue(Math.round(target * eased))
        if (progress < 1) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }, delay)

    return () => {
      window.clearTimeout(timeout)
      cancelAnimationFrame(frame)
    }
  }, [target, duration, delay])

  return value
}

export default function AuthShell({ children }: { children: ReactNode }) {
  const districts = useCountUp(18, 1200, 150)
  const villages = useCountUp(8000, 1600, 250)

  return (
    <div className="login-shell">
      <div className="login-hero">
        <div className="login-hero__top" aria-hidden="true" />
        <div className="login-hero__copy">
          <h1 className="login-hero__title">Finance management, built for the field.</h1>
          <p className="login-hero__sub">
            Bank, cash and bill tracking across districts, sites, contractors and categories — replacing
            scattered Excel with one clickable system.
          </p>
        </div>
        <div className="login-hero__stats">
          <div className="login-hero__stat">
            <b>{districts}</b>
            <span>Districts</span>
          </div>
          <div className="login-hero__stat">
            <b>{villages.toLocaleString()}+</b>
            <span>Villages</span>
          </div>
        </div>
      </div>

      <div className="login-panel">{children}</div>
    </div>
  )
}
