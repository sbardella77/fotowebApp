import { get, issueSignedToken, presignUrl } from '@vercel/blob'

/**
 * Two Vercel Blob stores, chosen per object:
 *
 * - PUBLIC store (BLOB_READ_WRITE_TOKEN): gallery display/download
 *   derivatives, event covers, and every object uploaded before originals
 *   moved to the private store.
 * - PRIVATE store (PRIVATE_BLOB_READ_WRITE_TOKEN): photo originals and
 *   private-delivery / photographer files. Objects there have no public URL;
 *   they are read server-side with the token, or handed out as presigned
 *   URLs that expire after a few minutes.
 *
 * A URL's host says which store holds it, so readers and deleters never need
 * to know when an object was uploaded.
 */

const PRIVATE_HOST_SUFFIX = '.private.blob.vercel-storage.com'
const BLOB_HOST_SUFFIX = '.blob.vercel-storage.com'

/** Lifetime of a presigned download URL handed to a browser. */
export const PRESIGNED_DOWNLOAD_TTL_MS = 5 * 60 * 1000

const parseHttpsUrl = (url) => {
  if (typeof url !== 'string' || !url.startsWith('https://')) return null
  try {
    return new URL(url)
  } catch {
    return null
  }
}

/** True for any Vercel Blob object URL (public or private store). */
export const isBlobUrl = (url) => {
  const parsed = parseHttpsUrl(url)
  return Boolean(parsed && parsed.hostname.endsWith(BLOB_HOST_SUFFIX))
}

/** True when the URL points at an object in a private Blob store. */
export const isPrivateBlobUrl = (url) => {
  const parsed = parseHttpsUrl(url)
  return Boolean(parsed && parsed.hostname.endsWith(PRIVATE_HOST_SUFFIX))
}

export const getPrivateBlobToken = () => process.env.PRIVATE_BLOB_READ_WRITE_TOKEN || null

/** True when a private store is connected to this deployment. */
export const isPrivateBlobStoreConfigured = () => Boolean(getPrivateBlobToken())

export class PrivateBlobStoreUnavailableError extends Error {
  constructor() {
    super('Private Blob store is not configured (PRIVATE_BLOB_READ_WRITE_TOKEN missing)')
    this.name = 'PrivateBlobStoreUnavailableError'
  }
}

const requirePrivateToken = () => {
  const token = getPrivateBlobToken()
  if (!token) throw new PrivateBlobStoreUnavailableError()
  return token
}

/**
 * Options for @vercel/blob commands (del, head, …) that target the object at
 * `url`: the private token for private-store URLs, the SDK default
 * (BLOB_READ_WRITE_TOKEN) otherwise.
 */
export const blobCommandOptionsForUrl = (url) => (isPrivateBlobUrl(url) ? { token: requirePrivateToken() } : {})

/** Object pathname inside its store (no leading slash). */
export const getBlobPathname = (url) => {
  const parsed = parseHttpsUrl(url)
  return parsed ? decodeURIComponent(parsed.pathname.replace(/^\/+/, '')) : null
}

/**
 * Read a Blob object into a Buffer. Private objects go through the
 * authenticated SDK `get`; public ones through a plain fetch, as before.
 */
export async function readBlobBuffer(url) {
  if (isPrivateBlobUrl(url)) {
    const result = await get(url, { access: 'private', token: requirePrivateToken(), useCache: false })
    if (!result || result.statusCode !== 200 || !result.stream) {
      throw new Error(`Failed to fetch private blob: ${result ? result.statusCode : 404}`)
    }
    return Buffer.from(await new Response(result.stream).arrayBuffer())
  }

  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) {
    throw new Error(`Failed to fetch photo: ${response.status} ${response.statusText}`)
  }
  return Buffer.from(await response.arrayBuffer())
}

/**
 * A URL the browser may follow to download the object at `url`.
 *
 * Private objects get a presigned GET URL valid for PRESIGNED_DOWNLOAD_TTL_MS
 * and scoped to that single pathname. Legacy public objects are returned as
 * they are (they are already reachable at that address); they disappear once
 * the migration to the private store has run.
 */
export async function resolveBlobDownloadUrl(url, { now = Date.now() } = {}) {
  if (!isPrivateBlobUrl(url)) return url

  const token = requirePrivateToken()
  const pathname = getBlobPathname(url)
  const validUntil = now + PRESIGNED_DOWNLOAD_TTL_MS
  const signed = await issueSignedToken({ token, pathname, operations: ['get'], validUntil })
  const { presignedUrl } = await presignUrl(signed, { operation: 'get', pathname, access: 'private', validUntil })
  return presignedUrl
}
