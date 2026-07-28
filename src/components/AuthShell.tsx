import type { ReactNode } from 'react'

export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="login-shell">
      <div className="login-hero">
        <div className="login-hero__copy">
          <h1 className="login-hero__title">Finance management, built for the field.</h1>
          <p className="login-hero__sub">
            Bank, cash and bill tracking across districts, sites, contractors and categories — replacing
            scattered Excel with one clickable system.
          </p>
        </div>
      </div>

      <div className="login-panel">{children}</div>
    </div>
  )
}
