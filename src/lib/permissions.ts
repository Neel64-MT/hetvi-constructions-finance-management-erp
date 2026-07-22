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
