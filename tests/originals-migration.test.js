/**
 * Private originals migration (PR 3 of 3): copy → repoint → delete public,
 * plus orphan detection. Runs against an in-memory fake of both Blob stores
 * and the two Prisma models.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@vercel/blob', () => {
  class BlobNotFoundError extends Error {}
  return { BlobNotFoundError, del: vi.fn(), head: vi.fn(), list: vi.fn(), put: vi.fn(), get: vi.fn(), issueSignedToken: vi.fn(), presignUrl: vi.fn() }
})

import { BlobNotFoundError } from '@vercel/blob'
import {
  MigrationError,
  copyBatch,
  deleteOrphans,
  deletePublicBatch,
  inventory,
  listOrphans,
  runMigrationAction,
} from '@/lib/server/originals-migration'

const PUB = 'https://pub.public.blob.vercel-storage.com'
const PRIV = 'https://priv.private.blob.vercel-storage.com'
const ORIGINAL_ENV = { ...process.env }
const OLD = '2026-11-01T00:00:00Z'

function makeWorld() {
  const stores = { public: new Map(), private: new Map() }
  const storeOf = (urlOrPath, opts) => {
    if (urlOrPath.startsWith(PRIV) || opts?.token === 'priv-token') return 'private'
    return 'public'
  }
  const pathOf = (urlOrPath) => urlOrPath.replace(PUB + '/', '').replace(PRIV + '/', '')
  const base = { public: PUB, private: PRIV }

  const blob = {
    readBlobBuffer: vi.fn(async (url) => {
      const obj = stores[storeOf(url)].get(pathOf(url))
      if (!obj) throw new Error('404')
      return Buffer.from(obj.bytes)
    }),
    put: vi.fn(async (pathname, bytes, opts) => {
      stores[opts.access].set(pathname, { bytes: Buffer.from(bytes), uploadedAt: new Date().toISOString() })
      return { url: `${base[opts.access]}/${pathname}` }
    }),
    head: vi.fn(async (urlOrPath, opts) => {
      const store = storeOf(urlOrPath, opts)
      const obj = stores[store].get(pathOf(urlOrPath))
      if (!obj) throw new BlobNotFoundError('missing')
      return { url: `${base[store]}/${pathOf(urlOrPath)}`, size: obj.bytes.length }
    }),
    del: vi.fn(async (url) => {
      stores[storeOf(url)].delete(pathOf(url))
    }),
    list: vi.fn(async ({ prefix }) => ({
      blobs: [...stores.public.entries()]
        .filter(([p]) => p.startsWith(prefix))
        .map(([p, o]) => ({ pathname: p, url: `${PUB}/${p}`, size: o.bytes.length, uploadedAt: o.uploadedAt })),
      hasMore: false,
    })),
  }

  const tables = { photo: [], privateAsset: [], blobUploadSession: [] }
  const model = (name) => ({
    findMany: vi.fn(async ({ where } = {}) =>
      tables[name]
        .filter((r) => !where?.mediaType || r.mediaType !== 'VIDEO')
        .filter((r) => !where?.url?.startsWith || r.url.startsWith(where.url.startsWith))
        .map((r) => ({ ...r }))),
    updateMany: vi.fn(async ({ where, data }) => {
      const row = tables[name].find((r) => r.id === where.id && r.url === where.url)
      if (!row) return { count: 0 }
      Object.assign(row, data)
      return { count: 1 }
    }),
  })
  const prisma = { photo: model('photo'), privateAsset: model('privateAsset'), blobUploadSession: model('blobUploadSession') }

  const addPublic = (pathname, text, uploadedAt = OLD) => stores.public.set(pathname, { bytes: Buffer.from(text), uploadedAt })
  return { stores, tables, prisma, blob, addPublic }
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.PRIVATE_BLOB_READ_WRITE_TOKEN = 'priv-token'
  delete process.env.VERCEL_ENV
})

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) delete process.env[key]
  }
  Object.assign(process.env, ORIGINAL_ENV)
})

function seed(world) {
  world.addPublic('events/wedding/a.jpg', 'AAAA')
  world.addPublic('events/wedding/b.jpg', 'BBBBBB')
  world.addPublic('private-delivery/wedding/album.zip', 'ZIPZIPZIP')
  world.addPublic('derivatives/display-v1/p1.jpg', 'd')
  world.tables.photo.push(
    { id: 'p1', url: `${PUB}/events/wedding/a.jpg`, mimeType: 'image/jpeg', mediaType: 'IMAGE' },
    { id: 'p2', url: `${PUB}/events/wedding/b.jpg`, mimeType: 'image/jpeg', mediaType: 'IMAGE' },
    { id: 'v1', url: 'mux://events/wedding/asset', mimeType: 'video/mp4', mediaType: 'VIDEO' },
  )
  world.tables.privateAsset.push({ id: 'a1', url: `${PUB}/private-delivery/wedding/album.zip`, mimeType: 'application/zip' })
}

describe('inventory', () => {
  it('counts public and private originals, ignoring videos and derivatives', async () => {
    const world = makeWorld()
    seed(world)
    const result = await inventory({ prisma: world.prisma })
    expect(result).toEqual({
      privateStoreConnected: true,
      photos: { public: 2, private: 0 },
      privateAssets: { public: 1, private: 0 },
      remainingToCopy: 3,
    })
  })
})

describe('copy', () => {
  it('copies bytes under the same pathname, repoints rows, keeps the public copies', async () => {
    const world = makeWorld()
    seed(world)
    const result = await copyBatch({ prisma: world.prisma, limit: 10, blob: world.blob })

    expect(result).toMatchObject({ processed: 3, failed: 0, remaining: 0 })
    expect(world.tables.photo[0].url).toBe(`${PRIV}/events/wedding/a.jpg`)
    expect(world.tables.privateAsset[0].url).toBe(`${PRIV}/private-delivery/wedding/album.zip`)
    expect(world.stores.private.get('events/wedding/b.jpg').bytes.toString()).toBe('BBBBBB')
    expect(world.stores.public.has('events/wedding/a.jpg')).toBe(true)
    expect(world.tables.photo[2].url).toBe('mux://events/wedding/asset')
    expect(world.blob.put).toHaveBeenCalledWith('events/wedding/a.jpg', expect.anything(), expect.objectContaining({
      access: 'private', token: 'priv-token', addRandomSuffix: false, contentType: 'image/jpeg',
    }))
  })

  it('respects the batch limit and is idempotent when run again', async () => {
    const world = makeWorld()
    seed(world)
    const first = await copyBatch({ prisma: world.prisma, limit: 2, blob: world.blob })
    expect(first).toMatchObject({ processed: 2, remaining: 1 })
    const second = await copyBatch({ prisma: world.prisma, limit: 2, blob: world.blob })
    expect(second).toMatchObject({ processed: 1, remaining: 0 })
    const third = await copyBatch({ prisma: world.prisma, limit: 2, blob: world.blob })
    expect(third).toMatchObject({ processed: 0, remaining: 0 })
  })

  it('a failed copy leaves the row on its public URL and is reported', async () => {
    const world = makeWorld()
    seed(world)
    world.stores.public.delete('events/wedding/a.jpg')
    const result = await copyBatch({ prisma: world.prisma, limit: 10, blob: world.blob })
    expect(result.failed).toBe(1)
    expect(world.tables.photo[0].url).toBe(`${PUB}/events/wedding/a.jpg`)
    expect(result.results.find((r) => r.id === 'p1')).toMatchObject({ ok: false })
  })

  it('a size mismatch after the copy does not repoint the row', async () => {
    const world = makeWorld()
    seed(world)
    world.blob.head.mockResolvedValueOnce({ url: `${PRIV}/events/wedding/a.jpg`, size: 1 })
    const result = await copyBatch({ prisma: world.prisma, limit: 1, blob: world.blob })
    expect(result.results[0]).toMatchObject({ ok: false })
    expect(world.tables.photo[0].url).toBe(`${PUB}/events/wedding/a.jpg`)
  })

  it('refuses to run without a private store', async () => {
    delete process.env.PRIVATE_BLOB_READ_WRITE_TOKEN
    const world = makeWorld()
    await expect(copyBatch({ prisma: world.prisma, limit: 1, blob: world.blob })).rejects.toThrow(MigrationError)
  })
})

describe('delete-public', () => {
  it('deletes public copies only for rows already on the private store', async () => {
    const world = makeWorld()
    seed(world)
    await copyBatch({ prisma: world.prisma, limit: 1, blob: world.blob })
    const result = await deletePublicBatch({ prisma: world.prisma, limit: 10, blob: world.blob })

    expect(result).toMatchObject({ processed: 1, deleted: 1, failed: 0 })
    expect(world.stores.public.has('events/wedding/a.jpg')).toBe(false)
    expect(world.stores.public.has('events/wedding/b.jpg')).toBe(true)
    expect(world.stores.public.has('derivatives/display-v1/p1.jpg')).toBe(true)
  })

  it('keeps the public copy when the private copy is missing or differs in size', async () => {
    const world = makeWorld()
    seed(world)
    await copyBatch({ prisma: world.prisma, limit: 10, blob: world.blob })
    world.stores.private.get('events/wedding/a.jpg').bytes = Buffer.from('X')
    world.stores.private.delete('events/wedding/b.jpg')

    const result = await deletePublicBatch({ prisma: world.prisma, limit: 10, blob: world.blob })

    expect(world.stores.public.has('events/wedding/a.jpg')).toBe(true)
    expect(world.stores.public.has('events/wedding/b.jpg')).toBe(true)
    expect(world.stores.public.has('private-delivery/wedding/album.zip')).toBe(false)
    expect(result.failed).toBe(2)
  })

  it('pages with a cursor and is idempotent', async () => {
    const world = makeWorld()
    seed(world)
    await copyBatch({ prisma: world.prisma, limit: 10, blob: world.blob })
    const first = await deletePublicBatch({ prisma: world.prisma, limit: 2, blob: world.blob })
    expect(first.nextCursor).toBeTruthy()
    const second = await deletePublicBatch({ prisma: world.prisma, limit: 2, cursor: first.nextCursor, blob: world.blob })
    expect(second.nextCursor).toBeNull()
    expect(first.deleted + second.deleted).toBe(3)
    const again = await deletePublicBatch({ prisma: world.prisma, limit: 10, blob: world.blob })
    expect(again).toMatchObject({ deleted: 0, failed: 0 })
  })
})

describe('orphans', () => {
  it('finds unreferenced originals older than 24 h, never derivatives, rows or open sessions', async () => {
    const world = makeWorld()
    seed(world)
    world.addPublic('events/wedding/deleted-long-ago.jpg', 'ORPHAN')
    world.addPublic('events/wedding/just-uploaded.jpg', 'NEW', new Date().toISOString())
    world.addPublic('events/wedding/in-session.jpg', 'S')
    world.tables.blobUploadSession.push({ expectedPathname: 'events/wedding/in-session.jpg' })

    const result = await listOrphans({ prisma: world.prisma, blob: world.blob })

    expect(result.count).toBe(1)
    expect(result.sample[0].pathname).toBe('events/wedding/deleted-long-ago.jpg')
  })

  it('a migrated row still protects its public copy until delete-public', async () => {
    const world = makeWorld()
    seed(world)
    await copyBatch({ prisma: world.prisma, limit: 10, blob: world.blob })
    expect((await listOrphans({ prisma: world.prisma, blob: world.blob })).count).toBe(0)
  })

  it('delete-orphans requires confirm: "DELETE" and deletes only orphans', async () => {
    const world = makeWorld()
    seed(world)
    world.addPublic('events/wedding/deleted-long-ago.jpg', 'ORPHAN')
    await expect(deleteOrphans({ prisma: world.prisma, limit: 10, blob: world.blob })).rejects.toThrow(MigrationError)

    const result = await deleteOrphans({ prisma: world.prisma, limit: 10, confirm: 'DELETE', blob: world.blob })
    expect(result.deleted).toBe(1)
    expect(world.stores.public.has('events/wedding/deleted-long-ago.jpg')).toBe(false)
    expect(world.stores.public.has('events/wedding/a.jpg')).toBe(true)
  })
})

describe('runMigrationAction', () => {
  it('rejects unknown actions', async () => {
    const world = makeWorld()
    await expect(runMigrationAction({ prisma: world.prisma, action: 'drop-everything' })).rejects.toThrow(MigrationError)
  })
})

describe('admin endpoint wiring (static)', () => {
  it('requires an admin session with CSRF and the write rate limit before doing anything', async () => {
    const { readFileSync } = await import('fs')
    const { resolve } = await import('path')
    const src = readFileSync(resolve(import.meta.dirname, '..', 'lib/server/admin-routes.js'), 'utf8')
    const fn = src.slice(src.indexOf('const runOriginalsMigration'), src.indexOf('export {'))
    expect(fn.indexOf('requireAdminWithCsrf(request)')).toBeGreaterThan(-1)
    expect(fn.indexOf('requireAdminWithCsrf(request)')).toBeLessThan(fn.indexOf('runMigrationAction'))
    expect(fn).toContain('checkAdminRateLimit(request, ADMIN_LIMITS.write)')
  })
})
