/**
 * Private Blob store — read path (PR 1 of 3).
 *
 * - blob-stores: URL classification, per-URL credentials, private reads via
 *   the authenticated SDK, presigned download URLs that expire.
 * - media routes: owner/admin get a short-lived redirect, everyone else gets
 *   401/404 and never a storage address.
 * - owner/admin single-photo deletion receives the ORIGINAL url again (the
 *   guest-safe default had turned it into the derivative url, which the
 *   event-scoped delete guard rejects, leaving the original behind).
 * - private-delivery assets are sent to browsers without their storage url.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@vercel/blob', () => ({
  BlobNotFoundError: class BlobNotFoundError extends Error {},
  get: vi.fn(),
  del: vi.fn(),
  head: vi.fn(),
  issueSignedToken: vi.fn(),
  presignUrl: vi.fn(),
}))
vi.mock('@/lib/server/prisma-client', () => ({
  getPrismaClient: vi.fn(),
  getDataAccessDriver: vi.fn().mockReturnValue('prisma'),
}))
vi.mock('@/lib/server/owner-auth', () => ({
  OWNER_COOKIE_NAME: 'snaprooms_owner_session',
  verifyOwnerSessionToken: vi.fn(),
}))
vi.mock('@/lib/server/admin-auth', () => ({
  ADMIN_COOKIE_NAME: 'snaprooms_admin_session',
  verifyAdminSessionToken: vi.fn(),
}))
vi.mock('@/lib/server/owner-resolution', () => ({ resolveCanonicalOwner: vi.fn() }))
vi.mock('@/lib/server/rate-limiter', () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ limited: false }),
  getClientIp: vi.fn().mockReturnValue('203.0.113.7'),
  hashIdentifier: vi.fn((v) => `h:${v}`),
}))

import { get, del, issueSignedToken, presignUrl } from '@vercel/blob'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { verifyOwnerSessionToken } from '@/lib/server/owner-auth'
import { verifyAdminSessionToken } from '@/lib/server/admin-auth'
import { resolveCanonicalOwner } from '@/lib/server/owner-resolution'
import {
  PRESIGNED_DOWNLOAD_TTL_MS,
  PrivateBlobStoreUnavailableError,
  blobCommandOptionsForUrl,
  getBlobPathname,
  isBlobUrl,
  isPrivateBlobUrl,
  readBlobBuffer,
  resolveBlobDownloadUrl,
} from '@/lib/server/storage/blob-stores'
import { vercelBlobStorageDriver } from '@/lib/server/storage/vercel-blob-storage'
import { getPhotoOriginal, getPrivateAssetDownload } from '@/lib/server/media-routes'
import { toClientPrivateAsset } from '@/lib/server/repository-mappers'
import { prismaGalleryRepository } from '@/lib/server/prisma-gallery-repository'

const PUBLIC_URL = 'https://pub123.public.blob.vercel-storage.com/events/wedding-2026/abc-photo.jpg'
const PRIVATE_URL = 'https://priv456.private.blob.vercel-storage.com/events/wedding-2026/abc-photo.jpg'
const PRESIGNED = 'https://priv456.private.blob.vercel-storage.com/events/wedding-2026/abc-photo.jpg?vercel-blob-signature=x'
const ORIGINAL_ENV = { ...process.env }

const streamOf = (text) => new Response(text).body

function makeRequest({ owner, admin } = {}) {
  return {
    url: 'https://snaprooms.app/api/media/x',
    headers: { get: () => null },
    cookies: {
      get: (name) => {
        if (name === 'snaprooms_owner_session' && owner) return { value: 'owner-cookie' }
        if (name === 'snaprooms_admin_session' && admin) return { value: 'admin-cookie' }
        return undefined
      },
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.PRIVATE_BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_private_test'
  issueSignedToken.mockResolvedValue({ delegationToken: 'd', clientSigningToken: 'c', validUntil: 0 })
  presignUrl.mockResolvedValue({ presignedUrl: PRESIGNED })
  verifyOwnerSessionToken.mockResolvedValue(null)
  verifyAdminSessionToken.mockResolvedValue(false)
  resolveCanonicalOwner.mockResolvedValue(null)
})

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) delete process.env[key]
  }
  Object.assign(process.env, ORIGINAL_ENV)
})

describe('blob-stores — URL classification and credentials', () => {
  it('tells private-store URLs from public ones by host', () => {
    expect(isPrivateBlobUrl(PRIVATE_URL)).toBe(true)
    expect(isPrivateBlobUrl(PUBLIC_URL)).toBe(false)
    expect(isPrivateBlobUrl('http://priv456.private.blob.vercel-storage.com/a')).toBe(false)
    expect(isPrivateBlobUrl('https://evil.example.com/x.private.blob.vercel-storage.com')).toBe(false)
    expect(isBlobUrl(PUBLIC_URL)).toBe(true)
    expect(isBlobUrl('https://example.com/a.jpg')).toBe(false)
    expect(getBlobPathname(PRIVATE_URL)).toBe('events/wedding-2026/abc-photo.jpg')
  })

  it('uses the private token for private URLs and the SDK default for public ones', () => {
    expect(blobCommandOptionsForUrl(PRIVATE_URL)).toEqual({ token: 'vercel_blob_rw_private_test' })
    expect(blobCommandOptionsForUrl(PUBLIC_URL)).toEqual({})
  })

  it('fails closed when a private URL is used without a private store', () => {
    delete process.env.PRIVATE_BLOB_READ_WRITE_TOKEN
    expect(() => blobCommandOptionsForUrl(PRIVATE_URL)).toThrow(PrivateBlobStoreUnavailableError)
  })

  it('deleteStoredFile passes the private token for private originals', async () => {
    await vercelBlobStorageDriver.deleteStoredFile(PRIVATE_URL)
    expect(del).toHaveBeenCalledWith(PRIVATE_URL, { token: 'vercel_blob_rw_private_test' })
    await vercelBlobStorageDriver.deleteStoredFile(PUBLIC_URL)
    expect(del).toHaveBeenLastCalledWith(PUBLIC_URL, {})
  })
})

describe('blob-stores — reads and download URLs', () => {
  it('reads private objects through the authenticated SDK, never a bare fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    get.mockResolvedValue({ statusCode: 200, stream: streamOf('PRIVATE-BYTES'), blob: {} })

    const buffer = await readBlobBuffer(PRIVATE_URL)

    expect(buffer.toString()).toBe('PRIVATE-BYTES')
    expect(get).toHaveBeenCalledWith(PRIVATE_URL, { access: 'private', token: 'vercel_blob_rw_private_test', useCache: false })
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('throws when a private object is missing', async () => {
    get.mockResolvedValue(null)
    await expect(readBlobBuffer(PRIVATE_URL)).rejects.toThrow('404')
  })

  it('reads public objects with a plain fetch, as before', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('PUBLIC-BYTES'))
    const buffer = await readBlobBuffer(PUBLIC_URL)
    expect(buffer.toString()).toBe('PUBLIC-BYTES')
    expect(get).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('presigns private downloads for one pathname, GET only, expiring in 5 minutes', async () => {
    const now = 1_800_000_000_000
    const url = await resolveBlobDownloadUrl(PRIVATE_URL, { now })

    expect(url).toBe(PRESIGNED)
    expect(issueSignedToken).toHaveBeenCalledWith({
      token: 'vercel_blob_rw_private_test',
      pathname: 'events/wedding-2026/abc-photo.jpg',
      operations: ['get'],
      validUntil: now + PRESIGNED_DOWNLOAD_TTL_MS,
    })
    expect(presignUrl).toHaveBeenCalledWith(expect.anything(), {
      operation: 'get',
      pathname: 'events/wedding-2026/abc-photo.jpg',
      access: 'private',
      validUntil: now + PRESIGNED_DOWNLOAD_TTL_MS,
    })
    expect(PRESIGNED_DOWNLOAD_TTL_MS).toBe(5 * 60 * 1000)
  })

  it('returns legacy public URLs unchanged (no signing)', async () => {
    expect(await resolveBlobDownloadUrl(PUBLIC_URL)).toBe(PUBLIC_URL)
    expect(issueSignedToken).not.toHaveBeenCalled()
  })
})

describe('media routes — photo originals', () => {
  const photoRow = (overrides = {}) => ({
    id: 'photo-1',
    url: PRIVATE_URL,
    mediaType: 'IMAGE',
    event: { ownerEmail: 'owner@example.com', ownerId: 'owner-1' },
    ...overrides,
  })
  const prismaWith = (photo) => ({ photo: { findUnique: vi.fn().mockResolvedValue(photo) } })

  it('401 without any session, and touches nothing', async () => {
    const prisma = prismaWith(photoRow())
    getPrismaClient.mockResolvedValue(prisma)
    const response = await getPhotoOriginal(makeRequest(), 'photo-1')
    expect(response.status).toBe(401)
    expect(prisma.photo.findUnique).not.toHaveBeenCalled()
    expect(issueSignedToken).not.toHaveBeenCalled()
  })

  it('the event owner gets a no-store redirect to a presigned URL', async () => {
    getPrismaClient.mockResolvedValue(prismaWith(photoRow()))
    verifyOwnerSessionToken.mockResolvedValue('owner@example.com')

    const response = await getPhotoOriginal(makeRequest({ owner: true }), 'photo-1')

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(PRESIGNED)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(response.headers.get('referrer-policy')).toBe('no-referrer')
  })

  it('another owner gets 404, the same as a missing photo', async () => {
    getPrismaClient.mockResolvedValue(prismaWith(photoRow()))
    verifyOwnerSessionToken.mockResolvedValue('someone-else@example.com')
    resolveCanonicalOwner.mockResolvedValue({ id: 'owner-2' })

    const response = await getPhotoOriginal(makeRequest({ owner: true }), 'photo-1')

    expect(response.status).toBe(404)
    expect(issueSignedToken).not.toHaveBeenCalled()
  })

  it('an admin session is accepted for any event', async () => {
    getPrismaClient.mockResolvedValue(prismaWith(photoRow()))
    verifyAdminSessionToken.mockResolvedValue({ id: 'admin' })
    const response = await getPhotoOriginal(makeRequest({ admin: true }), 'photo-1')
    expect(response.status).toBe(302)
  })

  it('videos and unknown hosts are never redirected', async () => {
    verifyAdminSessionToken.mockResolvedValue({ id: 'admin' })
    getPrismaClient.mockResolvedValue(prismaWith(photoRow({ mediaType: 'VIDEO', url: 'mux://events/x/a' })))
    expect((await getPhotoOriginal(makeRequest({ admin: true }), 'photo-1')).status).toBe(404)
    getPrismaClient.mockResolvedValue(prismaWith(photoRow({ url: 'https://evil.example.com/a.jpg' })))
    expect((await getPhotoOriginal(makeRequest({ admin: true }), 'photo-1')).status).toBe(404)
  })

  it('legacy public originals redirect to their existing address', async () => {
    getPrismaClient.mockResolvedValue(prismaWith(photoRow({ url: PUBLIC_URL })))
    verifyOwnerSessionToken.mockResolvedValue('owner@example.com')
    const response = await getPhotoOriginal(makeRequest({ owner: true }), 'photo-1')
    expect(response.headers.get('location')).toBe(PUBLIC_URL)
  })
})

describe('media routes — private-delivery downloads', () => {
  const prismaWith = (asset) => ({ privateAsset: { findUnique: vi.fn().mockResolvedValue(asset) } })
  const assetRow = { id: 'asset-1', url: PRIVATE_URL, event: { ownerEmail: 'owner@example.com', ownerId: 'owner-1' } }

  it('only the event owner may download; admins are not enough', async () => {
    getPrismaClient.mockResolvedValue(prismaWith(assetRow))
    verifyAdminSessionToken.mockResolvedValue({ id: 'admin' })
    expect((await getPrivateAssetDownload(makeRequest({ admin: true }), 'asset-1')).status).toBe(401)

    verifyOwnerSessionToken.mockResolvedValue('owner@example.com')
    const response = await getPrivateAssetDownload(makeRequest({ owner: true }), 'asset-1')
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(PRESIGNED)
  })
})

describe('client DTOs never carry storage urls', () => {
  it('toClientPrivateAsset swaps url for the authenticated download route', () => {
    const dto = toClientPrivateAsset({ id: 'asset/1', url: PRIVATE_URL, originalName: 'album.zip' })
    expect(dto).not.toHaveProperty('url')
    expect(dto.downloadUrl).toBe('/api/media/private-assets/asset%2F1/download')
    expect(dto.originalName).toBe('album.zip')
  })
})

describe('single-photo deletion gets the original url back (regression)', () => {
  const raw = {
    id: 'photo-1',
    eventId: 'event-1',
    url: PUBLIC_URL,
    displayDerivativeStatus: 'READY',
    mediaType: 'IMAGE',
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  it('deletePhotoByOwner returns the stored original, not the derivative', async () => {
    getPrismaClient.mockResolvedValue({
      photo: { findUnique: vi.fn().mockResolvedValue(raw), delete: vi.fn(), findFirst: vi.fn().mockResolvedValue(null) },
      event: { findUnique: vi.fn().mockResolvedValue({ id: 'event-1', ownerEmail: 'owner@example.com', coverPhotoId: null }), update: vi.fn() },
    })
    const photo = await prismaGalleryRepository.deletePhotoByOwner('photo-1', 'owner@example.com')
    expect(photo.url).toBe(PUBLIC_URL)
  })

  it('getPhotoById and deletePhoto (admin path) return the stored original', async () => {
    getPrismaClient.mockResolvedValue({
      photo: { findUnique: vi.fn().mockResolvedValue(raw), delete: vi.fn(), findFirst: vi.fn().mockResolvedValue(null) },
      event: { findUnique: vi.fn().mockResolvedValue({ id: 'event-1', coverPhotoId: null }), update: vi.fn() },
    })
    expect((await prismaGalleryRepository.getPhotoById('photo-1')).url).toBe(PUBLIC_URL)
    expect((await prismaGalleryRepository.deletePhoto('photo-1')).url).toBe(PUBLIC_URL)
  })
})
