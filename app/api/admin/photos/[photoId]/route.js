import { deletePhoto, moderatePhoto } from '@/lib/server/admin-routes'

// Moved out of the legacy app/api/[[...path]]/route.js catch-all (previously
// dispatched for segments[0] === 'admin'). Behavior, auth, rate limiting and
// status codes are unchanged; see lib/server/admin-routes.js.
export const runtime = 'nodejs'
export const maxDuration = 60

export async function PATCH(request, props) {
  const params = await props.params
  return moderatePhoto(request, params.photoId)
}

export async function DELETE(request, props) {
  const params = await props.params
  return deletePhoto(request, params.photoId)
}
