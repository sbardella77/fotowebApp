import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { sanitizeInternalRedirect } from '@/lib/safe-redirect'
import { resolvePricingCtaState } from '@/lib/pricing-cta-state'

describe('sanitizeInternalRedirect', () => {
  it.each([
    '/dashboard',
    '/dashboard?upgrade=professional&from=pricing&billing=annual',
    '/dashboard/settings',
    '/pricing?plan=pro-event',
    '/it/pricing?plan=wedding-pro',
    '/pt-BR/pricing',
  ])('keeps approved internal destination %s', (value) => {
    expect(sanitizeInternalRedirect(value)).toBe(value)
  })

  it.each([
    undefined, null, '', 42, 'dashboard',
    'https://evil.example/dashboard', '//evil.example/dashboard', '/\\evil.example', '/\\/evil.example',
    '/%5Cevil.example', '/dashboard\n', ' /dashboard', '/admin', '/api/owner/session', '/xx/pricing',
    'javascript:alert(1)', '/dashboardevil',
  ])('falls back to /dashboard for %s', (value) => {
    expect(sanitizeInternalRedirect(value)).toBe('/dashboard')
  })

  it('takes the first value when a param is repeated', () => {
    expect(sanitizeInternalRedirect(['/pricing', '//evil'])).toBe('/pricing')
  })

  it('every anonymous pricing CTA destination survives the login allowlist unchanged', () => {
    for (const intent of ['pro-event', 'wedding-pro', 'professional']) {
      for (const billingInterval of ['monthly', 'annual']) {
        const { href } = resolvePricingCtaState({ authenticated: false, intent, billingInterval })
        const target = new URLSearchParams(href.split('?')[1]).get('redirect')
        expect(sanitizeInternalRedirect(target)).toBe(target)
      }
    }
  })
})

describe('login + dashboard wiring (source contract)', () => {
  const read = (rel) => readFileSync(resolve(import.meta.dirname, '..', rel), 'utf8')

  it('login page reads `redirect` (and legacy `next`) through the allowlist', () => {
    const page = read('app/dashboard/login/page.js')
    expect(page).toContain('sanitizeInternalRedirect(searchParams?.redirect ?? searchParams?.next)')
    expect(read('app/dashboard/login/page-client.js')).toContain('router.push(sanitizeInternalRedirect(redirect))')
  })

  it('dashboard opens the Professional checkout with the interval from the deep link', () => {
    const dashboard = read('app/dashboard/page.js')
    expect(dashboard).toContain("params.get('upgrade') !== 'professional'")
    expect(dashboard).toContain("preselectedBillingInterval: params.get('billing') === 'annual' ? 'annual' : 'monthly'")
  })
})
