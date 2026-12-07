import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@upstash/redis', () => ({ Redis: vi.fn() }))

const { getPrismaClient } = vi.hoisted(() => ({ getPrismaClient: vi.fn() }))
vi.mock('@/lib/server/prisma-client', () => ({
  getPrismaClient,
  getAdminAuthDriver: vi.fn(),
  getDataAccessDriver: vi.fn(),
}))

const { getGalleryRepository } = vi.hoisted(() => ({ getGalleryRepository: vi.fn() }))
vi.mock('@/lib/server/gallery-repository', () => ({
  getGalleryRepository,
  getGalleryRepositoryMode: vi.fn().mockResolvedValue('local'),
}))

const { verifyOwnerSessionToken } = vi.hoisted(() => ({ verifyOwnerSessionToken: vi.fn() }))
vi.mock('@/lib/server/owner-auth', () => ({ OWNER_COOKIE_NAME: 'snaprooms_owner_session', verifyOwnerSessionToken }))

vi.mock('@/lib/analytics/track-server', () => ({ trackServerEvent: vi.fn() }))

import { getEvent } from '@/lib/server/event-routes'

const OWNER_EMAIL = 'host@example.test'

const storedEvent = () => ({
  id: 'e1',
  slug: 'party',
  name: 'Party',
  ownerEmail: OWNER_EMAIL,
  ownerId: 'owner-1',
  managementTokenHash: 'hash',
  stripeCheckoutSessionId: 'cs_1',
  originalDownloadCheckoutSessionId: 'cs_2',
  pendingDigestPhotoCount: 3,
  lastPhotoDigestSentAt: new Date(0),
  photoThresholdNotifiedAt: null,
  retentionReminderT30SentAt: null,
  retentionReminderT7SentAt: null,
  retentionReminderT0SentAt: null,
  billingTier: 'free',
  originalDownloadUnlocked: false,
  photos: [],
  moments: [],
})

const makeRequest = (sessionCookie) => ({
  cookies: { get: (name) => (name === 'snaprooms_owner_session' && sessionCookie ? { value: sessionCookie } : undefined) },
})

beforeEach(() => {
  vi.clearAllMocks()
  getPrismaClient.mockResolvedValue(null)
  verifyOwnerSessionToken.mockResolvedValue(null)
  getGalleryRepository.mockResolvedValue({ getEventBySlug: vi.fn().mockResolvedValue(storedEvent()) })
})

describe('GET /api/events/:slug — public payload', () => {
  it('never exposes the organizer email, owner id or internal fields to a guest', async () => {
    const response = await getEvent('party', { request: makeRequest() })
    const raw = await response.text()
    const { event } = JSON.parse(raw)

    expect(raw).not.toContain(OWNER_EMAIL)
    for (const field of [
      'ownerEmail', 'ownerId', 'managementTokenHash', 'stripeCheckoutSessionId',
      'originalDownloadCheckoutSessionId', 'pendingDigestPhotoCount', 'lastPhotoDigestSentAt',
    ]) {
      expect(event).not.toHaveProperty(field)
    }
    expect(event.viewerIsOwner).toBe(false)
    expect(event.slug).toBe('party')
    expect(response.headers.get('cache-control')).toBe('private, no-store')
  })

  it('flags the viewer as owner only from a verified matching session', async () => {
    verifyOwnerSessionToken.mockResolvedValue('HOST@example.test')
    const response = await getEvent('party', { request: makeRequest('sig') })
    const raw = await response.text()
    expect(JSON.parse(raw).event.viewerIsOwner).toBe(true)
    expect(raw).not.toContain(OWNER_EMAIL)
  })

  it('does not flag a different signed-in owner', async () => {
    verifyOwnerSessionToken.mockResolvedValue('someone-else@example.test')
    const response = await getEvent('party', { request: makeRequest('sig') })
    expect((await response.json()).event.viewerIsOwner).toBe(false)
  })

  it('keeps owner identity for the admin-authenticated caller', async () => {
    const response = await getEvent('party', { includeHidden: true, includeOwnerFields: true })
    const { event } = await response.json()
    expect(event.ownerEmail).toBe(OWNER_EMAIL)
    expect(event).not.toHaveProperty('managementTokenHash')
  })
})
