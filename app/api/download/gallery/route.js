import { NextResponse } from 'next/server'
import { Readable } from 'node:stream'
import { ZipArchive } from 'archiver'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { getEffectiveEventAccessState } from '@/lib/server/event-access'
import { getDownloadFileName } from '@/lib/server/download-utils'
import { resolveDownloadRepresentation } from '@/lib/server/download-representation'
import { checkRateLimit, getClientIp, hashIdentifier, RATE_LIMITS } from '@/lib/server/rate-limiter'
import { serializeProviderError } from '@/lib/server/safe-log'
import { buildZipVideoNote, selectZipVideos } from '@/lib/server/gallery-zip-videos'
import { GALLERY_ZIP_PART_SIZE, buildMissingFilesNote, buildZipPartNote, resolveGalleryZipPart } from '@/lib/server/gallery-zip-parts'

export const dynamic = 'force-dynamic'
// Videos make archives far larger than photo-only ones (see
// lib/server/gallery-zip-videos.js for the size caps this budget covers).
export const maxDuration = 300

/**
 * GET /api/download/gallery?eventSlug={slug}[&part=N][&summary=1]
 *
 * Streams a ZIP archive of the visible photos and videos for an event.
 * - Free events: blocked (403)
 * - Paid events: galleries larger than GALLERY_ZIP_PART_SIZE photos are
 *   exported as consecutive parts (`part`, 1-based); every photo belongs to
 *   exactly one part. Videos (Mux MP4 renditions, capped; a note lists any
 *   left out) are in part 1.
 * - `summary=1` returns the counts and number of parts as JSON, without
 *   building an archive, so the client can tell the user what to expect.
 */
