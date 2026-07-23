import { isApiEnabled } from '../config/env'

export type Permission =
  | 'auth:manage'
  | 'masters:read'
  | 'masters:write'
  | 'settings:read'
  | 'settings:write'
  | 'finance:read'
  | 'finance:write'
  | 'bills:read'
  | 'bills:write'
  | 'investments:read'
  | 'investments:write'
  | 'loans:read'
  | 'loans:write'
  | 'dashboard:read'
  | 'files:upload'
  | 'files:read'
  | 'export:execute'
  | 'import:execute'
  | 'notifications:read'
  | 'notifications:write'
  | 'audit:read'
  | 'activity:read'
  | 'search:read'
  | 'diagnostics:read'

export interface PermissionUser {
  permissions?: string[]
}

export function hasPermission(user: PermissionUser | null | undefined, perm: Permission): boolean {
  if (!isApiEnabled()) return true
  const perms = user?.permissions
  if (!perms || perms.length === 0) {
    if (import.meta.env.DEV) console.warn('[permissions] No permissions on user — allowing', perm)
    return true
  }
  return perms.includes(perm)
}

export function canReadMasters(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'masters:read')
}

export function canWriteMasters(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'masters:write')
}

export function canReadFinance(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'finance:read')
}

export function canWriteFinance(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'finance:write')
}

export function canReadBills(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'bills:read')
}

export function canWriteBills(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'bills:write')
}

export function canReadInvestments(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'investments:read')
}

export function canWriteInvestments(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'investments:write')
}

export function canReadLoans(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'loans:read')
}

export function canWriteLoans(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'loans:write')
}

export function canReadDashboard(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'dashboard:read')
}

export function canUploadFiles(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'files:upload')
}

export function canExport(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'export:execute')
}

export function canImport(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'import:execute')
}

export function canReadNotifications(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'notifications:read')
}

export function canReadAudit(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'audit:read')
}

export function canReadActivity(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'activity:read')
}

export function canSearch(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'search:read')
}

export function canReadDiagnostics(user: PermissionUser | null | undefined): boolean {
  return hasPermission(user, 'diagnostics:read')
}
