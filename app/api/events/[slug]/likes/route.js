import { getMyPhotoLikes } from '@/lib/server/photo-likes'

export async function GET(request, props) {
  const params = await props.params
  return getMyPhotoLikes(request, params.slug)
}
