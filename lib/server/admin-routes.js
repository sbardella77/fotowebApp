/**
 * Admin API handlers (GET/POST/PATCH/DELETE /api/admin/*).
 *
 * Moved verbatim out of the legacy app/api/[[...path]]/route.js catch-all;
 * each path now has its own App Router file under app/api/admin/. Behavior,
 * status codes, auth (admin session + CSRF on writes), rate limits and
 * error handling are unchanged — like the catch-all (which returned these
 * handlers' promises without awaiting them), there is no generic try/catch.
 */
import { adminMetricsRangeSchema, adminModerationSchema, adminPasswordSchema } from '@/lib/server/schemas'
import { ADMIN_COOKIE_NAME, createAdminSessionToken, getAdminAuthStatus, getAdminCookieOptions, setupLocalAdminPassword, verifyAdminPassword, verifyAdminSessionToken } from '@/lib/server/admin-auth'
import { getGalleryRepository } from '@/lib/server/gallery-repository'
import { checkRateLimit, getClientIp, hashIdentifier, ADMIN_LIMITS } from '@/lib/server/rate-limiter'
import { requireCsrfProtection, verifySameOriginRequest } from '@/lib/server/csrf'
import { getTrafficMetrics } from '@/lib/server/admin-analytics-posthog'
import { PostHogQueryError, POSTHOG_ERROR } from '@/lib/server/posthog-query'
import { getAdminBusinessMetrics } from '@/lib/server/admin-business-dashboard'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { deleteStoredFile } from '@/lib/server/storage'
import { deleteEventScopedStoredFile } from '@/lib/server/event-scoped-storage-delete'
import { deletePhotoDerivatives } from '@/lib/server/derivative-cleanup'
import { serializeProviderError } from '@/lib/server/safe-log'
import { listEvents, createEvent, getEvent } from '@/lib/server/event-routes'
import { json, jsonPrivate, formatZodError, buildRateLimitResponse, buildRateLimitBackendErrorResponse } from '@/lib/server/api-response'
import { ensurePhotoDisplayDerivative } from '@/lib/server/ensure-photo-display'

// A few SESSION_ONLY admin endpoints delegate their response construction to
// shared handlers that are also the direct PUBLIC handler for the equivalent
// guest-facing route (e.g. listAdminEvents delegates to the same listEvents()
// used by GET /events). Those shared handlers must stay on json() so the
// PUBLIC route keeps its current CORS behavior; this helper strips the CORS
// headers back off only at the SESSION_ONLY wrapper, after admin auth has
// already been verified, without touching the shared PUBLIC handler itself.
const stripPublicCorsHeaders = (response) => {
  response.headers.delete('Access-Control-Allow-Origin')
  response.headers.delete('Access-Control-Allow-Methods')
  response.headers.delete('Access-Control-Allow-Headers')
  return response
}

const getAdminAuthentication = async (request) => {
  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value
  return verifyAdminSessionToken(token)
}

const requireAdmin = async (request) => {
  const authenticated = await getAdminAuthentication(request)
  return authenticated ? null : jsonPrivate({ error: 'Admin authentication required' }, 401)
}

const setAdminSessionCookie = async (response) => {
  response.cookies.set(ADMIN_COOKIE_NAME, await createAdminSessionToken(), getAdminCookieOptions())
  return response
}

const clearAdminSessionCookie = (response) => {
  response.cookies.set(ADMIN_COOKIE_NAME, '', {
    ...getAdminCookieOptions(),
    maxAge: 0,
  })
  return response
}

const requireAdminWithCsrf = async (request) => {
  const adminError = await requireAdmin(request)
  if (adminError) return adminError
  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value
  const adminSession = token ? await verifyAdminSessionToken(token) : null
  const subject = `admin:${adminSession?.id || adminSession?.email || 'session'}`
  const csrf = requireCsrfProtection(request, subject)
  if (!csrf.success) {
    return jsonPrivate({ error: csrf.message, code: csrf.code }, csrf.status)
  }
  return null
}

