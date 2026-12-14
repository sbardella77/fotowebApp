import { BlobNotFoundError, del, head, list, put } from '@vercel/blob'
import {
  getBlobPathname,
  getPrivateBlobToken,
  isBlobUrl,
  isPrivateBlobUrl,
  readBlobBuffer,
} from '@/lib/server/storage/blob-stores'

/**
 * One-off migration of existing originals from the public Blob store to this
 * environment's private store (PR 3 of 3). Driven step by step from the admin
 * panel; every step is idempotent and safe to repeat.
 *
 *   inventory       read-only counts
 *   copy            copy N public originals to the private store under the
 *                   same pathname, check the size, then point the row at the
 *                   private URL (only if the row still has the old URL)
 *   delete-public   for rows already private, delete the public copy at the
 *                   same pathname, only when the private copy exists and has
 *                   the same size
 *   orphans         read-only list of public objects under events/ and
 *                   private-delivery/ that no row references (e.g. originals
 *                   of single photos deleted before the fix in #160)
 *   delete-orphans  delete those, older than 24 h, only with confirm: "DELETE"
 *
 * Gallery derivatives (derivatives/) and covers (covers/) are public by
 * design and never touched.
 */

export const MIGRATION_ACTIONS = ['inventory', 'copy', 'delete-public', 'orphans', 'delete-orphans']
export const MAX_BATCH = 50
const ORIGINAL_PREFIXES = ['events/', 'private-delivery/']
const ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000

export class MigrationError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.name = 'MigrationError'
    this.status = status
  }
}

const isPublicOriginalUrl = (url) =>
  isBlobUrl(url) && !isPrivateBlobUrl(url) && ORIGINAL_PREFIXES.some((p) => getBlobPathname(url)?.startsWith(p))

const defaultBlob = { del, head, list, put, readBlobBuffer }

const requirePrivateToken = () => {
  const token = getPrivateBlobToken()
  if (!token) throw new MigrationError('No private Blob store is connected to this environment', 409)
  return token
}

const clampLimit = (limit) => Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), MAX_BATCH)

/** Rows that hold originals: image Photos and PrivateAssets. */
async function loadOriginalRows(prisma) {
  const [photos, assets] = await Promise.all([
    prisma.photo.findMany({
      where: { mediaType: { not: 'VIDEO' }, url: { startsWith: 'https://' } },
      select: { id: true, url: true, mimeType: true },
      orderBy: { id: 'asc' },
    }),
    prisma.privateAsset.findMany({
      where: { url: { startsWith: 'https://' } },
      select: { id: true, url: true, mimeType: true },
      orderBy: { id: 'asc' },
    }),
  ])
  return [
    ...photos.map((r) => ({ ...r, model: 'photo' })),
    ...assets.map((r) => ({ ...r, model: 'privateAsset' })),
  ]
}

export async function inventory({ prisma }) {
  const rows = await loadOriginalRows(prisma)
  const count = (model, pred) => rows.filter((r) => r.model === model && pred(r.url)).length
  return {
    privateStoreConnected: Boolean(getPrivateBlobToken()),
    photos: { public: count('photo', isPublicOriginalUrl), private: count('photo', isPrivateBlobUrl) },
    privateAssets: { public: count('privateAsset', isPublicOriginalUrl), private: count('privateAsset', isPrivateBlobUrl) },
    remainingToCopy: rows.filter((r) => isPublicOriginalUrl(r.url)).length,
  }
}

export async function copyBatch({ prisma, limit, blob = defaultBlob }) {
  const token = requirePrivateToken()
  const batch = (await loadOriginalRows(prisma)).filter((r) => isPublicOriginalUrl(r.url)).slice(0, clampLimit(limit))
  const results = []

  for (const row of batch) {
    const pathname = getBlobPathname(row.url)
    try {
      const bytes = await blob.readBlobBuffer(row.url)
      const created = await blob.put(pathname, bytes, {
        access: 'private',
        token,
        contentType: row.mimeType || undefined,
        addRandomSuffix: false,
        allowOverwrite: true,
      })
      const check = await blob.head(created.url, { token })
      if (check.size !== bytes.length) {
        throw new Error(`size mismatch after copy (${check.size} != ${bytes.length})`)
      }
      const delegate = row.model === 'photo' ? prisma.photo : prisma.privateAsset
      const updated = await delegate.updateMany({ where: { id: row.id, url: row.url }, data: { url: created.url } })
      results.push({ model: row.model, id: row.id, ok: true, bytes: bytes.length, rowUpdated: updated.count === 1 })
    } catch (error) {
      results.push({ model: row.model, id: row.id, ok: false, error: String(error?.message || error).slice(0, 200) })
    }
  }

  const remaining = (await loadOriginalRows(prisma)).filter((r) => isPublicOriginalUrl(r.url)).length
  return { processed: results.length, failed: results.filter((r) => !r.ok).length, remaining, results }
}

