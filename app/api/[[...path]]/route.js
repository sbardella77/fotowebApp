import { randomUUID } from 'crypto'
import { head } from '@vercel/blob'
import { hashPhotographerUploadToken } from '@/lib/server/photographer-token'
import { NextResponse } from 'next/server'
import { blobUploadSessionCompleteSchema, privateDeliveryLocalUploadCompleteSchema, privateDeliveryUploadInitSchema } from '@/lib/server/schemas'
import { getGalleryRepository } from '@/lib/server/gallery-repository'
import { checkRateLimit, getClientIp, hashIdentifier, RATE_LIMITS } from '@/lib/server/rate-limiter'
import { UploadTokenMismatchError } from '@/lib/server/storage/local-storage'
import { trackServerEvent } from '@/lib/analytics/track-server'
import { EVENT_PHOTOGRAPHER_UPLOAD_STARTED, EVENT_PHOTOGRAPHER_UPLOAD_COMPLETED } from '@/lib/analytics/events'
import { BlobUploadKind } from '@prisma/client'
import { createServerBoundBlobUploadInit } from '@/lib/server/blob-upload-init'
import { BlobUploadCompletionError, completePrivateAssetBlobUpload } from '@/lib/server/blob-upload-completion'
import { handleBlobUploadTokenRequest } from '@/lib/server/blob-upload-token-route'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { deleteStoredFile, getStorageDriver, localStorageDriver } from '@/lib/server/storage'
import { checkPrivateDeliveryEntitlement } from '@/lib/server/entitlements'
import { getEffectiveEventAccessState } from '@/lib/server/event-access'
import { routeRoot } from '@/lib/server/event-routes'

export const runtime = 'nodejs'
// Event deletion can walk the authoritative (uncapped) source inventory
// sequentially — Production's largest observed event has 186 photos plus
// private assets and derivatives — so the default duration is too tight.
// 60s matches the ceiling already proven by app/api/download/gallery/route.js.
export const maxDuration = 60

const json = (payload, status = 200) => {
  const response = NextResponse.json(payload, { status })
  response.headers.set('Access-Control-Allow-Origin', process.env.CORS_ORIGINS || '*')
  response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
  response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  return response
}

const formatZodError = (error) => {
  return error.issues?.map((issue) => issue.message).join(', ') || 'Invalid request payload'
}

const isDatabaseUnavailableError = (error) => {
  return error?.code === 'P1001' || error?.code === 'P1002' || error?.code === 'P1008'
}

const getSafeDbErrorMessage = (error, route) => {
  if (isDatabaseUnavailableError(error)) {
    const isLoginRoute = route === '/owner/login' || route === '/owner/session'
    return isLoginRoute
      ? 'Login temporarily unavailable. Please try again shortly.'
      : 'Service temporarily unavailable'
  }
  return 'Internal server error'
}

const logDbError = (error, route, startTime) => {
  const durationMs = startTime ? Date.now() - startTime : null
  const safeMessage = error?.message
    ? String(error.message).replace(/\b\w+:\/\/[^\s]+/g, '[REDACTED]').substring(0, 200)
    : 'unknown'
  console.error(
    `[db-unavailable] route=${route} code=${error?.code || 'unknown'} name=${error?.name || 'unknown'} durationMs=${durationMs ?? 'unknown'} message=${safeMessage}`
  )
}

const getSegments = (params) => params?.path || []









const getPhotographerLinkFromToken = async (token) => {
  if (!token) return null
  const repository = await getGalleryRepository()
  const tokenHash = hashPhotographerUploadToken(token)
  return repository.getPhotographerLinkByTokenHash(tokenHash)
}

















const getPhotographerUploadEvent = async (request, token) => {
  const resolved = await getPhotographerLinkFromToken(token)
  if (!resolved) {
    return json({ error: 'Invalid or expired link' }, 403)
  }
  const { event } = resolved

  const prisma = await getPrismaClient()
  if (prisma) {
    const access = await getEffectiveEventAccessState(prisma, event)
    if (!access.hasPrivateDelivery) {
      return json({ error: 'Private delivery is not available for this room' }, 403)
    }
  }

  return json({ event: { id: event.id, name: event.name, slug: event.slug } })
}

