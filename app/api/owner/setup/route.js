import { getSetupTokenStatus, setupOwnerPassword } from '@/lib/server/owner-routes'

// Moved out of the legacy app/api/[[...path]]/route.js catch-all (previously
// dispatched for segments[0] === 'owner'). Behavior, auth, rate limiting and
// status codes are unchanged; see lib/server/owner-routes.js.
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request) {
  return getSetupTokenStatus(request)
}

export async function POST(request) {
  return setupOwnerPassword(request)
}
