/**
 * Guest demo (/[locale]/demo): a local simulation of the room upload queue.
 * Nothing here touches the network. Files picked by the visitor are shown
 * from object URLs and are never sent or stored.
 *
 * Status flow mirrors the real room: sending -> visible for photos,
 * sending -> processing -> visible for videos (Mux transcoding).
 */

export const DEMO_MAX_FILES = 10
export const DEMO_SEND_MS = 1200
export const DEMO_PROCESS_MS = 2500

export const DEMO_STATUS = Object.freeze({
  SENDING: 'sending',
  PROCESSING: 'processing',
  VISIBLE: 'visible',
})

export function demoMediaKind(file) {
  const type = String(file?.type || '')
  if (type.startsWith('image/')) return 'photo'
  if (type.startsWith('video/')) return 'video'
  return null
}

/**
 * Split a picked FileList into the files the demo will show (images and
 * videos, at most `max`) and tell whether some were left out.
 */
export function selectDemoFiles(files, max = DEMO_MAX_FILES) {
  const media = Array.from(files || []).filter((file) => demoMediaKind(file) !== null)
  return { accepted: media.slice(0, max), overLimit: media.length > max }
}

export function nextDemoStatus(item) {
  if (item.status === DEMO_STATUS.SENDING) {
    return item.kind === 'video' ? DEMO_STATUS.PROCESSING : DEMO_STATUS.VISIBLE
  }
  return DEMO_STATUS.VISIBLE
}

/** Counts shown under the gallery: sample media are always published. */
export function demoGalleryCounts(items, sampleCount) {
  let published = sampleCount
  let processing = 0
  for (const item of items) {
    if (item.status === DEMO_STATUS.VISIBLE) published += 1
    else if (item.status === DEMO_STATUS.PROCESSING) processing += 1
  }
  return { published, processing }
}
