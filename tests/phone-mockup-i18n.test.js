import { describe, expect, it } from 'vitest'
import { mockupSlug } from '@/components/marketing/phone-mockup'
import { dictionaries } from '@/lib/i18n/dictionaries'

describe('PhoneMockup copy', () => {
  it('builds an ASCII slug from a localized event name', () => {
    expect(mockupSlug('Giulia & Luca')).toBe('giulia-luca')
    expect(mockupSlug('Cliente: Lucía & Pablo')).toBe('cliente-lucia-pablo')
    expect(mockupSlug("Alex's Birthday")).toBe('alex-s-birthday')
  })

  it('has no English mockup strings outside the en dictionary', () => {
    const en = dictionaries.en.landing
    for (const [locale, dict] of Object.entries(dictionaries)) {
      if (locale === 'en') continue
      for (const key of ['mockupScanToUpload', 'mockupInstantUpload', 'mockupEventWedding', 'heroPlanBarLink']) {
        expect(dict.landing[key], `${locale}.${key}`).toBeTruthy()
        expect(dict.landing[key], `${locale}.${key}`).not.toBe(en[key])
      }
    }
  })

  it('keeps the plan bar prices as tokens so EUR/USD visitors see their currency', () => {
    for (const dict of Object.values(dictionaries)) {
      expect(dict.landing.heroPlanBar).toContain('{{price.proEvent}}')
      expect(dict.landing.heroPlanBar).toContain('{{price.weddingPro}}')
    }
  })
})
