/**
 * Client side of the multi-part gallery ZIP export
 * (GET /api/download/gallery, see lib/server/gallery-zip-parts.js).
 *
 * Asks the server how many parts the gallery has, then downloads them one
 * after the other so the whole gallery is delivered, never a truncated one.
 */

const galleryUrl = (slug, params) => {
  const search = new URLSearchParams({ eventSlug: slug, ...params })
  return `/api/download/gallery?${search.toString()}`
}

const saveResponseAsFile = async (response, fallbackName) => {
  const blob = await response.blob()
  const url = window.URL.createObjectURL(blob)
  const contentDisposition = response.headers.get('content-disposition')
  const fileNameMatch = contentDisposition?.match(/filename="([^"]+)"/)
  const fileName = fileNameMatch ? decodeURIComponent(fileNameMatch[1]) : fallbackName
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.URL.revokeObjectURL(url)
}

/**
 * @param {string} slug
 * @param {Object} [options]
 * @param {string} [options.fallbackName] - file name if the server sends none
 * @param {(summary: object) => void} [options.onSummary] - called once before the first part
 * @param {(part: number, totalParts: number) => void} [options.onPart] - called before each part
 * @param {typeof fetch} [options.fetchImpl]
 * @returns {Promise<{ status: 'ok', photoCount: number, videoCount: number, totalParts: number } | { status: 'locked' }>}
 *   Throws on any other failure.
 */
export async function downloadGalleryZip(slug, { fallbackName, onSummary, onPart, fetchImpl = fetch } = {}) {
  const summaryResponse = await fetchImpl(galleryUrl(slug, { summary: '1' }))
  if (summaryResponse.status === 403) return { status: 'locked' }
  if (!summaryResponse.ok) throw new Error(`Download summary failed: ${summaryResponse.status}`)
  const summary = await summaryResponse.json()
  const totalParts = Math.max(1, Number(summary.totalParts) || 1)
  onSummary?.({ ...summary, totalParts })

  const baseName = (fallbackName || `${slug}_gallery`).replace(/\.zip$/i, '')
  for (let part = 1; part <= totalParts; part++) {
    onPart?.(part, totalParts)
    const response = await fetchImpl(galleryUrl(slug, { part: String(part) }))
    if (response.status === 403) return { status: 'locked' }
    if (!response.ok) throw new Error(`Download part ${part}/${totalParts} failed: ${response.status}`)
    await saveResponseAsFile(
      response,
      totalParts > 1 ? `${baseName}_part-${part}-of-${totalParts}.zip` : `${baseName}.zip`
    )
  }

  return { status: 'ok', photoCount: summary.photoCount, videoCount: summary.videoCount, totalParts }
}
