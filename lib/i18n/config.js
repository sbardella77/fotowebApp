/**
 * I18n configuration for SnapRooms.
 *
 * Supported locales: English, German, Italian, French, Spanish, Brazilian
 * Portuguese. Default fallback is always English.
 */

export const LOCALES = ['en', 'de', 'it', 'fr', 'es', 'pt-BR']
export const DEFAULT_LOCALE = 'en'
export const LOCALE_COOKIE_NAME = 'NEXT_LOCALE'

/**
 * Set only when the visitor picks a language in the language switcher.
 * NEXT_LOCALE above follows every locale-prefixed page view (a Google
 * result in Italian sets it to "it"), so it is not a choice and must not
 * decide where the bare root sends the visitor; this cookie is.
 */
export const LOCALE_CHOICE_COOKIE_NAME = 'SR_LOCALE_CHOICE'

/**
 * Country (ISO 3166-1 alpha-2, as sent by x-vercel-ip-country) to the
 * locale opened at the bare root. A country that is not listed opens in
 * DEFAULT_LOCALE (English).
 */
export const COUNTRY_LOCALES = {
  IT: 'it', SM: 'it', VA: 'it',
  DE: 'de', AT: 'de', CH: 'de', LI: 'de',
  FR: 'fr', MC: 'fr',
  ES: 'es', MX: 'es', AR: 'es', CO: 'es', CL: 'es', PE: 'es', VE: 'es', EC: 'es',
  GT: 'es', CU: 'es', BO: 'es', DO: 'es', HN: 'es', PY: 'es', SV: 'es', NI: 'es',
  CR: 'es', PA: 'es', UY: 'es',
  BR: 'pt-BR', PT: 'pt-BR', AO: 'pt-BR', MZ: 'pt-BR',
}

/**
 * Public marketing page paths that should be locale-prefixed.
 * These are checked by middleware for autoredirect.
 */
export const LOCALIZED_PUBLIC_PATHS = [
  '/',
  '/pricing',
  '/wedding-photo-sharing',
  '/birthday-photo-sharing',
  '/private-party-photo-sharing',
  '/corporate-event-photo-sharing',
  '/for-wedding-photographers',
  '/for-event-planners',
  '/privacy',
  '/terms',
  '/commercial-license',
]

/**
 * Paths that must never be touched by locale middleware.
 */
export const PRIVATE_PATH_PREFIXES = [
  '/api',
  '/_next',
  '/dashboard',
  '/admin',
  '/event',
  '/photographer-upload',
  '/favicon',
  '/icon-',
  '/apple-icon',
  '/snaprooms-logo',
]

/**
 * Locale display labels.
 */
export const LOCALE_LABELS = {
  en: 'English',
  de: 'Deutsch',
  it: 'Italiano',
  fr: 'Français',
  es: 'Español',
  'pt-BR': 'Português (Brasil)',
}

/**
 * Build the locale-prefixed URL for a known public marketing path.
 * Every locale (including the default 'en') is always prefixed, matching
 * the canonical/hreflang URLs each page already emits via generateMetadata.
 * Internal links and the sitemap should use this instead of a bare path,
 * so they resolve directly to a 200 instead of round-tripping through the
 * locale-detection redirect in middleware.js.
 */
export function localizedPath(locale, path = '') {
  const safeLocale = LOCALES.includes(locale) ? locale : DEFAULT_LOCALE
  if (!path || path === '/') return `/${safeLocale}`
  return `/${safeLocale}${path}`
}
