import { deleteOwnerEvent, getOwnerEvent, updateOwnerEvent } from '@/lib/server/owner-routes'

// Moved out of the legacy app/api/[[...path]]/route.js catch-all (previously
// dispatched for segments[0] === 'owner'). Behavior, auth, rate limiting and
// status codes are unchanged; see lib/server/owner-routes.js.
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request, props) {
  const params = await props.params
  return getOwnerEvent(request, params.slug)
}

export async function PATCH(request, props) {
  const params = await props.params
  return updateOwnerEvent(request, params.slug)
}

export async function DELETE(request, props) {
  const params = await props.params
  return deleteOwnerEvent(request, params.slug)
}
