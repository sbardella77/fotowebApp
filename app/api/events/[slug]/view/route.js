import { trackRoomView } from '@/lib/server/event-routes'

export async function POST(request, props) {
  const params = await props.params
  return trackRoomView(request, params.slug)
}
