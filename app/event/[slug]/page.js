import { cache } from 'react'
import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import { isEventLookupBlocked, recordEventLookupMiss, clientIpFromHeaders } from '@/lib/server/event-lookup-guard'
import RoomPageClient from '@/components/room-page-client'
import { getGalleryRepository } from '@/lib/server/gallery-repository'
import { resolveEventSocialImageSafe } from '@/lib/server/event-social-image'

// One lookup per request, shared by generateMetadata and the page.
// `unavailable` (DB error) is distinct from "does not exist": a transient
// outage must never turn a real room into a 404.
//
// Slug guessing is throttled per IP (lib/server/event-lookup-guard.js):
// a blocked IP gets the 404 page without any lookup, a miss is counted.
const lookupEvent = cache(async (slug) => {
  let ip = 'unknown'
  try {
    ip = clientIpFromHeaders(await headers())
    if (await isEventLookupBlocked(ip)) return { event: null, unavailable: false }
  } catch {
    // never let the guard itself take a real room down
  }
  try {
    const repository = await getGalleryRepository()
    const event = await repository.getEventBySlug(slug, { lite: true })
    if (!event) await recordEventLookupMiss(ip).catch(() => {})
    return { event, unavailable: false }
  } catch {
    return { event: null, unavailable: true }
  }
})

export async function generateMetadata(props) {
  const params = await props.params
  const { slug } = params

  let event = null
  let visiblePhotos = []
  try {
    const repository = await getGalleryRepository()
    event = (await lookupEvent(slug)).event
    if (event) {
      // Raw rows (id/status/displayDerivativeStatus) for
      // resolveEventSocialImageSafe's OWN safe resolution — deliberately
      // NOT event.photos, which is already the guest-safe DTO shape
      // (url pre-resolved, displayDerivativeStatus stripped) and would
      // make this resolver a no-op. Never sent to any client — used only
      // to pick one metadata image URL, server-side.
      visiblePhotos = await repository.getVisiblePhotosForSocialImage(event.id)
    }
  } catch {
    // ignore, event/visiblePhotos stay at their defaults
  }

  if (!event) {
    return { title: 'Room | SnapRooms' }
  }

  const title = `${event.name} | SnapRooms`
  const socialImage = resolveEventSocialImageSafe(event, visiblePhotos)

  return {
    title,
    description: `View and upload photos for ${event.name} on SnapRooms.`,
    openGraph: {
      title,
      description: `View and upload photos for ${event.name} on SnapRooms.`,
      type: 'website',
      images: socialImage
        ? [
            {
              url: socialImage,
              width: 1200,
              height: 630,
              alt: event.name,
            },
          ]
        : [],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: `View and upload photos for ${event.name} on SnapRooms.`,
      images: socialImage ? [socialImage] : [],
    },
  }
}

export default async function EventPage(props) {
  const searchParams = await props.searchParams
  const params = await props.params
  const { slug } = params
  const { event, unavailable } = await lookupEvent(slug)
  // Missing room → real HTTP 404 (rendered by ./not-found.js); if the
  // lookup itself failed, fall through and let the client retry.
  if (!event && !unavailable) notFound()
  return <RoomPageClient slug={slug} isNew={searchParams?.new === '1'} needsEmailVerification={searchParams?.verify === '1'} />
}
