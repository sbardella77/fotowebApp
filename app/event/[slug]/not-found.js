import { RoomNotFound } from '@/components/room/room-not-found'

// Rendered with HTTP 404 when app/event/[slug]/page.js calls notFound().
export default function EventNotFound() {
  return <RoomNotFound />
}
