import { isConsentAccepted } from '@/lib/consent/cookie'
import { LOCALES, LOCALIZED_PUBLIC_PATHS } from '@/lib/i18n/config'
import { GA4_MEASUREMENT_ID } from './ga4-config'

const editorialPaths = new Set([
  '/en/wedding-guest-photos-guide', '/en/wedshoots-alternative',
  '/es/guia-fotos-invitados-boda', '/es/alternativa-wedshoots',
  '/it/guida-foto-invitati-matrimonio', '/it/alternativa-wedshoots',
])

// Exact allowlist: never send account, dashboard, gallery, invitation, or upload paths.
export function isGa4MarketingPath(pathname) {
  if (typeof pathname !== 'string') return false
  if (editorialPaths.has(pathname)) return true
  const parts = pathname.split('/')
  return parts[0] === '' && LOCALES.includes(parts[1]) &&
    ((parts.length === 2) ||
      (parts.length === 3 && LOCALIZED_PUBLIC_PATHS.includes('/' + parts[2])))
}

function referrerOrigin(raw, origin) {
  try {
    const url = new URL(raw)
    return /^https?:$/.test(url.protocol) && url.origin !== origin ? url.origin : ''
  } catch {
    return ''
  }
}

// Do not initialize on a marketing URL that may carry arbitrary user input.
const assistantSources = new Set(['chatgpt.com', 'perplexity.ai', 'copilot.microsoft.com',
  'claude.ai', 'gemini.google.com', 'grok.com'])
function isSafeLocation(location) {
  if (location.hash) return false
  let seen = false
  for (const [key, value] of new URLSearchParams(location.search)) {
    if (seen || key !== 'utm_source' || !assistantSources.has(value)) return false
    seen = true
  }
  return true
}

const denyAds = {
  ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
}
let script = null
let ready = false
let configured = false
let lastPage = ''

function eligible() {
  return Boolean(GA4_MEASUREMENT_ID) && typeof window !== 'undefined' &&
    isConsentAccepted() && isGa4MarketingPath(window.location.pathname) && isSafeLocation(window.location)
}

function initializeScript() {
  window.dataLayer ||= []
  window.gtag ||= function () { window.dataLayer.push(arguments) }
  window.gtag('consent', 'default', { ...denyAds, analytics_storage: 'denied' })

  const element = document.createElement('script')
  element.async = true
  element.referrerPolicy = 'no-referrer'
  element.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA4_MEASUREMENT_ID
  element.onload = () => {
    if (script !== element) return
    ready = true
    syncGa4()
  }
  element.onerror = () => {
    if (script !== element) return
    element.remove()
    script = null
  }
  script = element
  document.head.appendChild(element)
}

export function syncGa4() {
  if (!GA4_MEASUREMENT_ID || typeof window === 'undefined') return
  const key = 'ga-disable-' + GA4_MEASUREMENT_ID
  if (!eligible()) {
    window[key] = true
    lastPage = ''
    return
  }
  if (!script) {
    initializeScript()
    return
  }
  if (!ready) return

  window[key] = false
  const page = window.location.origin + window.location.pathname
  if (page === lastPage) return
  const referrer = lastPage || referrerOrigin(document.referrer, window.location.origin)
  const assistantSource = new URLSearchParams(window.location.search).get('utm_source')
  const fields = { page_location: page, page_referrer: referrer || window.location.origin,
    ignore_referrer: !referrer }
  if (!configured && assistantSource) {
    fields.campaign_source = assistantSource
    fields.campaign_medium = 'referral'
  }
  if (!configured) {
    window.gtag('consent', 'update', { ...denyAds, analytics_storage: 'granted' })
    window.gtag('js', new Date())
    window.gtag('config', GA4_MEASUREMENT_ID, {
      ...fields, send_page_view: false, allow_google_signals: false,
      allow_ad_personalization_signals: false, cookie_domain: window.location.hostname,
      cookie_expires: 90 * 24 * 60 * 60, cookie_update: false,
    })
    configured = true
  }
  window.gtag('set', fields)
  window.gtag('event', 'page_view', { ...fields, send_to: GA4_MEASUREMENT_ID })
  lastPage = page
}

export function forgetGa4Consent() {
  if (!GA4_MEASUREMENT_ID || typeof window === 'undefined') return
  // Basic mode: do not send a denial or a cookieless ping on withdrawal.
  window['ga-disable-' + GA4_MEASUREMENT_ID] = true
  lastPage = ''
  if (script && !ready) {
    script.remove()
    script = null
  }
  const measurementCookie = '_ga_' + GA4_MEASUREMENT_ID.slice(2)
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  for (const name of ['_ga', measurementCookie]) {
    const assignment = name + '=; Path=/; Max-Age=0; SameSite=Lax' + secure
    document.cookie = assignment
    document.cookie = assignment + '; Domain=' + window.location.hostname
  }
}