const checkAdminRateLimit = async (request, limitConfig) => {
  const clientIp = getClientIp(request)
  if (limitConfig.ip) {
    const key = `admin-ip:${hashIdentifier(clientIp)}`
    const result = await checkRateLimit(key, limitConfig.ip.max, limitConfig.ip.window)
    if (result.limited) return buildRateLimitResponse(result)
  }
  if (limitConfig.admin) {
    const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value
    const key = `admin:${hashIdentifier(token || 'unknown')}`
    const result = await checkRateLimit(key, limitConfig.admin.max, limitConfig.admin.window)
    if (result.limited) return buildRateLimitResponse(result)
  }
  return null
}

const getAdminConfig = async () => {
  const adminStatus = await getAdminAuthStatus()
  return jsonPrivate(adminStatus)
}

const getAdminSession = async (request) => {
  const adminStatus = await getAdminAuthStatus()
  const authenticated = await getAdminAuthentication(request)

  return jsonPrivate({
    ...adminStatus,
    authenticated,
  })
}

const setupAdmin = async (request) => {
  const originCheck = verifySameOriginRequest(request)
  if (!originCheck.allowed) {
    return jsonPrivate({ error: originCheck.message, code: originCheck.code }, 403)
  }

  const clientIp = getClientIp(request)
  const ipLimit = await checkRateLimit(`admin-setup:ip:${clientIp}`, ADMIN_LIMITS.login.ip.max, ADMIN_LIMITS.login.ip.window)
  if (ipLimit.backendError) {
    return buildRateLimitBackendErrorResponse()
  }
  if (ipLimit.limited) {
    const response = jsonPrivate({ error: 'Too many attempts. Please try again later.', code: 'rate_limited', retryAfter: ipLimit.retryAfter }, 429)
    response.headers.set('Retry-After', String(ipLimit.retryAfter))
    return response
  }

  const payload = adminPasswordSchema.parse(await request.json())
  const adminStatus = await setupLocalAdminPassword(payload.password)
  const response = jsonPrivate({
    ...adminStatus,
    authenticated: true,
  }, 201)

  return setAdminSessionCookie(response)
}

const loginAdmin = async (request) => {
  const originCheck = verifySameOriginRequest(request)
  if (!originCheck.allowed) {
    return jsonPrivate({ error: originCheck.message, code: originCheck.code }, 403)
  }

  const clientIp = getClientIp(request)
  const ipLimit = await checkRateLimit(`admin-login:ip:${clientIp}`, ADMIN_LIMITS.login.ip.max, ADMIN_LIMITS.login.ip.window)
  if (ipLimit.backendError) {
    return buildRateLimitBackendErrorResponse()
  }
  if (ipLimit.limited) {
    const response = jsonPrivate({ error: 'Too many attempts. Please try again later.', code: 'rate_limited', retryAfter: ipLimit.retryAfter }, 429)
    response.headers.set('Retry-After', String(ipLimit.retryAfter))
    return response
  }

  // A malformed body or a password outside the allowed length is just a
  // wrong password: answer 401 like any other mismatch instead of throwing
  // (which surfaced as an empty 500 and a JSON parse error in the browser).
  const body = await request.json().catch(() => null)
  const parsed = adminPasswordSchema.safeParse(body)
  if (!parsed.success) {
    return jsonPrivate({ error: 'Invalid admin password' }, 401)
  }
  const isValid = await verifyAdminPassword(parsed.data.password)

  if (!isValid) {
    return jsonPrivate({ error: 'Invalid admin password' }, 401)
  }

  const adminStatus = await getAdminAuthStatus()
  const response = jsonPrivate({
    ...adminStatus,
    authenticated: true,
  })

  return setAdminSessionCookie(response)
}

