import { routeRoot } from '@/lib/server/event-routes'
import { json, formatZodError, isDatabaseUnavailableError, getSafeDbErrorMessage, logDbError } from '@/lib/server/api-response'

export const runtime = 'nodejs'
// Event deletion can walk the authoritative (uncapped) source inventory
// sequentially — Production's largest observed event has 186 photos plus
// private assets and derivatives — so the default duration is too tight.
// 60s matches the ceiling already proven by app/api/download/gallery/route.js.
export const maxDuration = 60

const getSegments = (params) => params?.path || []
































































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

    // /photographer-upload/* is served by app/api/photographer-upload/[token]/**
    // (lib/server/photographer-upload-routes.js).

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
