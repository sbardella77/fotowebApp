import { getPrivateAssetDownload } from '@/lib/server/media-routes'

// Owner download of a private-delivery file: checks the session, then
// redirects to a short-lived URL. See lib/server/media-routes.js.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request, props) {
  const params = await props.params
  return getPrivateAssetDownload(request, params.assetId)
}
