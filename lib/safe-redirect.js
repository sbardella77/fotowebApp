/**
 * Post-login redirect allowlist.
 *
 * Only same-origin paths under approved prefixes are accepted; anything else
 * (absolute URLs, protocol-relative `//host`, backslash tricks such as
 * `/\host` that browsers normalise to `//host`, control characters, unknown
 * paths) falls back to the dashboard. Isomorphic: used by the login page on
 * the server and again in the client right before navigating.
 */

import { LOCALES } from '@/lib/i18n/config'

const DEFAULT_REDIRECT = '/dashboard'
const PROBE_ORIGIN = 'https://snaprooms.invalid'

const isAllowedPath = (pathname) => {
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) return true
  if (pathname === '/pricing') return true
  return LOCALES.some((locale) => pathname === `/${locale}/pricing`)
}

/**
 * @param {unknown} raw
 * @param {string} [fallback]
 * @returns {string} a safe, same-origin relative URL
 */
export function sanitizeInternalRedirect(raw, fallback = DEFAULT_REDIRECT) {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== 'string' || value.length === 0 || value.length > 512) return fallback
  if (!value.startsWith('/') || value.startsWith('//')) return fallback
  // Backslashes and control/whitespace characters are never legitimate here
  // and are the classic ways to smuggle a second host past a prefix check.
  if (/[\\\u0000-\u001f\u007f\s]/.test(value)) return fallback

  let parsed
  try {
    parsed = new URL(value, PROBE_ORIGIN)
  } catch {
    return fallback
  }
  if (parsed.origin !== PROBE_ORIGIN) return fallback
  if (!isAllowedPath(parsed.pathname)) return fallback
  return `${parsed.pathname}${parsed.search}${parsed.hash}`
}
