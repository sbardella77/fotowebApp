import { resolveGuestPhotoUrl } from '@/lib/server/guest-photo-url'
import { toGuestVideoFields } from '@/lib/server/guest-video-fields'

export const toIsoString = (value) => {
  if (!value) {
    return null
  }

  if (typeof value === 'string') {
    return value
  }

  return new Date(value).toISOString()
}

/**
 * Browser URL for an owner/admin view of a photo: the public display
 * derivative when it is READY, otherwise the authenticated media route,
 * which checks the session and redirects to a short-lived URL for the
 * original. Never the original's storage address itself.
 *
 * @param {{id: string, displayDerivativeStatus?: string}|null|undefined} photo raw Photo row
 */
export const ownerPhotoViewUrl = (photo) => {
  if (!photo?.id) return null
  return resolveGuestPhotoUrl(photo) || `/api/media/photos/${encodeURIComponent(photo.id)}/original`
}

/**
 * @param {object} photo raw Prisma Photo row (must still carry
 *   displayDerivativeStatus — call this BEFORE any other step strips that
 *   field).
 * @param {{guestSafe?: boolean, internal?: boolean}} [options]
 *   - guestSafe (default true — fail closed) replaces `url` with
 *     resolveGuestPhotoUrl(...): the guest-safe derivative URL, or null for
 *     anything not READY.
 *   - guestSafe: false is for an already-authenticated owner/admin view:
 *     `url` becomes ownerPhotoViewUrl(...), never the original's storage
 *     address. Never based on a client-supplied flag.
 *   - internal: true keeps the original storage URL in `url`. ONLY for
 *     server-side storage operations (deleting the original); a record built
 *     this way must never be sent to a browser.
 */
export const normalizePhotoRecord = (photo, { guestSafe = true, internal = false } = {}) => {
  // uploadActorType is server-side analytics attribution metadata, never
  // meant for the public Photo API surface (Guest Room, gallery listings).
  // Admin/analytics aggregation queries Postgres directly instead.
  //
  // displayDerivativeStatus (see DisplayDerivativeStatus in
  // prisma/schema.prisma) is internal EXIF-safe-delivery bookkeeping —
  // never meant for any Photo API response, guest or owner/admin alike.
  // It is consumed right here (guestSafe path) to compute the safe `url`
  // and then discarded either way. Server-side code that needs the raw
  // status for its own purposes (ensurePhotoDisplayDerivative) reads the
  // Prisma row directly, before normalization.
  //
  // storedName is the last segment of the original's Blob pathname
  // (events/{slug}/{storedName}). With the public slug and the store origin
  // visible in every derivative URL, it is enough to rebuild the
  // full-resolution, EXIF/GPS-bearing original — so a guest DTO never
  // carries it. Owner-authenticated (guestSafe: false) DTOs keep it.
  const { uploadActorType, displayDerivativeStatus, url, muxUploadId, muxAssetId, muxPlaybackId, videoStatus, durationSec, storedName, ...publicPhoto } = photo
  if (!guestSafe && storedName !== undefined) {
    publicPhoto.storedName = storedName
  }

  // Videos: the `mux://` storage reference is never a browser URL, for
  // guests and owners alike — everyone gets the Mux rendition fields.
  if (photo.mediaType === 'VIDEO') {
    return {
      ...publicPhoto,
      ...toGuestVideoFields({ videoStatus, muxPlaybackId, durationSec }),
      createdAt: toIsoString(photo.createdAt),
      updatedAt: toIsoString(photo.updatedAt),
    }
  }

  return {
    ...publicPhoto,
    url: internal
      ? url
      : guestSafe
        ? resolveGuestPhotoUrl({ id: photo.id, displayDerivativeStatus })
        : ownerPhotoViewUrl({ id: photo.id, displayDerivativeStatus }),
    createdAt: toIsoString(photo.createdAt),
    updatedAt: toIsoString(photo.updatedAt),
  }
}

export const normalizePrivateAssetRecord = (asset) => ({
  ...asset,
  createdAt: toIsoString(asset.createdAt),
  updatedAt: toIsoString(asset.updatedAt),
})

/**
 * Private-delivery asset as sent to a browser: the storage `url` is replaced
 * by the authenticated download route, which redirects the event owner to a
 * short-lived URL. The repository record keeps `url` for server-side use.
 */
export const toClientPrivateAsset = (asset) => {
  if (!asset) return asset
  const { url, ...rest } = asset
  return { ...rest, downloadUrl: `/api/media/private-assets/${encodeURIComponent(asset.id)}/download` }
}

export const normalizeEventMomentRecord = (moment) => ({
  ...moment,
  createdAt: toIsoString(moment.createdAt),
  updatedAt: toIsoString(moment.updatedAt),
})

/**
 * @param {{guestSafe?: boolean}} options guestSafe (default true) is
 *   threaded to normalizePhotoRecord for every photo in `photos`. It does
 *   NOT affect `latestPhotoUrl` — callers compute that separately (from a
 *   raw, unnormalized photo) and must apply the same guest-safety
 *   decision themselves; see prisma-gallery-repository.js.
 */
export const normalizeEventRecord = ({ event, photos = [], photoCount = 0, latestPhotoUrl = null, privateAssets = [], moments = [], guestSafe = true }) => ({
  ...event,
  createdAt: toIsoString(event.createdAt),
  updatedAt: toIsoString(event.updatedAt),
  photoCount,
  latestPhotoUrl,
  photos: photos.map((photo) => normalizePhotoRecord(photo, { guestSafe })),
  privateAssets: privateAssets.map(normalizePrivateAssetRecord),
  moments: moments.map(normalizeEventMomentRecord),
})
