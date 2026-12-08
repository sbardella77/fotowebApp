import { createAdminEvent, listAdminEvents } from '@/lib/server/admin-routes'

// Moved out of the legacy app/api/[[...path]]/route.js catch-all (previously
// dispatched for segments[0] === 'admin'). Behavior, auth, rate limiting and
// status codes are unchanged; see lib/server/admin-routes.js.
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request) {
  return listAdminEvents(request)
}

export async function POST(request) {
  return createAdminEvent(request)
}
