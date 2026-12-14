import { NextResponse } from 'next/server'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { OWNER_COOKIE_NAME, verifyOwnerSessionToken } from '@/lib/server/owner-auth'
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/server/admin-auth'
import { resolveCanonicalOwner } from '@/lib/server/owner-resolution'
import { isBlobUrl, resolveBlobDownloadUrl } from '@/lib/server/storage/blob-stores'
import { checkRateLimit, getClientIp, hashIdentifier } from '@/lib/server/rate-limiter'
import { serializeProviderError } from '@/lib/server/safe-log'

// Authenticated access to originals and private-delivery files.
//
// The browser never receives the storage address of an original. Owner and
// admin views link here instead; after checking the session this answers
// with a redirect to a presigned URL that expires after a few minutes
// (private store) or, for objects uploaded before the private store existed,
// to their legacy public address.

const MEDIA_LIMIT = { max: 120, window: 60 * 1000 }

const noStoreHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
}

const errorResponse = (error, status) => NextResponse.json({ error }, { status, headers: noStoreHeaders })

// One answer for "missing" and "not yours", so the route is no oracle for ids.
const notFound = () => errorResponse('Not found', 404)

const isEventOwner = async (event, ownerEmail) => {
  if (!event || typeof ownerEmail !== 'string') return false
  const normalizedEmail = ownerEmail.toLowerCase().trim()
  if (event.ownerEmail?.toLowerCase() === normalizedEmail) return true
  const owner = await resolveCanonicalOwner(ownerEmail)
  return Boolean(owner && event.ownerId === owner.id)
}

const getSessions = async (request) => {
  const ownerToken = request.cookies.get(OWNER_COOKIE_NAME)?.value
  const adminToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value
  const [ownerEmail, admin] = await Promise.all([
    ownerToken ? verifyOwnerSessionToken(ownerToken) : null,
    adminToken ? verifyAdminSessionToken(adminToken) : null,
  ])
  return { ownerEmail: typeof ownerEmail === 'string' ? ownerEmail : null, isAdmin: Boolean(admin) }
}

const rateLimited = async (request, scope) => {
  const ip = hashIdentifier(getClientIp(request))
  const result = await checkRateLimit(`media:${scope}:ip:${ip}`, MEDIA_LIMIT.max, MEDIA_LIMIT.window)
  return result.limited || result.backendError
}

const redirectToStoredFile = async (request, storedUrl, context) => {
  if (typeof storedUrl !== 'string' || !storedUrl) return notFound()

  // Local-storage development fallback: files are served from /public.
  if (storedUrl.startsWith('/uploads/')) {
    return NextResponse.redirect(new URL(storedUrl, request.url), { status: 302, headers: noStoreHeaders })
  }

  if (!isBlobUrl(storedUrl)) return notFound()

  try {
    const target = await resolveBlobDownloadUrl(storedUrl)
    return NextResponse.redirect(target, { status: 302, headers: noStoreHeaders })
  } catch (error) {
    console.error(`[media] ${context}: unable to sign download URL`, serializeProviderError('blob', context, error))
    return errorResponse('File temporarily unavailable', 503)
  }
}

/** GET /api/media/photos/:photoId/original — event owner or admin. */
export async function getPhotoOriginal(request, photoId) {
  if (await rateLimited(request, 'photo')) return errorResponse('Too many requests', 429)

  const { ownerEmail, isAdmin } = await getSessions(request)
  if (!ownerEmail && !isAdmin) return errorResponse('Authentication required', 401)
  if (typeof photoId !== 'string' || !photoId) return notFound()

  const prisma = await getPrismaClient()
  if (!prisma) return errorResponse('Service temporarily unavailable', 503)

  const photo = await prisma.photo.findUnique({
    where: { id: photoId },
    select: { id: true, url: true, mediaType: true, event: { select: { ownerEmail: true, ownerId: true } } },
  })
  if (!photo || photo.mediaType === 'VIDEO') return notFound()
  if (!isAdmin && !(await isEventOwner(photo.event, ownerEmail))) return notFound()

  return redirectToStoredFile(request, photo.url, 'photo_original')
}

/** GET /api/media/private-assets/:assetId/download — event owner only. */
export async function getPrivateAssetDownload(request, assetId) {
  if (await rateLimited(request, 'asset')) return errorResponse('Too many requests', 429)

  const { ownerEmail } = await getSessions(request)
  if (!ownerEmail) return errorResponse('Owner authentication required', 401)
  if (typeof assetId !== 'string' || !assetId) return notFound()

  const prisma = await getPrismaClient()
  if (!prisma) return errorResponse('Service temporarily unavailable', 503)

  const asset = await prisma.privateAsset.findUnique({
    where: { id: assetId },
    select: { id: true, url: true, event: { select: { ownerEmail: true, ownerId: true } } },
  })
  if (!asset || !(await isEventOwner(asset.event, ownerEmail))) return notFound()

  return redirectToStoredFile(request, asset.url, 'private_asset_download')
}