const logoutAdmin = async (request) => {
  const authError = await requireAdmin(request)
  if (authError) return authError

  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value
  const adminSession = token ? await verifyAdminSessionToken(token) : null
  const subject = `admin:${adminSession?.id || adminSession?.email || 'session'}`
  const csrf = requireCsrfProtection(request, subject)
  if (!csrf.success) {
    return jsonPrivate({ error: csrf.message, code: csrf.code }, csrf.status)
  }

  return clearAdminSessionCookie(jsonPrivate({ authenticated: false, loggedOut: true }))
}

const listAdminEvents = async (request) => {
  const authError = await requireAdmin(request)

  if (authError) {
    return authError
  }

  // listEvents() is also the direct PUBLIC handler for GET /events, so it
  // must stay on json(); strip the CORS headers back off here instead, now
  // that admin auth has already been verified.
  return stripPublicCorsHeaders(await listEvents())
}

const createAdminEvent = async (request) => {
  const authError = await requireAdminWithCsrf(request)
  if (authError) return authError

  const rateLimitCheck = await checkAdminRateLimit(request, ADMIN_LIMITS.write)
  if (rateLimitCheck) return rateLimitCheck

  // createEvent() is also the direct PUBLIC handler for POST /events (guest
  // room creation); see listAdminEvents above for why headers are stripped
  // here rather than changing the shared handler.
  return stripPublicCorsHeaders(await createEvent(request, { trustedCaller: true }))
}

const getAdminEvent = async (request, slug) => {
  const authError = await requireAdmin(request)

  if (authError) {
    return authError
  }

  // getEvent() is also the direct PUBLIC handler for GET /events/:slug; see
  // listAdminEvents above for why headers are stripped here rather than
  // changing the shared handler.
  return stripPublicCorsHeaders(await getEvent(slug, { includeHidden: true, includeOwnerFields: true }))
}

// Maps a PostHogQueryError category to a safe HTTP status. The upstream
// response body is never forwarded to the caller — only this fixed,
// pre-written message and status.
const POSTHOG_ERROR_STATUS = {
  [POSTHOG_ERROR.NOT_CONFIGURED]: 503,
  [POSTHOG_ERROR.TIMEOUT]: 504,
  [POSTHOG_ERROR.AUTH_FAILED]: 502,
  [POSTHOG_ERROR.RATE_LIMITED]: 429,
  [POSTHOG_ERROR.QUERY_FAILED]: 502,
  [POSTHOG_ERROR.INVALID_RESPONSE]: 502,
}

const getAdminTrafficMetrics = async (request) => {
  // Auth first, then validate input, then (only then) touch PostHog — an
  // unauthenticated/invalid request must never trigger an upstream query.
  const authError = await requireAdmin(request)
  if (authError) return authError

  const rateLimitCheck = await checkAdminRateLimit(request, ADMIN_LIMITS.read)
  if (rateLimitCheck) return rateLimitCheck

  const { searchParams } = new URL(request.url)
  const rangeResult = adminMetricsRangeSchema.safeParse(searchParams.get('range') || '30d')
  if (!rangeResult.success) {
    return jsonPrivate({ error: formatZodError(rangeResult.error) }, 400)
  }
  const range = rangeResult.data

  // 'all' is deferred for V1: there is no verified, trustworthy PostHog
  // project-start boundary to bound the query by, and deriving one via a
  // live MIN(timestamp) discovery query is left to a follow-up rather than
  // risking an unbounded historical scan. See admin-analytics-posthog.js.
  if (range === 'all') {
    return jsonPrivate({
      error: 'range_not_supported',
      message: 'range=all is deferred for V1. Use range=7d, 30d, or 90d.',
    }, 501)
  }

  try {
    const metrics = await getTrafficMetrics(range)
    return jsonPrivate({ range, source: 'posthog', ...metrics })
  } catch (error) {
    if (error instanceof PostHogQueryError) {
      const status = POSTHOG_ERROR_STATUS[error.category] || 502
      return jsonPrivate({ error: error.category, message: 'Analytics data is temporarily unavailable' }, status)
    }
    console.error('[admin/metrics/traffic] unexpected error:', error?.message)
    return jsonPrivate({ error: 'POSTHOG_QUERY_FAILED', message: 'Analytics data is temporarily unavailable' }, 502)
  }
}