const initPhotographerUpload = async (request, token) => {
  // The raw token is attacker-controlled until
  // getPhotographerLinkFromToken() validates it below (a DB lookup) — so
  // a broad, hashed-IP guard must run BEFORE both the token-hash bucket
  // and that lookup, bounding arbitrary-token cardinality pre-DB.
  const clientIp = getClientIp(request)
  const broadInitLimit = await checkRateLimit(
    `photographer-init-broad:ip:${hashIdentifier(clientIp)}`,
    RATE_LIMITS.photographerInitBroad.ip.max,
    RATE_LIMITS.photographerInitBroad.ip.window,
  )
  if (broadInitLimit.limited) {
    return json({ error: 'Too many upload attempts. Please try again later.' }, 429)
  }

  const photographerTokenHash = hashPhotographerUploadToken(token)
  const initLimit = await checkRateLimit(
    `photographer-init:token:${photographerTokenHash}`,
    RATE_LIMITS.photographerInit.token.max,
    RATE_LIMITS.photographerInit.token.window,
  )
  if (initLimit.limited) {
    return json({ error: 'Too many upload attempts. Please try again later.' }, 429)
  }

  const resolved = await getPhotographerLinkFromToken(token)
  if (!resolved) {
    return json({ error: 'Invalid or expired link' }, 403)
  }
  const { event } = resolved

  const payload = privateDeliveryUploadInitSchema.parse(await request.json())
  if (payload.eventSlug !== event.slug) {
    return json({ error: 'Room slug mismatch' }, 400)
  }

  const prisma = await getPrismaClient()
  if (prisma) {
    const access = await getEffectiveEventAccessState(prisma, event)
    if (!access.hasPrivateDelivery) {
      return json({ error: 'Private delivery is not available for this room' }, 403)
    }
  }

  const storageDriver = getStorageDriver()
  let session

  if (storageDriver.mode === 'vercel-blob') {
    if (!prisma) {
      return json(
        { error: 'Database is required for secure Blob uploads' },
        503,
      )
    }

    session = await createServerBoundBlobUploadInit({
      prisma,
      storageDriver,
      event,
      payload,
      uploadKind: BlobUploadKind.PHOTOGRAPHER_UPLOAD,
      handleUploadUrl: '/api/uploads/blob',
    })
  } else {
    session = await storageDriver.initUploadSession({ ...payload, directory: 'private-delivery' })
  }

  trackServerEvent(
    EVENT_PHOTOGRAPHER_UPLOAD_STARTED,
    { room_slug: event.slug, file_size: payload.fileSize },
    { distinctId: `room:${event.slug}`, personProfile: false }
  )

  return json({ session }, 201)
}

const issuePhotographerBlobToken = async (request) => {
  return handleBlobUploadTokenRequest(request)
}

const completePhotographerUpload = async (request, token) => {
  // Same pre-auth cardinality guard as initPhotographerUpload — its own
  // separate 1000/IP category so a normal one-init-plus-one-complete
  // upload never double-charges against a single combined ceiling.
  const clientIp = getClientIp(request)
  const broadCompleteLimit = await checkRateLimit(
    `photographer-complete-broad:ip:${hashIdentifier(clientIp)}`,
    RATE_LIMITS.photographerCompleteBroad.ip.max,
    RATE_LIMITS.photographerCompleteBroad.ip.window,
  )
  if (broadCompleteLimit.limited) {
    return json({ error: 'Too many upload completions. Please try again later.' }, 429)
  }

  const photographerTokenHash = hashPhotographerUploadToken(token)
  const completeLimit = await checkRateLimit(
    `photographer-complete:token:${photographerTokenHash}`,
    RATE_LIMITS.photographerComplete.token.max,
    RATE_LIMITS.photographerComplete.token.window,
  )
  if (completeLimit.limited) {
    return json({ error: 'Too many upload completions. Please try again later.' }, 429)
  }

  const resolved = await getPhotographerLinkFromToken(token)
  if (!resolved) {
    return json({ error: 'Invalid or expired link' }, 403)
  }
  const { event, link } = resolved

  const body = await request.json()
  const repository = await getGalleryRepository()
  const prisma = await getPrismaClient()

  const storageDriver = getStorageDriver()

  if (storageDriver.mode === 'vercel-blob') {
    // Entitlement is enforced exclusively by completePrivateAssetBlobUpload's
    // transaction below (checkPrivateDeliveryEntitlement), which also runs
    // safeCleanup() on a newly-uploaded blob when entitlement was revoked
    // between init and complete — a route-level pre-check here would only
    // duplicate that logic while bypassing its compensating cleanup.
    // ── Server-bound Vercel Blob path ───────────────────────────────────────
    let payload
    try {
      payload = blobUploadSessionCompleteSchema.parse(body)
    } catch {
      return json({ error: 'Invalid request body' }, 400)
    }

    if (
      !prisma ||
      typeof prisma.blobUploadSession !== 'object' ||
      prisma.blobUploadSession === null
    ) {
      return json({ error: 'Upload service is temporarily unavailable.', code: 'database_unavailable' }, 503)
    }

    let result
    try {
      result = await completePrivateAssetBlobUpload({
        prisma,
        sessionId: payload.sessionId,
        expectedEventId: event.id,
        expectedEventSlug: event.slug,
        expectedUploadKind: BlobUploadKind.PHOTOGRAPHER_UPLOAD,
        photographerLinkId: link.id,
        headBlob: (pathname) => head(pathname),
        deleteBlob: (url) => deleteStoredFile(url),
        checkEntitlement: checkPrivateDeliveryEntitlement,
      })
    } catch (error) {
      if (error instanceof BlobUploadCompletionError) {
        return json(
          {
            error: error.publicMessage,
            code: error.code,
            ...(error.details || {}),
          },
          error.status,
        )
      }
      throw error
    }

    if (!result.idempotent) {
      trackServerEvent(
        EVENT_PHOTOGRAPHER_UPLOAD_COMPLETED,
        { room_slug: event.slug, asset_id: result.asset.id, file_size: result.asset.size },
        { distinctId: `room:${event.slug}`, personProfile: false }
      )
    }

    return json(
      {
        asset: result.asset,
        idempotent: result.idempotent,
      },
      result.idempotent ? 200 : 201,
    )
  }

  // ── Local upload path ─────────────────────────────────────────────────────
  // completePrivateAssetBlobUpload (and its entitlement enforcement) is
  // Vercel-Blob-only, so the local storage path must still check entitlement
  // itself here — this is not a duplicate of anything above for this branch.
  if (prisma) {
    const access = await getEffectiveEventAccessState(prisma, event)
    if (!access.hasPrivateDelivery) {
      return json({ error: 'Private delivery is not available for this room' }, 403)
    }
  }

  const payload = privateDeliveryLocalUploadCompleteSchema.parse(body)
  let fileResult
  try {
    fileResult = await localStorageDriver.completeUploadSession({
      sessionId: payload.sessionId,
      uploadToken: payload.uploadToken,
      photoId: randomUUID(),
    })
  } catch (error) {
    if (error instanceof UploadTokenMismatchError) {
      return json({ error: 'Invalid upload session' }, 403)
    }
    throw error
  }

  if (fileResult.eventSlug !== event.slug) {
    return json({ error: 'Room slug mismatch' }, 400)
  }

  const asset = await repository.createPrivateAsset({
    eventId: event.id,
    originalName: fileResult.originalName,
    storedName: fileResult.storedName,
    mimeType: fileResult.mimeType,
    size: fileResult.size,
    url: fileResult.url,
    uploadedByRole: 'photographer',
    photographerLinkId: link.id,
  })

  trackServerEvent(
    EVENT_PHOTOGRAPHER_UPLOAD_COMPLETED,
    { room_slug: event.slug, asset_id: asset.id, file_size: fileResult.size },
    { distinctId: `room:${event.slug}`, personProfile: false }
  )

  return json({ asset }, 201)
}

