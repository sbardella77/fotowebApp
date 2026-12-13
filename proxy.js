import { NextResponse } from 'next/server'
import { PROMO_COOKIE_NAME } from '@/lib/promo-code'
import { GA4_ENABLED } from '@/lib/analytics/ga4-config'
import {
  LOCALES,
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  LOCALE_CHOICE_COOKIE_NAME,
  COUNTRY_LOCALES,
  LOCALIZED_PUBLIC_PATHS,
  PRIVATE_PATH_PREFIXES,
} from '@/lib/i18n/config'

// CSP nonce hardening: script-src previously needed 'unsafe-inline' to allow
// the one inline <script> in app/layout.js (a DataCloneError suppressor).
// Generating a per-request nonce here — and only here, since it must differ
// on every request — lets script-src drop 'unsafe-inline' entirely. The
// static Content-Security-Policy in next.config.js was removed for the same
// reason: a second, static CSP header would still allow 'unsafe-inline' via
// CSP's "multiple policies are ANDed, but 'unsafe-inline' is only ignored
// within a policy that itself defines a nonce/hash" rule.
export function buildCsp(nonce) {
  return [
    "default-src 'self'",
    // Cloudflare Turnstile (bot check on room creation): its loader script
    // and the challenge iframe both come from challenges.cloudflare.com.
    `script-src 'self' 'nonce-${nonce}' https://challenges.cloudflare.com${GA4_ENABLED ? ' https://www.googletagmanager.com' : ''}`,
    "frame-src https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://api.fontshare.com",
    "font-src 'self' https://fonts.gstatic.com https://api.fontshare.com",
    "img-src 'self' blob: data: https:",
    "connect-src 'self' https:",
    // Room videos are played straight from Mux's re-encoded MP4 rendition.
    "media-src 'self' blob: https://stream.mux.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

/**
 * SnapRooms locale middleware.
 *
 * - Skips API, static assets, and private app routes.
 * - If the URL already has a valid locale prefix, sets the cookie and continues.
 * - Otherwise detects the best locale and redirects to the locale-prefixed URL.
 * - Every HTML-rendering response carries a fresh CSP nonce, forwarded to
 *   Server Components via the x-nonce request header and echoed back in the
 *   Content-Security-Policy response header.
 */
/**
 * A shared link like /it/pricing?promo=WEDDING15 remembers the code for 30
 * days, so it survives sign-up and room creation and is applied at the
 * Wedding Pro checkout (see app/api/stripe/checkout-session). Whether the
 * code is real is checked against Stripe there, never here.
 */
function withPromoCookie(request, response) {
  const raw = request.nextUrl.searchParams.get('promo')
  if (!raw || !response?.cookies) return response
  const code = raw.trim().toUpperCase()
  if (!/^[A-Z0-9]{3,40}$/.test(code)) return response
  response.cookies.set(PROMO_COOKIE_NAME, code, {
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
    sameSite: 'lax',
    httpOnly: true,
    secure: request.nextUrl.protocol === 'https:',
  })
  return response
}

export function proxy(request) {
  return withPromoCookie(request, routeRequest(request))
}

function routeRequest(request) {
  const { pathname } = request.nextUrl

  // Skip static files and Next.js internals — not HTML, no nonce/CSP needed.
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/icon-') ||
    pathname.startsWith('/apple-icon') ||
    pathname.startsWith('/snaprooms-logo') ||
    pathname.match(/\.(?:jpg|jpeg|png|svg|gif|ico|css|js|woff|woff2|ttf|json|webmanifest)$/)
  ) {
    return NextResponse.next()
  }

  const nonce = crypto.randomUUID().replace(/-/g, '')
  const csp = buildCsp(nonce)
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)

  function withCsp(response) {
    response.headers.set('Content-Security-Policy', csp)
    return response
  }

  // Skip private / auth / app routes entirely (still HTML — still needs the nonce/CSP).
  if (PRIVATE_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return withCsp(NextResponse.next({ request: { headers: requestHeaders } }))
  }

  // Check if path already starts with a supported locale
  const firstSegment = pathname.split('/')[1]
  const hasLocalePrefix = LOCALES.includes(firstSegment)

  if (hasLocalePrefix) {
    // Persist explicit locale choice in a cookie
    const response = withCsp(NextResponse.next({ request: { headers: requestHeaders } }))
    response.cookies.set(LOCALE_COOKIE_NAME, firstSegment, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
      secure: request.nextUrl.protocol === 'https:',
    })
    return response
  }

  // Only redirect known public marketing pages; leave unknown paths alone
  // to avoid breaking dynamic links or future routes.
  const isKnownPublicPath = LOCALIZED_PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  )
  if (!isKnownPublicPath) {
    return withCsp(NextResponse.next({ request: { headers: requestHeaders } }))
  }

  // Redirect to locale-prefixed path, preserving query params. No body is
  // rendered, so no nonce/CSP is needed on the redirect response itself.
  const newUrl = request.nextUrl.clone()

  // Deep unprefixed paths (/pricing, /wedding-photo-sharing, …) are legacy
  // URLs from before locale prefixes. A temporary, visitor-dependent 307 led
  // Google to keep them as canonical over /en/… ("Duplicate without
  // user-selected canonical"), so they now move permanently to the
  // x-default locale. Only the bare root still negotiates the visitor's
  // language, and stays temporary because its target varies per visitor.
  if (pathname !== '/') {
    newUrl.pathname = `/${DEFAULT_LOCALE}${pathname}`
    return NextResponse.redirect(newUrl, 308)
  }

  newUrl.pathname = `/${detectLocale(request)}${pathname}`
  return NextResponse.redirect(newUrl)
}

function detectLocale(request) {
  // 1. A language the visitor picked in the switcher.
  const choice = request.cookies.get(LOCALE_CHOICE_COOKIE_NAME)?.value
  if (choice && LOCALES.includes(choice)) return choice

  // 2. The visitor's country: its language when we have it, otherwise
  // English. Browser language and the last-visited-page cookie are not
  // consulted when the country is known.
  const country = (
    request.headers.get('x-vercel-ip-country') ||
    request.headers.get('cf-ipcountry') ||
    ''
  ).toUpperCase()
  if (/^[A-Z]{2}$/.test(country) && country !== 'XX') {
    return COUNTRY_LOCALES[country] || DEFAULT_LOCALE
  }

  // 3. No country (local dev, unknown network): browser language.
  const acceptLanguage = request.headers.get('accept-language')
  if (acceptLanguage) {
    const languages = acceptLanguage
      .split(',')
      .map((part) => {
        const [lang, q = '1'] = part.trim().split(';q=')
        return {
          code: lang.trim().toLowerCase(),
          q: parseFloat(q),
        }
      })
      .sort((a, b) => b.q - a.q)

    for (const { code } of languages) {
      const match = matchAcceptLanguageCode(code)
      if (match) return match
    }
  }

  // 4. Default fallback
  return DEFAULT_LOCALE
}

/**
 * Match a single lowercased Accept-Language tag against LOCALES: exact tag
 * match first (so a region-qualified entry like "pt-BR" can match "pt-br"
 * exactly), then fall back to primary-subtag match (so a bare "pt" or a
 * "pt-PT" request still resolves to our only Portuguese variant instead of
 * falling through to English).
 */
function matchAcceptLanguageCode(code) {
  const exact = LOCALES.find((l) => l.toLowerCase() === code)
  if (exact) return exact

  const primary = code.split('-')[0]
  return LOCALES.find((l) => l.toLowerCase().split('-')[0] === primary) || null
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
}
