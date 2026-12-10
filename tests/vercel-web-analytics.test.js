import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { stripUrlSecrets } from '@/components/vercel-web-analytics'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { LOCALES } from '@/lib/i18n/config'

describe('Vercel Web Analytics', () => {
  it('never sends query strings or fragments (one-time tokens live there)', () => {
    expect(stripUrlSecrets({ type: 'pageview', url: 'https://snaprooms.app/dashboard/setup-password?token=abc#x' }).url)
      .toBe('https://snaprooms.app/dashboard/setup-password')
    expect(stripUrlSecrets({ url: 'https://snaprooms.app/it?utm_source=x' }).url).toBe('https://snaprooms.app/it')
    expect(stripUrlSecrets({ url: '/event/abc?manage=secret' }).url).toBe('/event/abc')
  })

  it('is mounted in the root layout', () => {
    const layout = readFileSync(resolve(import.meta.dirname, '../app/layout.js'), 'utf8')
    expect(layout).toContain('<VercelWebAnalytics />')
  })

  it.each(LOCALES)('%s privacy policy discloses it', (locale) => {
    expect(dictionaries[locale].legal.analyticsVercelNote).toMatch(/Vercel Web Analytics/)
  })
})
