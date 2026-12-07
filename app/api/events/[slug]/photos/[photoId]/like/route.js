import { setPhotoLike } from '@/lib/server/photo-likes'

export async function PUT(request, props) {
  const params = await props.params
  return setPhotoLike(request, params.slug, params.photoId, true)
}

export async function DELETE(request, props) {
  const params = await props.params
  return setPhotoLike(request, params.slug, params.photoId, false)
}