const getAdminBusinessMetricsRoute = async (request) => {
  // Auth first, then validate input, then (only then) touch Postgres/PostHog
  // — mirrors getAdminTrafficMetrics above.
  const authError = await requireAdmin(request)
  if (authError) return authError

  const rateLimitCheck = await checkAdminRateLimit(request, ADMIN_LIMITS.read)
  if (rateLimitCheck) return rateLimitCheck

  const { searchParams } = new URL(request.url)
  const rangeResult = adminMetricsRangeSchema.safeParse(searchParams.get('range') || '30d')
  if (!rangeResult.success) {
    return jsonPrivate({ error: formatZodError(rangeResult.error) }, 400)
  }
  const range = rangeResult.data

  // 'all' is deferred, matching admin/metrics/traffic — see that handler's
  // comment for why.
  if (range === 'all') {
    return jsonPrivate({
      error: 'range_not_supported',
      message: 'range=all is deferred for V1. Use range=7d, 30d, or 90d.',
    }, 501)
  }

  const prisma = await getPrismaClient()
  if (!prisma) {
    return jsonPrivate({ error: 'DATABASE_UNAVAILABLE', message: 'Business metrics are temporarily unavailable' }, 503)
  }

  try {
    const metrics = await getAdminBusinessMetrics({ prisma, range })
    return jsonPrivate(metrics)
  } catch (error) {
    console.error('[admin/metrics/business] unexpected error:', error?.message)
    return jsonPrivate({ error: 'BUSINESS_METRICS_QUERY_FAILED', message: 'Business metrics are temporarily unavailable' }, 502)
  }
}

const moderatePhoto = async (request, photoId) => {
  const authError = await requireAdminWithCsrf(request)
  if (authError) return authError

  const rateLimitCheck = await checkAdminRateLimit(request, ADMIN_LIMITS.write)
  if (rateLimitCheck) return rateLimitCheck

  const payload = adminModerationSchema.parse(await request.json())
  const repository = await getGalleryRepository()
  const photo = await repository.setPhotoStatus(photoId, payload.action === 'approve' ? 'VISIBLE' : 'HIDDEN')

  if (!photo) {
    return jsonPrivate({ error: 'Photo not found' }, 404)
  }

  // Keyed off the RESULTING authoritative status, so both branches are safe
  // to repeat on an idempotent re-moderation.
  //
  // HIDDEN: a photo deliberately withdrawn from public view must not keep
  // its public derivatives reachable. Deleting them does not revert
  // moderation if it fails.
  //
  // VISIBLE (STEP 7.15e): covers both HIDDEN→VISIBLE, where the previous
  // HIDDEN transition already deleted display-v1 and it needs regenerating
  // from the original source, and an idempotent VISIBLE→VISIBLE re-approve,
  // where this is a safe no-op repair (ensure-mode HITs cost one Blob head).
  // A generation failure never reverts the approval — see
  // ensurePhotoDisplayDerivative.
  if (photo.status === 'HIDDEN') {
    await deletePhotoDerivatives(photo.id, { context: 'moderatePhoto' })
  } else if (photo.status === 'VISIBLE') {
    await ensurePhotoDisplayDerivative(photo, { operation: 'moderatePhoto' })
  }

  console.log(`[audit] Admin ${payload.action}d photo ${photoId} in event ${photo.eventId}`)
  return jsonPrivate({ photo })
}

