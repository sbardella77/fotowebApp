import { NextResponse } from 'next/server'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { getEffectiveEventAccessState } from '@/lib/server/event-access'
import { getDownloadFileName } from '@/lib/server/download-utils'
import { toGuestVideoFields } from '@/lib/server/guest-video-fields'
import {
  resolveDownloadRepresentation,
  OriginalDownloadForbiddenError,
  normalizeDownloadQuality,
} from '@/lib/server/download-representation'
import {
  DerivativeStorageUnavailableError,
  DerivativePendingError,
} from '@/lib/server/download-derivative'
import { checkRateLimit, getClientIp, hashIdentifier, RATE_LIMITS } from '@/lib/server/rate-limiter'
import { debugLog } from '@/lib/server/debug-log'

export const dynamic = 'force-dynamic'
export const maxDuration = 20

const STREAM_CHUNK_BYTES = 256 * 1024

function bufferToStream(buffer) {
  let offset = 0
  return new ReadableStream({
    pull(controller) {
      if (offset >= buffer.length) return controller.close()
      controller.enqueue(new Uint8Array(buffer.subarray(offset, offset + STREAM_CHUNK_BYTES)))
      offset += STREAM_CHUNK_BYTES
    },
  })
}

/** GET /api/download/photo?photoId={id}&type={standard|original} */
export async function GET(request) {
  const logPrefix = '[download/photo]'
  const start = Date.now()
  try {
    const { searchParams } = new URL(request.url)
    const photoId = searchParams.get('photoId')
    const type = normalizeDownloadQuality(searchParams.get('type'))

    if (!photoId || typeof photoId !== 'string') {
      return NextResponse.json({ error: 'photoId is required' }, { status: 400 })
    }

    const clientIp = getClientIp(request)
    const broadLimit = await checkRateLimit(
      `download-photo-broad:ip:${hashIdentifier(clientIp)}`,
      RATE_LIMITS.downloadPhotoBroad.ip.max,
      RATE_LIMITS.downloadPhotoBroad.ip.window,
    )
    if (broadLimit.limited) {
      return NextResponse.json({ error: 'Too many download requests. Please try again later.' }, { status: 429 })
    }

    const prisma = await getPrismaClient()
    if (!prisma) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 })

    const photo = await prisma.photo.findFirst({
      where: { id: photoId, status: 'VISIBLE' },
      select: { id: true, eventId: true, originalName: true, storedName: true, mimeType: true, url: true, mediaType: true, videoStatus: true, muxPlaybackId: true },
    })
    if (!photo) return NextResponse.json({ error: 'Photo not found' }, { status: 404 })

    // Videos: every viewer gets the same Mux MP4 rendition (re-encoded, no
    // GPS/metadata), so quality tiers do not apply. Redirect instead of
    // proxying — the bytes never pass through this function.
    if (photo.mediaType === 'VIDEO') {
      const { videoUrl } = toGuestVideoFields(photo)
      if (!videoUrl) return NextResponse.json({ error: 'Video is still processing. Please try again.' }, { status: 503 })
      return NextResponse.redirect(videoUrl, 302)
    }

    const event = await prisma.event.findUnique({
      where: { id: photo.eventId },
      select: { id: true, slug: true, billingTier: true, originalDownloadUnlocked: true, ownerId: true },
    })
    if (!event) return NextResponse.json({ error: 'Photo not found' }, { status: 404 })

    const access = await getEffectiveEventAccessState(prisma, event)
    const representation = await resolveDownloadRepresentation({
      photo,
      requestedQuality: type,
      access,
    })
    const fileName = getDownloadFileName(
      photo,
      representation.extension ? { extension: representation.extension } : {},
    )

    debugLog(`${logPrefix} event=${event.slug} photo=${photo.id} type=${type} representation=${representation.representation} durationMs=${Date.now() - start}`)

    // Streamed, not a buffered body: buffered function responses are capped
    // at 4.5 MB on Vercel, and original phone photos are often larger.
    return new NextResponse(bufferToStream(representation.buffer), {
      status: 200,
      headers: {
        'Content-Type': representation.contentType,
        'Content-Length': String(representation.buffer.length),
        'Content-Disposition': `attachment; filename="${encodeURIComponent(fileName)}"`,
        'Cache-Control': 'private, max-age=300',
      },
    })
  } catch (error) {
    const duration = Date.now() - start
    if (error instanceof OriginalDownloadForbiddenError) {
      return NextResponse.json({ error: 'Original quality is not available for this event.' }, { status: 403 })
    }
    if (error instanceof DerivativeStorageUnavailableError) {
      console.error(`${logPrefix} Derivative storage unavailable durationMs=${duration}`)
      return NextResponse.json({ error: 'Download is temporarily unavailable. Please try again.' }, { status: 503 })
    }
    if (error instanceof DerivativePendingError) {
      console.warn(`${logPrefix} Derivative still preparing durationMs=${duration}`)
      return NextResponse.json({ error: 'Download is being prepared. Please try again.' }, { status: 503 })
    }
    console.error(`${logPrefix} Unexpected download failure durationMs=${duration}`)
    return NextResponse.json({ error: 'Unable to process download. Please try again later.' }, { status: 500 })
  }
}