export async function GET(request) {
  const logPrefix = '[download/gallery]'
  try {
    const { searchParams } = new URL(request.url)
    const eventSlug = searchParams.get('eventSlug')
    const isSummary = searchParams.get('summary') === '1'
    const requestedPart = searchParams.get('part')

    if (!eventSlug || typeof eventSlug !== 'string') {
      return NextResponse.json({ error: 'eventSlug is required' }, { status: 400 })
    }

    const clientIp = getClientIp(request)
    // Summary is a cheap read; each archive part is budgeted on its own so a
    // large multi-part gallery is not cut off half-way by the limiter.
    const rateLimitCheck = isSummary
      ? await checkRateLimit(
        `gallery-download:summary:ip:${hashIdentifier(clientIp)}:event:${eventSlug}`,
        RATE_LIMITS.galleryDownloadStatus.ip.max,
        RATE_LIMITS.galleryDownloadStatus.ip.window
      )
      : await checkRateLimit(
        `gallery-download:create:ip:${hashIdentifier(clientIp)}:event:${eventSlug}:part:${requestedPart || '1'}`,
        RATE_LIMITS.galleryDownloadCreate.ip.max,
        RATE_LIMITS.galleryDownloadCreate.ip.window
      )
    if (rateLimitCheck.limited) {
      return NextResponse.json(
        { error: 'Too many download requests. Please try again later.', code: 'rate_limited', retryAfter: rateLimitCheck.retryAfter },
        { status: 429, headers: { 'Retry-After': String(rateLimitCheck.retryAfter) } }
      )
    }

    const prisma = await getPrismaClient()
    if (!prisma) {
      console.error(`${logPrefix} Database unavailable`)
      return NextResponse.json({ error: 'Database unavailable' }, { status: 503 })
    }

    // Load event
    const event = await prisma.event.findUnique({
      where: { slug: eventSlug },
      select: {
        id: true,
        slug: true,
        name: true,
        billingTier: true,
        originalDownloadUnlocked: true,
        ownerId: true,
      },
    })

    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    // Check gallery download entitlement
    const access = await getEffectiveEventAccessState(prisma, event)
    if (!access.canDownloadGallery) {
      return NextResponse.json(
        { error: 'Gallery download is not available for this event. Upgrade to download the full gallery.' },
        { status: 403 }
      )
    }

    // Fetch all visible photos for this event. Oldest first (id as a
    // tie-breaker) keeps part boundaries stable while guests keep uploading.
    const photos = await prisma.photo.findMany({
      where: {
        eventId: event.id,
        status: 'VISIBLE',
        mediaType: 'IMAGE',
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        originalName: true,
        storedName: true,
        mimeType: true,
        url: true,
      },
    })

    const totalEligible = photos.length
    const partInfo = resolveGalleryZipPart({ totalPhotos: totalEligible, requestedPart })

    const videoRows = await prisma.photo.findMany({
      where: { eventId: event.id, status: 'VISIBLE', mediaType: 'VIDEO' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, originalName: true, storedName: true, size: true, videoStatus: true, muxPlaybackId: true },
    })
    const videoSelection = selectZipVideos(videoRows)

    if (isSummary) {
      return NextResponse.json(
        {
          photoCount: totalEligible,
          videoCount: videoSelection.included.length,
          videosNotIncluded: videoSelection.skipped.length + videoSelection.notReady.length,
          partSize: GALLERY_ZIP_PART_SIZE,
          totalParts: partInfo.totalParts,
        },
        { headers: { 'Cache-Control': 'private, no-store' } }
      )
    }

    if (!partInfo.ok) {
      return NextResponse.json({ error: 'Invalid download part', totalParts: partInfo.totalParts }, { status: 400 })
    }

    const { part, totalParts } = partInfo
    const effectivePhotos = photos.slice(partInfo.start, partInfo.end)
    const partVideos = part === 1 ? videoSelection.included : []
    const videoNote = part === 1 ? buildZipVideoNote(videoSelection) : null
    const partNote = buildZipPartNote({ ...partInfo, totalPhotos: totalEligible })

    console.log(`${logPrefix} event=${event.slug} branded=${!access.hasUnbrandedDownloads} billingTier=${event.billingTier} totalEligible=${totalEligible} part=${part}/${totalParts} effective=${effectivePhotos.length} videos=${partVideos.length} videosSkipped=${videoSelection.skipped.length} videosNotReady=${videoSelection.notReady.length}`)

    if (effectivePhotos.length === 0 && partVideos.length === 0) {
      return NextResponse.json({ error: 'No photos available for download' }, { status: 404 })
    }

    // Set up streaming ZIP response
    const archive = new ZipArchive({ zlib: { level: 6 } })
    const safeEventName = (event.name || event.slug)
      .replace(/[^a-zA-Z0-9\-_\s]/g, '')
      .replace(/\s+/g, '_')
      .substring(0, 50)
    const zipFileName = totalParts > 1
      ? `${safeEventName}_gallery_part-${part}-of-${totalParts}.zip`
      : `${safeEventName}_gallery.zip`

    // Readable.toWeb propagates backpressure: the archive (and the Mux
    // video streams feeding it) only advance as fast as the browser reads,
    // so a multi-GB ZIP never buffers in function memory.
    const stream = Readable.toWeb(archive)

    const routeStart = Date.now()
    let processedCount = 0
    let failedCount = 0
    const failedNames = []

    // Process photos one by one to keep memory low
    ;(async () => {
      try {
        for (let i = 0; i < effectivePhotos.length; i++) {
          const photo = effectivePhotos[i]
          try {
            const representation = await resolveDownloadRepresentation({
              photo,
              // Paid events get the originals, the same as the single-photo
              // download; Free events keep the branded Standard rendition.
              requestedQuality: access.canDownloadOriginal === true ? 'original' : 'standard',
              access,
            })
            const fileName = getDownloadFileName(photo, { extension: representation.extension || undefined })
            archive.append(representation.buffer, { name: fileName })
            processedCount += 1
          } catch (photoError) {
            console.error(`${logPrefix} Failed to process photo ${photo.id}:`, photoError.message)
            failedCount += 1
            failedNames.push(getDownloadFileName(photo))
            // Skip failed photos, continue with the rest
          }
        }

        for (const video of partVideos) {
          try {
            const response = await fetch(video.sourceUrl)
            if (!response.ok || !response.body) throw new Error(`Mux MP4 ${response.status}`)
            const entryDone = new Promise((resolve, reject) => {
              const onEntry = () => { archive.off('error', onError); resolve() }
              const onError = (err) => { archive.off('entry', onEntry); reject(err) }
              archive.once('entry', onEntry)
              archive.once('error', onError)
            })
            // Already-compressed video: store, don't deflate.
            archive.append(Readable.fromWeb(response.body), {
              name: `videos/${getDownloadFileName(video, { extension: '.mp4' })}`,
              store: true,
            })
            await entryDone
            processedCount += 1
          } catch (videoError) {
            console.error(`${logPrefix} Failed to add video ${video.id}:`, videoError.message)
            failedCount += 1
            failedNames.push(`videos/${getDownloadFileName(video, { extension: '.mp4' })}`)
          }
        }

        if (videoNote) archive.append(videoNote, { name: 'videos/README.txt' })
        if (partNote) archive.append(partNote, { name: 'README.txt' })
        const missingNote = buildMissingFilesNote(failedNames)
        if (missingNote) archive.append(missingNote, { name: 'MISSING_FILES.txt' })

        await archive.finalize()
      } catch (archiveError) {
        console.error(`${logPrefix} Archive error:`, serializeProviderError('archiver', 'gallery_zip', archiveError))
        archive.abort()
      } finally {
        const duration = Date.now() - routeStart
        console.log(`${logPrefix} finished event=${event.slug} part=${part}/${totalParts} processed=${processedCount} failed=${failedCount} durationMs=${duration}`)
      }
    })()

    return new NextResponse(stream, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(zipFileName)}"`,
        'Cache-Control': 'private, no-store',
        'X-Gallery-Zip-Part': String(part),
        'X-Gallery-Zip-Total-Parts': String(totalParts),
      },
    })
  } catch (error) {
    console.error(`${logPrefix} Unexpected error:`, error)
    return NextResponse.json(
      { error: 'Unable to generate gallery download. Please try again later.' },
      { status: 500 }
    )
  }
}
