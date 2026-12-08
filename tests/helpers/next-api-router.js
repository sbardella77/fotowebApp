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

async function dispatch(method, request, context) {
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
  return catchAll[method](request, context)
}

export const GET = (request, context) => dispatch('GET', request, context)
export const POST = (request, context) => dispatch('POST', request, context)
export const PATCH = (request, context) => dispatch('PATCH', request, context)
export const DELETE = (request, context) => dispatch('DELETE', request, context)
