import { completePhotographerUpload } from '@/lib/server/photographer-upload-routes'

// Moved out of the legacy app/api/[[...path]]/route.js catch-all (previously
// dispatched for segments[0] === 'photographer-upload'). Behavior, token auth,
// rate limiting and status codes are unchanged; see
// lib/server/photographer-upload-routes.js.
export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(request, props) {
  const params = await props.params
  return completePhotographerUpload(request, params.token)
}
