import { isApiEnabled } from './env'

/**
 * Extended modules (investors, loans, dashboard P&L / balance sheet) are not in ERP §10.
 * When the real API is enabled, they default OFF and use localStorage only if explicitly turned on.
 * See docs/INTEGRATION-SCOPE.md and backend docs/INTEGRATION-SCOPE.md.
 */
function readExtendedFlag(): boolean | undefined {
  const v = import.meta.env.VITE_ENABLE_EXTENDED_MODULES
  if (v === 'true' || v === '1') return true
  if (v === 'false' || v === '0') return false
  return undefined
}

export function extendedModulesEnabled(): boolean {
  const explicit = readExtendedFlag()
  if (explicit !== undefined) return explicit
  return !isApiEnabled()
}

export function extendedReportsEnabled(): boolean {
  return extendedModulesEnabled()
}
