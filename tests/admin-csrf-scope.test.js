import { describe, it, expect, vi, beforeEach } from 'vitest'

// Admin and owner sessions can coexist in one browser. /api/csrf used to
// return the owner token whenever an owner cookie was present, so every admin
// write from that browser failed with "Security check failed".

const ownerAuth = vi.hoisted(() => ({ verifyOwnerSessionToken: vi.fn() }))
const adminAuth = vi.hoisted(() => ({
  verifyAdminSessionToken: vi.fn(),
  verifyAdminPassword: vi.fn(),
  getAdminAuthStatus: vi.fn(async () => ({ configured: true })),
  createAdminSessionToken: vi.fn(async () => 'session-token'),
  getAdminCookieOptions: vi.fn(() => ({})),
  setupLocalAdminPassword: vi.fn(),
}))

vi.mock('@/lib/server/owner-auth', () => ({ OWNER_COOKIE_NAME: 'owner_session', ...ownerAuth }))
vi.mock('@/lib/server/admin-auth', () => ({ ADMIN_COOKIE_NAME: 'admin_session', ...adminAuth }))
vi.mock('@/lib/server/rate-limiter', () => ({
  checkRateLimit: vi.fn(async () => ({ limited: false })),
  getClientIp: () => '127.0.0.1',
  hashIdentifier: (v) => v,
  ADMIN_LIMITS: { login: { ip: { max: 10, window: 60 } }, write: {} },
}))

process.env.CSRF_SECRET = 'test-csrf-secret'
process.env.ALLOWED_ORIGINS = 'https://snaprooms.app'

const { GET: getCsrf } = await import('@/app/api/csrf/route')
const { verifyCsrfToken } = await import('@/lib/server/csrf')
const { csrfScopeForUrl } = await import('@/lib/client/csrf-fetch')
const { loginAdmin } = await import('@/lib/server/admin-routes')

const makeRequest = (url, { cookies = {}, body } = {}) => ({
  url,
  headers: new Headers({ origin: 'https://snaprooms.app' }),
  cookies: { get: (name) => (name in cookies ? { value: cookies[name] } : undefined) },
  json: async () => {
    if (body === undefined) throw new SyntaxError('Unexpected end of JSON input')
    return body
  },
})

beforeEach(() => {
  ownerAuth.verifyOwnerSessionToken.mockReset()
  adminAuth.verifyAdminSessionToken.mockReset()
  adminAuth.verifyAdminPassword.mockReset()
})

describe('/api/csrf scope', () => {
  const bothCookies = { owner_session: 'o', admin_session: 'a' }

  beforeEach(() => {
    ownerAuth.verifyOwnerSessionToken.mockResolvedValue('owner@example.com')
    adminAuth.verifyAdminSessionToken.mockResolvedValue({ id: 'admin-1' })
  })

  it('without scope keeps preferring the owner session', async () => {
    const res = await getCsrf(makeRequest('https://snaprooms.app/api/csrf', { cookies: bothCookies }))
    const { csrfToken } = await res.json()
    expect(verifyCsrfToken(csrfToken, 'owner@example.com')).toBe(true)
  })

  it('scope=admin returns the admin token even when an owner session exists', async () => {
    const res = await getCsrf(makeRequest('https://snaprooms.app/api/csrf?scope=admin', { cookies: bothCookies }))
    const { csrfToken } = await res.json()
    expect(verifyCsrfToken(csrfToken, 'admin:admin-1')).toBe(true)
    expect(verifyCsrfToken(csrfToken, 'owner@example.com')).toBe(false)
  })

  it('scope=admin never falls back to the owner token', async () => {
    const res = await getCsrf(makeRequest('https://snaprooms.app/api/csrf?scope=admin', { cookies: { owner_session: 'o' } }))
    expect(res.status).toBe(401)
  })

  it('without scope still serves admin-only browsers', async () => {
    const res = await getCsrf(makeRequest('https://snaprooms.app/api/csrf', { cookies: { admin_session: 'a' } }))
    const { csrfToken } = await res.json()
    expect(verifyCsrfToken(csrfToken, 'admin:admin-1')).toBe(true)
  })
})

describe('csrfScopeForUrl', () => {
  it('uses the admin scope only for /api/admin/*', () => {
    expect(csrfScopeForUrl('/api/admin/storage/originals-migration')).toBe('admin')
    expect(csrfScopeForUrl('https://snaprooms.app/api/admin/photos/1')).toBe('admin')
    expect(csrfScopeForUrl('/api/events/x')).toBe('default')
    expect(csrfScopeForUrl('/api/administrator')).toBe('default')
  })
})

describe('admin login input', () => {
  it('a too-short password is a 401, not an unhandled 500', async () => {
    const res = await loginAdmin(makeRequest('https://snaprooms.app/api/admin/login', { body: { password: 'abc' } }))
    expect(res.status).toBe(401)
    expect((await res.json()).error).toBe('Invalid admin password')
    expect(adminAuth.verifyAdminPassword).not.toHaveBeenCalled()
  })

  it('a malformed body is a 401', async () => {
    const res = await loginAdmin(makeRequest('https://snaprooms.app/api/admin/login'))
    expect(res.status).toBe(401)
  })

  it('a wrong password of valid length is still a 401', async () => {
    adminAuth.verifyAdminPassword.mockResolvedValue(false)
    const res = await loginAdmin(makeRequest('https://snaprooms.app/api/admin/login', { body: { password: 'wrong-password' } }))
    expect(res.status).toBe(401)
  })
})
