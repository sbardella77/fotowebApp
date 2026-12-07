/**
 * Single source of truth for the room video product limits, shared by the
 * server (schemas, Mux sync) and the browser (pre-upload checks).
 *
 * Product limit: 60 seconds. The browser rejects anything over
 * MAX_VIDEO_DURATION_SEC + VIDEO_DURATION_CLIENT_SLACK_SEC (metadata rounding);
 * the authoritative check runs after Mux processing with a wider slack for
 * container-duration drift (see DURATION_SLACK_SEC in video-uploads.js).
 */
export const MAX_VIDEO_FILE_SIZE_BYTES = 150 * 1024 * 1024
export const MAX_VIDEO_DURATION_SEC = 60
export const VIDEO_DURATION_CLIENT_SLACK_SEC = 1
export const MAX_VIDEOS_PER_EVENT = 500

export function isVideoDurationOverClientLimit(durationSec) {
  return Number.isFinite(durationSec) && durationSec > MAX_VIDEO_DURATION_SEC + VIDEO_DURATION_CLIENT_SLACK_SEC
}

/** A FAILED video whose measured duration exceeds the cap was refused for length. */
export function isVideoRejectedForLength(photo) {
  return photo?.mediaType === 'VIDEO' && photo.videoStatus === 'FAILED' &&
    typeof photo.durationSec === 'number' && photo.durationSec > MAX_VIDEO_DURATION_SEC
}