export async function deletePublicBatch({ prisma, limit, cursor, blob = defaultBlob }) {
  const token = requirePrivateToken()
  const rows = (await loadOriginalRows(prisma))
    .filter((r) => isPrivateBlobUrl(r.url))
    .filter((r) => !cursor || `${r.model}:${r.id}` > cursor)
    .sort((a, b) => `${a.model}:${a.id}`.localeCompare(`${b.model}:${b.id}`))
  const batch = rows.slice(0, clampLimit(limit))
  const results = []

  for (const row of batch) {
    const pathname = getBlobPathname(row.url)
    try {
      let publicCopy
      try {
        publicCopy = await blob.head(pathname)
      } catch (error) {
        if (error instanceof BlobNotFoundError) {
          results.push({ model: row.model, id: row.id, ok: true, deleted: false, reason: 'no public copy' })
          continue
        }
        throw error
      }
      const privateCopy = await blob.head(row.url, { token })
      if (privateCopy.size !== publicCopy.size) {
        results.push({ model: row.model, id: row.id, ok: false, deleted: false, error: 'private copy size differs; public kept' })
        continue
      }
      await blob.del(publicCopy.url)
      results.push({ model: row.model, id: row.id, ok: true, deleted: true })
    } catch (error) {
      results.push({ model: row.model, id: row.id, ok: false, deleted: false, error: String(error?.message || error).slice(0, 200) })
    }
  }

  const last = batch[batch.length - 1]
  return {
    processed: results.length,
    deleted: results.filter((r) => r.deleted).length,
    failed: results.filter((r) => !r.ok).length,
    nextCursor: rows.length > batch.length && last ? `${last.model}:${last.id}` : null,
    results,
  }
}

async function listPublicOriginals(blob) {
  const objects = []
  for (const prefix of ORIGINAL_PREFIXES) {
    let cursor
    do {
      const page = await blob.list({ prefix, cursor, limit: 1000 })
      objects.push(...page.blobs)
      cursor = page.hasMore ? page.cursor : undefined
    } while (cursor)
  }
  return objects
}

async function findOrphans({ prisma, blob, now }) {
  const [rows, sessions, objects] = await Promise.all([
    loadOriginalRows(prisma),
    prisma.blobUploadSession.findMany({ select: { expectedPathname: true } }),
    listPublicOriginals(blob),
  ])
  // A public object is referenced if any row points at it, or at a private
  // copy under the same pathname not yet cleaned by delete-public.
  const referenced = new Set(rows.map((r) => getBlobPathname(r.url)))
  for (const s of sessions) referenced.add(s.expectedPathname)
  return objects.filter((o) => !referenced.has(o.pathname) && now - new Date(o.uploadedAt).getTime() > ORPHAN_MIN_AGE_MS)
}

export async function listOrphans({ prisma, blob = defaultBlob, now = Date.now() }) {
  const orphans = await findOrphans({ prisma, blob, now })
  return {
    count: orphans.length,
    totalBytes: orphans.reduce((sum, o) => sum + (o.size || 0), 0),
    sample: orphans.slice(0, 20).map((o) => ({ pathname: o.pathname, size: o.size, uploadedAt: o.uploadedAt })),
  }
}

export async function deleteOrphans({ prisma, limit, confirm, blob = defaultBlob, now = Date.now() }) {
  if (confirm !== 'DELETE') throw new MigrationError('delete-orphans requires confirm: "DELETE"')
  const orphans = (await findOrphans({ prisma, blob, now })).slice(0, clampLimit(limit))
  const results = []
  for (const o of orphans) {
    try {
      await blob.del(o.url)
      results.push({ pathname: o.pathname, ok: true })
    } catch (error) {
      results.push({ pathname: o.pathname, ok: false, error: String(error?.message || error).slice(0, 200) })
    }
  }
  return { deleted: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results }
}

export async function runMigrationAction({ prisma, action, limit, cursor, confirm, blob = defaultBlob }) {
  switch (action) {
    case 'inventory':
      return inventory({ prisma })
    case 'copy':
      return copyBatch({ prisma, limit, blob })
    case 'delete-public':
      return deletePublicBatch({ prisma, limit, cursor, blob })
    case 'orphans':
      return listOrphans({ prisma, blob })
    case 'delete-orphans':
      return deleteOrphans({ prisma, limit, confirm, blob })
    default:
      throw new MigrationError(`Unknown action; expected one of ${MIGRATION_ACTIONS.join(', ')}`)
  }
}
