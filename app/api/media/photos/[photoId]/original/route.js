import { getPhotoOriginal } from '@/lib/server/media-routes'

// Owner/admin access to a photo original: checks the session, then redirects
// to a short-lived URL. See lib/server/media-routes.js.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request, props) {
  const params = await props.params
  return getPhotoOriginal(request, params.photoId)
}
