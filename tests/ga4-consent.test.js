import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

const consent = vi.hoisted(() => ({ accepted: false }))
vi.mock('@/lib/consent/cookie', () => ({ isConsentAccepted: () => consent.accepted }))

const id = 'G-TEST123456'
const key = 'ga-disable-' + id
let loc, scripts, doc, commands
beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_GA4_MEASUREMENT_ID', id)
  consent.accepted = false
  loc = { pathname: '/es/alternativa-wedshoots', origin: 'https://snaprooms.app',
    hostname: 'snaprooms.app', protocol: 'https:', search: '', hash: '' }
  scripts = []
  commands = []
  doc = { referrer: 'https://www.perplexity.ai/search/private-hint?another=secret',
    createElement: vi.fn(() => ({ remove: vi.fn() })),
    head: { appendChild: vi.fn(s => scripts.push(s)) }, set cookie(v) { this.cookies.push(v) }, cookies: [] }
  vi.stubGlobal('window', { location: loc, gtag: (...args) => commands.push(args) })
  vi.stubGlobal('document', doc)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('GA4 Basic Consent Mode', () => {
  it('does not activate with old consent after a material policy change', async () => {
    const { parseConsentCookie, CONSENT_POLICY_VERSION } = await import('@/lib/consent/state')
    expect(CONSENT_POLICY_VERSION).toBe('v2')
    expect(parseConsentCookie('v1:accepted:' + Math.floor(Date.now() / 1000))).toBe('unknown')
  })

  it('does not add the tag or enqueue any calls before consent', async () => {
    const { syncGa4 } = await import('@/lib/analytics/ga4-client')
    syncGa4()
    expect(scripts).toEqual([])
    expect(commands).toEqual([])
    expect(window[key]).toBe(true)
  })

  it('remains off without a valid stream ID, including CSP changes', async () => {
    vi.stubEnv('NEXT_PUBLIC_GA4_MEASUREMENT_ID', '563581910')
    consent.accepted = true
    const { syncGa4 } = await import('@/lib/analytics/ga4-client')
    const { buildCsp } = await import('@/middleware')
    const { CONSENT_POLICY_VERSION } = await import('@/lib/consent/state')
    syncGa4()
    expect(scripts).toEqual([])
    expect(commands).toEqual([])
    expect(CONSENT_POLICY_VERSION).toBe('v1')
    expect(buildCsp('nonce')).not.toContain('googletagmanager.com')
  })

  it('loads one tag after consent, denies ads, and sends a sanitized landing view', async () => {
    const { syncGa4 } = await import('@/lib/analytics/ga4-client')
    const { buildCsp } = await import('@/middleware')
    loc.search = '?utm_source=chatgpt.com'
    consent.accepted = true
    syncGa4()
    syncGa4()
    expect(scripts).toHaveLength(1)
    expect(scripts[0].src).toBe('https://www.googletagmanager.com/gtag/js?id=' + id)
    expect(scripts[0].referrerPolicy).toBe('no-referrer')
    expect(buildCsp('nonce')).toContain('https://www.googletagmanager.com')
    expect(commands).toEqual([['consent', 'default', expect.objectContaining({ analytics_storage: 'denied' })]])
    scripts[0].onload()
    syncGa4()
    expect(commands).toContainEqual(['consent', 'update', {
      analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    }])
    expect(commands).toContainEqual(['config', id, expect.objectContaining({
      send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
    })])
    const events = commands.filter(([type]) => type === 'event')
    expect(events).toHaveLength(1)
    expect(events[0]).toEqual(['event', 'page_view', expect.objectContaining({
      page_location: 'https://snaprooms.app/es/alternativa-wedshoots',
      page_referrer: 'https://www.perplexity.ai', campaign_source: 'chatgpt.com', send_to: id,
    })])
    expect(JSON.stringify(commands)).not.toContain('private-hint')
    expect(JSON.stringify(commands)).not.toContain('utm_source')
  })

  it('blocks private locations and marketing URLs with arbitrary input', async () => {
    const { syncGa4 } = await import('@/lib/analytics/ga4-client')
    consent.accepted = true
    for (const pathname of ['/event/private', '/en/event/private', '/dashboard', '/photographer-upload/secret', '/es/not-a-page']) {
      loc.pathname = pathname
      syncGa4()
    }
    loc.pathname = '/es'
    loc.search = '?email=not-for-ga@example.invalid'
    syncGa4()
    expect(scripts).toEqual([])
    expect(commands).toEqual([])
  })

  it('checks consent again when the tag finishes loading, disables on private navigation, and clears cookies on withdrawal', async () => {
    const { syncGa4, forgetGa4Consent } = await import('@/lib/analytics/ga4-client')
    consent.accepted = true
    syncGa4()
    consent.accepted = false
    const first = scripts[0]
    forgetGa4Consent()
    expect(first.remove).toHaveBeenCalledOnce()
    first.onload()
    expect(commands.filter(([type]) => type === 'config' || type === 'event')).toEqual([])
    consent.accepted = true
    syncGa4()
    scripts[1].onload()
    loc.pathname = '/es/pricing'
    syncGa4()
    loc.pathname = '/event/private'
    syncGa4()
    expect(window[key]).toBe(true)
    consent.accepted = false
    forgetGa4Consent()
    expect(commands.filter(([type]) => type === 'event')).toHaveLength(2)
    expect(doc.cookies.some(v => v.startsWith('_ga=;'))).toBe(true)
    expect(doc.cookies.some(v => v.startsWith('_ga_TEST123456=;'))).toBe(true)
    expect(commands.filter(([type, action]) => type === 'consent' && action === 'update')).toHaveLength(1)
  })
})
