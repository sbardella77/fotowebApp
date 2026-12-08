import { getPhotographerUploadEvent } from '@/lib/server/photographer-upload-routes'

// Moved out of the legacy app/api/[[...path]]/route.js catch-all (previously
// dispatched for segments[0] === 'photographer-upload'). Behavior, token auth,
// rate limiting and status codes are unchanged; see
// lib/server/photographer-upload-routes.js.
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request, props) {
  const params = await props.params
  return getPhotographerUploadEvent(request, params.token)
}
