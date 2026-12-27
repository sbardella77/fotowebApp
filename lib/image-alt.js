/**
 * Localized alt text for marketing photos. One description per photo lives
 * in the `landing.imageAlt` dictionary, keyed by the base file name, so the
 * card/thumb/square crops of the same photo share it on every page.
 */

// Crops that reuse another photo's subject.
const ALIASES = {
  'usecase-corporate': 'corporate-celebration',
  'usecase-photographer': 'photographer-shooting',
}

/** '/marketing-placeholder/wedding-couple-card.jpg' → 'wedding-couple' */
export function photoKey(src) {
  const base = String(src || '')
    .split('/')
    .pop()
    .replace(/\.(jpe?g|png|webp|avif)$/i, '')
    .replace(/-(card|thumb|square)$/, '')
  return ALIASES[base] || base
}

/** Alt text for a photo, or '' (decorative) when none is defined. */
export function imageAlt(tLanding, src) {
  return tLanding?.imageAlt?.[photoKey(src)] || ''
}
