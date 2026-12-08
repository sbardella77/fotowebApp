// Test helper that mirrors Next.js App Router precedence for /api/*:
// static route files (e.g. app/api/admin/**/route.js) win over the
// app/api/[[...path]]/route.js catch-all, exactly as in production. Tests
// that used to call the catch-all with { params: { path: [...] } } import
// GET/POST/PATCH/DELETE from here instead and keep the same call shape.
const STATIC_ROUTES = [
  [['admin', 'config'], () => import('@/app/api/admin/config/route')],
  [['admin', 'session'], () => import('@/app/api/admin/session/route')],
  [['admin', 'setup'], () => import('@/app/api/admin/setup/route')],
  [['admin', 'login'], () => import('@/app/api/admin/login/route')],
  [['admin', 'logout'], () => import('@/app/api/admin/logout/route')],
  [['admin', 'events'], () => import('@/app/api/admin/events/route')],
  [['admin', 'events', ':slug'], () => import('@/app/api/admin/events/[slug]/route')],
  [['admin', 'photos', ':photoId'], () => import('@/app/api/admin/photos/[photoId]/route')],
  [['admin', 'metrics', 'traffic'], () => import('@/app/api/admin/metrics/traffic/route')],
  [['admin', 'metrics', 'business'], () => import('@/app/api/admin/metrics/business/route')],
  [['owner', 'session'], () => import('@/app/api/owner/session/route')],
  [['owner', 'login'], () => import('@/app/api/owner/login/route')],
  [['owner', 'logout'], () => import('@/app/api/owner/logout/route')],
  [['owner', 'resend'], () => import('@/app/api/owner/resend/route')],
  [['owner', 'recover'], () => import('@/app/api/owner/recover/route')],
  [['owner', 'forgot-password'], () => import('@/app/api/owner/forgot-password/route')],
  [['owner', 'reset-password'], () => import('@/app/api/owner/reset-password/route')],
  [['owner', 'setup'], () => import('@/app/api/owner/setup/route')],
  [['owner', 'account', 'notifications'], () => import('@/app/api/owner/account/notifications/route')],
  [['owner', 'events'], () => import('@/app/api/owner/events/route')],
  [['owner', 'events', ':slug'], () => import('@/app/api/owner/events/[slug]/route')],
  [['owner', 'events', ':slug', 'analytics'], () => import('@/app/api/owner/events/[slug]/analytics/route')],
  [['owner', 'photos', ':photoId'], () => import('@/app/api/owner/photos/[photoId]/route')],
  [['owner', 'events', ':slug', 'private-delivery'], () => import('@/app/api/owner/events/[slug]/private-delivery/route')],
  [['owner', 'events', ':slug', 'private-delivery', 'init'], () => import('@/app/api/owner/events/[slug]/private-delivery/init/route')],
  [['owner', 'events', ':slug', 'private-delivery', 'blob'], () => import('@/app/api/owner/events/[slug]/private-delivery/blob/route')],
  [['owner', 'events', ':slug', 'private-delivery', 'complete'], () => import('@/app/api/owner/events/[slug]/private-delivery/complete/route')],
  [['owner', 'private-delivery', ':assetId'], () => import('@/app/api/owner/private-delivery/[assetId]/route')],
  [['owner', 'events', ':slug', 'photographer-links'], () => import('@/app/api/owner/events/[slug]/photographer-links/route')],
  [['owner', 'events', ':slug', 'photographer-links', ':linkId'], () => import('@/app/api/owner/events/[slug]/photographer-links/[linkId]/route')],
  [['owner', 'events', ':slug', 'cover'], () => import('@/app/api/owner/events/[slug]/cover/route')],
  [['owner', 'events', ':slug', 'moments'], () => import('@/app/api/owner/events/[slug]/moments/route')],
  [['owner', 'events', ':slug', 'moments', ':momentId'], () => import('@/app/api/owner/events/[slug]/moments/[momentId]/route')],
  [['photographer-upload', ':token'], () => import('@/app/api/photographer-upload/[token]/route')],
  [['photographer-upload', ':token', 'init'], () => import('@/app/api/photographer-upload/[token]/init/route')],
  [['photographer-upload', ':token', 'blob'], () => import('@/app/api/photographer-upload/[token]/blob/route')],
  [['photographer-upload', ':token', 'complete'], () => import('@/app/api/photographer-upload/[token]/complete/route')],
  [['photographer-upload', ':token', 'assets'], () => import('@/app/api/photographer-upload/[token]/assets/route')],
]

const match = (pattern, path) => {
  if (pattern.length !== path.length) return null
  const params = {}
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i].startsWith(':')) params[pattern[i].slice(1)] = path[i]
    else if (pattern[i] !== path[i]) return null
  }
  return params
}

async function dispatch(exportName, request, context) {
  // Next.js picks the route file's export by the real HTTP method.
  const method = (request?.method || exportName).toUpperCase()
  const resolved = await context?.params
  const path = resolved?.path || []
  for (const [pattern, load] of STATIC_ROUTES) {
    const params = match(pattern, path)
    if (!params) continue
    const mod = await load()
    if (typeof mod[method] !== 'function') return new Response(null, { status: 405 })
    return mod[method](request, { params: Promise.resolve(params) })
  }
  const catchAll = await import('@/app/api/[[...path]]/route')
  return catchAll[exportName](request, context)
}

export const GET = (request, context) => dispatch('GET', request, context)
export const POST = (request, context) => dispatch('POST', request, context)
export const PATCH = (request, context) => dispatch('PATCH', request, context)
export const DELETE = (request, context) => dispatch('DELETE', request, context)
