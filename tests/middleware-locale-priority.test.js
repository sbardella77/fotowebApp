import { describe, it, expect } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy as middleware } from '@/proxy'
import { LOCALES, LOCALE_COOKIE_NAME, LOCALE_CHOICE_COOKIE_NAME } from '@/lib/i18n/config'

function makeRequest({ path = '/', acceptLanguage, country, cookieLocale, choiceLocale } = {}) {
  const headers = {}
  if (acceptLanguage) headers['accept-language'] = acceptLanguage
  if (country) headers['x-vercel-ip-country'] = country
  const cookies = []
  if (cookieLocale) cookies.push(`${LOCALE_COOKIE_NAME}=${cookieLocale}`)
  if (choiceLocale) cookies.push(`${LOCALE_CHOICE_COOKIE_NAME}=${choiceLocale}`)
  if (cookies.length) headers['cookie'] = cookies.join('; ')

  return new NextRequest(new URL(path, 'https://snaprooms.app'), { headers })
}

function redirectedLocale(response) {
  expect(response.status).toBe(307)
  const location = new URL(response.headers.get('location'))
  return location.pathname.split('/')[1]
}

describe('root locale follows the visitor country, English when we lack its language', () => {
  it('Germany opens in German even with an Italian browser', () => {
    const response = middleware(makeRequest({ acceptLanguage: 'it-IT,it;q=0.9', country: 'DE' }))
    expect(redirectedLocale(response)).toBe('de')
  })

  it('Germany opens in German even when the last page visited was Italian (NEXT_LOCALE=it)', () => {
    const response = middleware(makeRequest({ cookieLocale: 'it', acceptLanguage: 'it-IT', country: 'DE' }))
    expect(redirectedLocale(response)).toBe('de')
  })

  it.each([['IT', 'it'], ['AT', 'de'], ['CH', 'de'], ['FR', 'fr'], ['ES', 'es'], ['MX', 'es'], ['BR', 'pt-BR'], ['PT', 'pt-BR'], ['US', 'en'], ['GB', 'en']])(
    'country %s opens in %s',
    (country, locale) => {
      expect(redirectedLocale(middleware(makeRequest({ acceptLanguage: 'ja-JP', country })))).toBe(locale)
    }
  )

  it.each(['NL', 'PL', 'JP', 'SE'])('country %s (no SnapRooms language) opens in English, whatever the browser says', (country) => {
    const response = middleware(makeRequest({ acceptLanguage: 'it-IT,de;q=0.8', country }))
    expect(redirectedLocale(response)).toBe('en')
  })

  it('a language picked in the switcher wins over the country', () => {
    const response = middleware(makeRequest({ choiceLocale: 'it', country: 'DE', acceptLanguage: 'de-DE' }))
    expect(redirectedLocale(response)).toBe('it')
  })

  it('an invalid switcher cookie is ignored', () => {
    const response = middleware(makeRequest({ choiceLocale: 'xx', country: 'FR' }))
    expect(redirectedLocale(response)).toBe('fr')
  })

  it('without a country, the browser language decides', () => {
    expect(redirectedLocale(middleware(makeRequest({ acceptLanguage: 'de-DE,de;q=0.9' })))).toBe('de')
    expect(redirectedLocale(middleware(makeRequest({ acceptLanguage: 'it-IT', country: 'XX' })))).toBe('it')
  })

  it('missing Accept-Language and unresolvable geo-IP falls back to the default locale', () => {
    const request = makeRequest({})
    const response = middleware(request)
    expect(redirectedLocale(response)).toBe('en')
  })

  it('an unsupported browser language and unresolvable geo-IP falls back to the default locale', () => {
    const request = makeRequest({ acceptLanguage: 'ja-JP,ja;q=0.9' })
    const response = middleware(request)
    expect(redirectedLocale(response)).toBe('en')
  })

  it('honors Accept-Language quality weights, picking the highest-q supported locale', () => {
    const request = makeRequest({ acceptLanguage: 'ja;q=0.9,de;q=0.5,en;q=0.3' })
    const response = middleware(request)
    expect(redirectedLocale(response)).toBe('de')
  })

  it.each(LOCALES)('locale-prefixed URL /%s is left untouched (no redirect)', (locale) => {
    const request = makeRequest({ path: `/${locale}`, acceptLanguage: 'ja-JP', country: 'DE' })
    const response = middleware(request)
    expect(response.status).not.toBe(307)
    expect(response.headers.get('location')).toBeNull()
  })

  it('locale-prefixed URL sets the locale cookie instead of redirecting', () => {
    const request = makeRequest({ path: '/de/pricing' })
    const response = middleware(request)
    expect(response.status).not.toBe(307)
    const cookie = response.cookies.get(LOCALE_COOKIE_NAME)
    expect(cookie?.value).toBe('de')
  })

  it.each(['/dashboard', '/admin', '/event/abc123', '/photographer-upload', '/api/health'])(
    'private route %s is never redirected or locale-prefixed',
    (path) => {
      const request = makeRequest({ path, acceptLanguage: 'de-DE', country: 'DE' })
      const response = middleware(request)
      expect(response.status).not.toBe(307)
      expect(response.headers.get('location')).toBeNull()
    }
  )

  it('dashboard login routing is left untouched regardless of locale signals', () => {
    const request = makeRequest({ path: '/dashboard/login', acceptLanguage: 'de-DE', country: 'US' })
    const response = middleware(request)
    expect(response.status).not.toBe(307)
    expect(response.headers.get('location')).toBeNull()
  })
})

describe('the language switcher records an explicit choice', async () => {
  const { readFileSync } = await import('fs')
  const { resolve } = await import('path')
  it('both switcher paths (link and in-app) call rememberLocaleChoice', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../components/language-switcher.jsx'), 'utf8')
    expect(src.match(/rememberLocaleChoice\(/g)?.length).toBe(2)
  })
})
