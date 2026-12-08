import { deleteOwnerEventMoment, updateOwnerEventMoment } from '@/lib/server/owner-routes'

// Moved out of the legacy app/api/[[...path]]/route.js catch-all (previously
// dispatched for segments[0] === 'owner'). Behavior, auth, rate limiting and
// status codes are unchanged; see lib/server/owner-routes.js.
export const runtime = 'nodejs'
export const maxDuration = 60

export async function PATCH(request, props) {
  const params = await props.params
  return updateOwnerEventMoment(request, params.slug, params.momentId)
}

export async function DELETE(request, props) {
  const params = await props.params
  return deleteOwnerEventMoment(request, params.slug, params.momentId)
}
