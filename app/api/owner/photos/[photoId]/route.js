import { deleteOwnerPhoto, moderateOwnerPhoto } from '@/lib/server/owner-routes'

// Moved out of the legacy app/api/[[...path]]/route.js catch-all (previously
// dispatched for segments[0] === 'owner'). Behavior, auth, rate limiting and
// status codes are unchanged; see lib/server/owner-routes.js.
export const runtime = 'nodejs'
export const maxDuration = 60

export async function PATCH(request, props) {
  const params = await props.params
  return moderateOwnerPhoto(request, params.photoId)
}

export async function DELETE(request, props) {
  const params = await props.params
  return deleteOwnerPhoto(request, params.photoId)
}
