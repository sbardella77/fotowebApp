import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { UNVERIFIED_PHOTO_LIMIT } from '@/lib/email-verification'
import { FREE_RETENTION_DAYS } from '@/lib/event-retention'

// The FAQ answers quote real limits. If a limit changes in code, these fail
// so the copy is updated in the same PR.
const ROOT = resolve(import.meta.dirname, '..')
const FREE_PHOTO_LIMIT = Number(readFileSync(resolve(ROOT, 'lib/server/entitlements.js'), 'utf8').match(/const FREE_PHOTO_LIMIT = (\d+)/)[1])
const DELETION_GRACE_DAYS = 15

describe('FAQ split: upload window, visibility, retention, expiry', () => {
  it.each(Object.keys(dictionaries))('%s: home and pricing carry the separate answers with the real numbers', (locale) => {
    const { landing, pricing, wedding } = dictionaries[locale]
    for (const text of [landing.faq5Answer, pricing.pricingFaq11Answer]) {
      expect(text).toContain(String(FREE_PHOTO_LIMIT))
      expect(text).toContain(String(UNVERIFIED_PHOTO_LIMIT))
    }
    for (const text of [landing.faq10Answer, pricing.pricingFaq6Answer]) {
      expect(text).toContain(String(FREE_RETENTION_DAYS))
      expect(text).toContain('12')
      expect(text).toContain('24')
    }
    for (const text of [landing.faq11Answer, pricing.pricingFaq10Answer]) {
      expect(text).toContain(String(DELETION_GRACE_DAYS))
    }
    expect(landing.faq3Answer.length).toBeGreaterThan(0)

    // Wedding: no absolute claims that are false on Free.
    expect(wedding.faq3Answer).toContain(String(FREE_PHOTO_LIMIT))
    expect(wedding.faq6Answer).toContain('{{price.weddingPro}}')
    expect(wedding.faq5Answer).toMatch(/ZIP/)
    expect(wedding.faq2Answer).not.toMatch(/PDF/)
  })

  it('home and pricing render the new questions', () => {
    const home = readFileSync(resolve(ROOT, 'components/landing-page.jsx'), 'utf8')
    for (const k of ['faq5', 'faq10', 'faq11']) expect(home).toContain(`t.${k}Question`)
    const pricing = readFileSync(resolve(ROOT, 'components/pricing-page.jsx'), 'utf8')
    for (const k of ['pricingFaq10', 'pricingFaq11']) expect(pricing).toContain(`t.${k}Question`)
  })
})

describe('privacy answers do not present a forwardable link as authenticated access', () => {
  it.each(Object.keys(dictionaries))('%s', (locale) => {
    const d = dictionaries[locale]
    for (const text of [d.corporate.faq3Answer, d.privateParty.faq4Answer]) {
      expect(text).not.toMatch(/completely private|komplett privat|completamente privat|totalement privé|complètement privé|totalmente privad|completamente privad/i)
    }
  })
})
