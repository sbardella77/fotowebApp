import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// The management-token login fallback of POST /api/owner/session was retired
// on 2026-12-14. A request carrying only { email, token } must be refused
// without looking up events or owners and without setting a session cookie.

vi.mock('@/lib/server/gallery-repository', () => ({
  getGalleryRepository: vi.fn(),
  getGalleryRepositoryMode: vi.fn().mockResolvedValue('local'),
}))

vi.mock('@/lib/server/owner-resolution', () => ({
  resolveCanonicalOwner: vi.fn(),
}))

vi.mock('@/lib/server/prisma-client', () => ({
  getPrismaClient: vi.fn(),
}))

const OWNER_EMAIL = 'owner@example.com'
const EVENT_SLUG = 'wedding-2026'

const ORIGINAL_ENV = { ...process.env }

const restoreEnv = () => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key]
    }
  }
  Object.assign(process.env, ORIGINAL_ENV)
}

function makeRequest(body, { origin = 'https://snaprooms.app' } = {}) {
  return {
    method: 'POST',
    headers: { get: (name) => (name === 'origin' ? origin : null) },
    json: async () => body,
  }
}

describe('POST /api/owner/session — management-token login retired', () => {
  beforeEach(async () => {
    vi.resetModules()
    vi.clearAllMocks()
    restoreEnv()
    process.env.OWNER_SESSION_SECRET = 'test-owner-secret-'.repeat(3)
    process.env.NODE_ENV = 'test'
    process.env.ALLOWED_ORIGINS = 'https://snaprooms.app'

    const { getGalleryRepository } = await import('@/lib/server/gallery-repository')
    getGalleryRepository.mockResolvedValue({
      listEventsByOwnerEmail: vi.fn().mockResolvedValue([{ slug: EVENT_SLUG }]),
      getEventBySlug: vi.fn().mockResolvedValue({ slug: EVENT_SLUG, managementTokenHash: 'a'.repeat(64) }),
    })
    const { getPrismaClient } = await import('@/lib/server/prisma-client')
    getPrismaClient.mockResolvedValue(null)
  })

  afterEach(() => {
    restoreEnv()
  })

  it('refuses a token-only login with 400, sets no cookie and resolves no owner', async () => {
    const { resolveCanonicalOwner } = await import('@/lib/server/owner-resolution')
    const { getGalleryRepository } = await import('@/lib/server/gallery-repository')

    const { POST } = await import('./helpers/next-api-router')
    const response = await POST(
      makeRequest({ email: OWNER_EMAIL, token: 'f'.repeat(64) }),
      { params: { path: ['owner', 'session'] } },
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.authenticated).not.toBe(true)
    expect(body.error).toBe('Password is required')
    expect(response.headers.get('set-cookie')).toBeNull()
    expect(resolveCanonicalOwner).not.toHaveBeenCalled()
    expect(getGalleryRepository).not.toHaveBeenCalled()
  })
})
