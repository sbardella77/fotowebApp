/**
 * Reads a local video file's duration from its metadata, in the browser.
 * Resolves null when it cannot be determined (unsupported codec, timeout):
 * the server-side check after processing stays authoritative.
 */
export function readVideoDurationSec(file, { timeoutMs = 5000 } = {}) {
  if (typeof document === 'undefined' || !file) return Promise.resolve(null)
  return new Promise((resolve) => {
    const video = document.createElement('video')
    const url = URL.createObjectURL(file)
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
      resolve(value)
    }
    const timer = setTimeout(() => finish(null), timeoutMs)
    video.preload = 'metadata'
    video.muted = true
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) ? video.duration : null)
    video.onerror = () => finish(null)
    video.src = url
  })
}