const listPhotographerAssets = async (request, token) => {
  const resolved = await getPhotographerLinkFromToken(token)
  if (!resolved) {
    return json({ error: 'Invalid or expired link' }, 403)
  }
  const { link } = resolved

  const repository = await getGalleryRepository()
  const assets = await repository.listPrivateAssetsByPhotographerLinkId(link.id)
  return json({ assets })
}


































export async function OPTIONS() {
  return json({ ok: true })
}

async function handleRoute(request, { params }) {
  const segments = getSegments(await params)
  const method = request.method
  const route = `/${segments.join('/')}`
  const startTime = Date.now()

  try {
    if (segments.length === 0 && method === 'GET') {
      return routeRoot()
    }

    // /admin/* is served by app/api/admin/**/route.js (lib/server/admin-routes.js).

    // /owner/* is served by app/api/owner/**/route.js (lib/server/owner-routes.js).

    if (segments[0] === 'photographer-upload') {
      if (segments.length === 2 && method === 'GET') {
        return getPhotographerUploadEvent(request, segments[1])
      }

      if (segments.length === 3 && segments[2] === 'init' && method === 'POST') {
        return initPhotographerUpload(request, segments[1])
      }

      if (segments.length === 3 && segments[2] === 'blob' && method === 'POST') {
        return issuePhotographerBlobToken(request, segments[1])
      }

      if (segments.length === 3 && segments[2] === 'complete' && method === 'POST') {
        return completePhotographerUpload(request, segments[1])
      }

      if (segments.length === 3 && segments[2] === 'assets' && method === 'GET') {
        return listPhotographerAssets(request, segments[1])
      }
    }

    // NOTE: GET/POST /events, GET/PATCH/DELETE /events/:slug,
    // GET /events/:slug/photos, GET/POST /events/:slug/gallery-download,
    // POST /events/:slug/email, and POST /events/:slug/owner were extracted
    // to discrete handlers — see app/api/events/**/route.js. Next.js prefers
    // the static/dynamic route over this catch-all, so requests to those
    // paths never reach here; kept out of this dispatcher entirely.
    // listEvents/createEvent/getEvent/getAppUrl/cleanupBlobsAfterEventDelete
    // still live in lib/server/event-routes.js and are imported above
    // because the admin-session-wrapped endpoints below (and a few owner
    // endpoints) delegate to them directly.

    // NOTE: /uploads/init, /uploads/blob, /uploads/chunk, /uploads/complete
    // were extracted to discrete handlers — see app/api/uploads/*/route.js.
    // Next.js prefers the static route over this catch-all, so requests to
    // those paths never reach here; kept out of this dispatcher entirely.

    return json({ error: `Route /${segments.join('/')} not found` }, 404)
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      logDbError(error, route, startTime)
      return json({ error: getSafeDbErrorMessage(error, route) }, 503)
    }

    console.error('[API Route] Error:', error?.message || error)

    if (error?.issues) {
      return json({ error: formatZodError(error) }, 400)
    }

    return json({ error: 'Internal server error' }, 500)
  }
}

export const GET = handleRoute
export const POST = handleRoute
export const PATCH = handleRoute
export const DELETE = handleRoute
