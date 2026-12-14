/**
 * Private Blob store — uploads (PR 2 of 3).
 *
 * New originals (room photos, private delivery, photographer links) go to
 * THIS environment's private store when it has one. Production and Preview
 * each read only their own variable, so they can never share a store.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

vi.mock('@vercel/blob', () => {
  class BlobNotFoundError extends Error {}
  return { BlobNotFoundError, get: vi.fn(), del: vi.fn(), head: vi.fn(), issueSignedToken: vi.fn(), presignUrl: vi.fn() }
})

import { BlobNotFoundError, head } from '@vercel/blob'
import { getPrivateBlobToken, getUploadTarget, headUploadedBlob } from '@/lib/server/storage/blob-stores'
import { vercelBlobStorageDriver } from '@/lib/server/storage/vercel-blob-storage'

const ORIGINAL_ENV = { ...process.env }
const read = (rel) => readFileSync(resolve(import.meta.dirname, '..', rel), 'utf8')

beforeEach(() => {
  vi.clearAllMocks()
  delete process.env.PRIVATE_BLOB_READ_WRITE_TOKEN
  delete process.env.PRIVATE_BLOB_PREVIEW_READ_WRITE_TOKEN
  delete process.env.PRIVATE_BLOB_PREVEIW_READ_WRITE_TOKEN
  delete process.env.VERCEL_ENV
})

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) delete process.env[key]
  }
  Object.assign(process.env, ORIGINAL_ENV)
})

describe('each environment uses only its own private store', () => {
  it('production reads only PRIVATE_BLOB_READ_WRITE_TOKEN', () => {
    process.env.VERCEL_ENV = 'production'
    process.env.PRIVATE_BLOB_PREVIEW_READ_WRITE_TOKEN = 'preview-token'
    expect(getPrivateBlobToken()).toBeNull()
    process.env.PRIVATE_BLOB_READ_WRITE_TOKEN = 'prod-token'
    expect(getPrivateBlobToken()).toBe('prod-token')
  })

  it('preview reads only PRIVATE_BLOB_PREVIEW_READ_WRITE_TOKEN, never the production one', () => {
    process.env.VERCEL_ENV = 'preview'
    process.env.PRIVATE_BLOB_READ_WRITE_TOKEN = 'prod-token'
    expect(getPrivateBlobToken()).toBeNull()
    process.env.PRIVATE_BLOB_PREVIEW_READ_WRITE_TOKEN = 'preview-token'
    expect(getPrivateBlobToken()).toBe('preview-token')
  })

  it('preview accepts the connected PRIVATE_BLOB_PREVEIW_ spelling, the correct one first', () => {
    process.env.VERCEL_ENV = 'preview'
    process.env.PRIVATE_BLOB_PREVEIW_READ_WRITE_TOKEN = 'typo-token'
    expect(getPrivateBlobToken()).toBe('typo-token')
    process.env.PRIVATE_BLOB_PREVIEW_READ_WRITE_TOKEN = 'preview-token'
    expect(getPrivateBlobToken()).toBe('preview-token')
  })

  it('production never reads the preview spellings', () => {
    process.env.VERCEL_ENV = 'production'
    process.env.PRIVATE_BLOB_PREVEIW_READ_WRITE_TOKEN = 'typo-token'
    expect(getPrivateBlobToken()).toBeNull()
  })

  it('local development may use either, preview first', () => {
    process.env.PRIVATE_BLOB_READ_WRITE_TOKEN = 'prod-token'
    expect(getPrivateBlobToken()).toBe('prod-token')
    process.env.PRIVATE_BLOB_PREVIEW_READ_WRITE_TOKEN = 'preview-token'
    expect(getPrivateBlobToken()).toBe('preview-token')
  })
})

describe('upload target', () => {
  it('is the public store until a private store is connected', () => {
    process.env.VERCEL_ENV = 'production'
    expect(getUploadTarget()).toEqual({ access: 'public', token: undefined })
  })

  it('is the private store once connected', () => {
    process.env.VERCEL_ENV = 'production'
    process.env.PRIVATE_BLOB_READ_WRITE_TOKEN = 'prod-token'
    expect(getUploadTarget()).toEqual({ access: 'private', token: 'prod-token' })
  })

  it('the upload session descriptor tells the browser which access to use', async () => {
    process.env.VERCEL_ENV = 'production'
    process.env.PRIVATE_BLOB_READ_WRITE_TOKEN = 'prod-token'
    const descriptor = await vercelBlobStorageDriver.initUploadSession({
      sessionId: 's1',
      expectedPathname: 'events/wedding/abc.jpg',
      handleUploadUrl: '/api/uploads/blob',
    })
    expect(descriptor.access).toBe('private')
    expect(descriptor).not.toHaveProperty('token')
  })
})

describe('headUploadedBlob', () => {
  it('checks the private store first, with its token', async () => {
    process.env.VERCEL_ENV = 'production'
    process.env.PRIVATE_BLOB_READ_WRITE_TOKEN = 'prod-token'
    head.mockResolvedValueOnce({ url: 'https://x.private.blob.vercel-storage.com/events/w/a.jpg' })
    const result = await headUploadedBlob('events/w/a.jpg')
    expect(head).toHaveBeenCalledWith('events/w/a.jpg', { token: 'prod-token' })
    expect(result.url).toContain('.private.')
  })

  it('falls back to the public store for sessions started before the switch', async () => {
    process.env.VERCEL_ENV = 'production'
    process.env.PRIVATE_BLOB_READ_WRITE_TOKEN = 'prod-token'
    head.mockRejectedValueOnce(new BlobNotFoundError('missing'))
    head.mockResolvedValueOnce({ url: 'https://x.public.blob.vercel-storage.com/events/w/a.jpg' })
    const result = await headUploadedBlob('events/w/a.jpg')
    expect(head).toHaveBeenLastCalledWith('events/w/a.jpg')
    expect(result.url).toContain('.public.')
  })

  it('does not swallow errors other than not-found', async () => {
    process.env.VERCEL_ENV = 'production'
    process.env.PRIVATE_BLOB_READ_WRITE_TOKEN = 'prod-token'
    head.mockRejectedValueOnce(new Error('network down'))
    await expect(headUploadedBlob('events/w/a.jpg')).rejects.toThrow('network down')
    expect(head).toHaveBeenCalledTimes(1)
  })

  it('uses only the public store when no private store is connected', async () => {
    head.mockResolvedValueOnce({ url: 'https://x.public.blob.vercel-storage.com/events/w/a.jpg' })
    await headUploadedBlob('events/w/a.jpg')
    expect(head).toHaveBeenCalledWith('events/w/a.jpg')
  })
})

describe('wiring (static)', () => {
  it('all three browser upload calls take access from the session descriptor', () => {
    for (const file of ['components/room-page-client.jsx', 'app/dashboard/page.js', 'components/photographer-upload-page-client.jsx']) {
      const src = read(file)
      expect(src).toContain("access: session.access === 'private' ? 'private' : 'public',")
      expect(src).not.toContain("access: 'public',")
    }
  })

  it('every completion path checks the upload with headUploadedBlob', () => {
    for (const file of ['app/api/uploads/complete/route.js', 'lib/server/owner-routes.js', 'lib/server/photographer-upload-routes.js', 'app/api/cron/cleanup-blob-uploads/route.js']) {
      expect(read(file)).toContain('headBlob: (pathname) => headUploadedBlob(pathname)')
    }
  })

  it('the upload token is signed for the same store the browser uploads to', () => {
    const src = read('lib/server/blob-upload-token-route.js')
    expect(src).toContain('const { token: uploadStoreToken } = getUploadTarget()')
    expect(src).toContain('...(uploadStoreToken ? { token: uploadStoreToken } : {}),')
  })
})