const deletePhoto = async (request, photoId) => {
  const authError = await requireAdminWithCsrf(request)
  if (authError) return authError

  const rateLimitCheck = await checkAdminRateLimit(request, ADMIN_LIMITS.write)
  if (rateLimitCheck) return rateLimitCheck

  const repository = await getGalleryRepository()
  const photo = await repository.getPhotoById(photoId)

  if (!photo) {
    return jsonPrivate({ error: 'Photo not found' }, 404)
  }

  // Resolve event slug for audit log
  let eventSlug = ''
  try {
    const prisma = await getPrismaClient()
    if (prisma) {
      const event = await prisma.event.findUnique({ where: { id: photo.eventId }, select: { slug: true } })
      eventSlug = event?.slug || ''
    }
  } catch {
    eventSlug = ''
  }

  await repository.deletePhoto(photoId)

  // Graceful storage cleanup — do not fail if blob deletion errors
  try {
    await deleteEventScopedStoredFile({ url: photo.url, eventSlug, kind: 'room-photo', deleteFile: deleteStoredFile })
  } catch (storageError) {
    console.error('[deletePhoto] Storage cleanup failed for photo:', photoId, serializeProviderError('blob', 'delete_photo', storageError))
  }

  // Public derivative caches (wm-v1 / display-v1) are keyed by photo id and
  // are removed by nothing else. Best-effort by design: never throws, and a
  // cache failure must not change the delete contract. Residue is reclaimed
  // by the cleanup-photo-derivatives reconciliation cron.
  await deletePhotoDerivatives(photo.id, { context: 'deletePhoto' })

  // Audit log after successful deletion
  try {
    const prisma = await getPrismaClient()
    if (prisma) {
      await prisma.deletionLog.create({
        data: {
          photoId: photo.id,
          eventSlug,
          deletedBy: 'admin',
          reason: null,
        },
      })
    }
  } catch (logError) {
    console.error('[deletePhoto] Failed to write deletion log:', serializeProviderError('db', 'delete_photo_deletion_log', logError))
  }

  return jsonPrivate({ deleted: true, photo: { id: photo.id, eventId: photo.eventId } })
}

// POST /api/admin/storage/originals-migration — step-by-step migration of
// existing originals to the private Blob store. See originals-migration.js.
const runOriginalsMigration = async (request) => {
  const authError = await requireAdminWithCsrf(request)
  if (authError) return authError

  const rateLimitCheck = await checkAdminRateLimit(request, ADMIN_LIMITS.write)
  if (rateLimitCheck) return rateLimitCheck

  let body
  try {
    body = await request.json()
  } catch {
    return jsonPrivate({ error: 'Invalid JSON body' }, 400)
  }

  const prisma = await getPrismaClient()
  if (!prisma) return jsonPrivate({ error: 'Database unavailable' }, 503)

  const action = typeof body?.action === 'string' ? body.action : ''
  // Loaded on demand: only this admin step needs the Blob write/list API.
  const { MigrationError, runMigrationAction } = await import('@/lib/server/originals-migration')
  try {
    const result = await runMigrationAction({
      prisma,
      action,
      limit: body?.limit,
      cursor: typeof body?.cursor === 'string' ? body.cursor : undefined,
      confirm: body?.confirm,
    })
    console.log(`[audit] Admin originals migration "${action}"`, JSON.stringify({
      processed: result.processed ?? null,
      failed: result.failed ?? null,
      deleted: result.deleted ?? null,
    }))
    return jsonPrivate({ action, result })
  } catch (error) {
    if (error instanceof MigrationError) return jsonPrivate({ error: error.message }, error.status)
    console.error('[originals-migration] failed', serializeProviderError('blob', `migration_${action}`, error))
    return jsonPrivate({ error: 'Migration step failed' }, 500)
  }
}

export {
  runOriginalsMigration,
  getAdminConfig,
  getAdminSession,
  setupAdmin,
  loginAdmin,
  logoutAdmin,
  listAdminEvents,
  createAdminEvent,
  getAdminEvent,
  getAdminTrafficMetrics,
  getAdminBusinessMetricsRoute,
  moderatePhoto,
  deletePhoto,
}
