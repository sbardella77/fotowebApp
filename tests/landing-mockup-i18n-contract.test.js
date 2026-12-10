import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'fs'
import { resolve, join } from 'path'

// Product "screens" on the marketing pages are coded mockups: their labels
// must come from the dictionary so IT/DE/ES visitors see their own language.
const ROOT = resolve(import.meta.dirname, '..')
const files = [
  ...readdirSync(join(ROOT, 'components')).filter((f) => /landing-page\.jsx$/.test(f)).map((f) => join(ROOT, 'components', f)),
  ...readdirSync(join(ROOT, 'components/marketing')).filter((f) => f.endsWith('.jsx')).map((f) => join(ROOT, 'components/marketing', f)),
]

describe('landing mockups have no hard-coded English labels', () => {
  it.each(files.map((f) => [f.replace(ROOT + '/', ''), f]))('%s', (_rel, file) => {
    const src = readFileSync(file, 'utf8')
    expect(src).not.toMatch(/snaprooms\.app\/event\/[a-z]/)
    expect(src).not.toMatch(/>\s*\d+ photos\s*</)
    expect(src).not.toMatch(/>\s*Instant upload\s*</)
    expect(src).not.toMatch(/&apos;s Wedding/)
  })
})

describe('event-name placeholders use the same example couple as the mockups', async () => {
  const { dictionaries } = await import('@/lib/i18n/dictionaries')
  const { LOCALES } = await import('@/lib/i18n/config')
  it.each(LOCALES)('%s', (locale) => {
    const d = dictionaries[locale]
    const couple = d.landing.mockupEventWedding
    for (const value of [d.dashboard.roomNamePlaceholder, d.landing.roomNamePlaceholder, d.landing.finalPlaceholder, d.wedding.eventPlaceholder, d.wedding.finalPlaceholder]) {
      expect(value).toContain(couple)
      expect(value).not.toMatch(/Sarah|Mike/)
      // must fit a 360px-wide phone input without being cut off
      expect(value.length, value).toBeLessThanOrEqual(31)
    }
  })
})
