/**
 * Multi-part gallery ZIP export.
 *
 * A single synchronous ZIP is bounded by the function's time budget, so a
 * gallery is exported as consecutive parts of at most GALLERY_ZIP_PART_SIZE
 * photos each (stable oldest-first order, so part boundaries do not shift
 * when guests keep uploading). Videos ride in part 1 only (see
 * gallery-zip-videos.js for their own caps). Every photo of the gallery
 * belongs to exactly one part: nothing is silently dropped.
 */

export const GALLERY_ZIP_PART_SIZE = 200

export function countGalleryZipParts(totalPhotos) {
  const safeTotal = Math.max(0, Number(totalPhotos) || 0)
  return Math.max(1, Math.ceil(safeTotal / GALLERY_ZIP_PART_SIZE))
}

/**
 * @param {Object} params
 * @param {number} params.totalPhotos
 * @param {string|null} params.requestedPart - raw `part` query param (1-based)
 * @returns {{ ok: true, part: number, totalParts: number, start: number, end: number } | { ok: false, totalParts: number }}
 */
export function resolveGalleryZipPart({ totalPhotos, requestedPart }) {
  const totalParts = countGalleryZipParts(totalPhotos)
  const raw = requestedPart == null || requestedPart === '' ? '1' : String(requestedPart)
  if (!/^\d+$/.test(raw)) return { ok: false, totalParts }
  const part = Number(raw)
  if (part < 1 || part > totalParts) return { ok: false, totalParts }
  const start = (part - 1) * GALLERY_ZIP_PART_SIZE
  const end = Math.min(start + GALLERY_ZIP_PART_SIZE, Math.max(0, Number(totalPhotos) || 0))
  return { ok: true, part, totalParts, start, end }
}

export function buildZipPartNote({ part, totalParts, start, end, totalPhotos }) {
  if (totalParts <= 1) return null
  return [
    `This is part ${part} of ${totalParts} of the gallery download.`,
    `It contains photos ${start + 1}-${end} of ${totalPhotos} (oldest first).`,
    part === 1 ? 'Videos are included in this part only.' : 'Videos are included in part 1.',
    'Download every part to get the complete gallery.',
    '',
  ].join('\n')
}

export function buildMissingFilesNote(failedNames) {
  if (!failedNames?.length) return null
  return [
    `${failedNames.length} file(s) could not be added to this download because of a temporary error.`,
    'Download this part again, or download them one by one from the gallery:',
    ...failedNames.map((name) => `- ${name}`),
    '',
  ].join('\n')
}
