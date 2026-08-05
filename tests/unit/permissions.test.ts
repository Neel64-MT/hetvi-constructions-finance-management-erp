import { describe, expect, it, vi } from 'vitest'

vi.mock('../../src/config/env', () => ({
  isApiEnabled: vi.fn(() => true),
  getApiBaseUrl: vi.fn(() => 'http://localhost:3000/api/v1'),
}))

import { isApiEnabled } from '../../src/config/env'
import { hasPermission } from '../../src/lib/permissions'

describe('hasPermission', () => {
  it('allows all when API is disabled (offline demo)', () => {
    vi.mocked(isApiEnabled).mockReturnValue(false)
    expect(hasPermission(null, 'auth:manage')).toBe(true)
    expect(hasPermission({ permissions: [] }, 'bills:read')).toBe(true)
  })

  it('fails closed when API mode and permissions missing', () => {
    vi.mocked(isApiEnabled).mockReturnValue(true)
    expect(hasPermission(null, 'auth:manage')).toBe(false)
    expect(hasPermission({}, 'auth:manage')).toBe(false)
    expect(hasPermission({ permissions: [] }, 'auth:manage')).toBe(false)
  })

  it('allows only listed permissions in API mode', () => {
    vi.mocked(isApiEnabled).mockReturnValue(true)
    const user = { permissions: ['bills:read', 'finance:read'] }
    expect(hasPermission(user, 'bills:read')).toBe(true)
    expect(hasPermission(user, 'auth:manage')).toBe(false)
  })
})
