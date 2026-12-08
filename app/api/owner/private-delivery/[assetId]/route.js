import { deletePrivateDeliveryAsset } from '@/lib/server/owner-routes'

// Moved out of the legacy app/api/[[...path]]/route.js catch-all (previously
// dispatched for segments[0] === 'owner'). Behavior, auth, rate limiting and
// status codes are unchanged; see lib/server/owner-routes.js.
export const runtime = 'nodejs'
export const maxDuration = 60

export async function DELETE(request, props) {
  const params = await props.params
  return deletePrivateDeliveryAsset(request, params.assetId)
}
