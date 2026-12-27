import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'fs'
import { resolve } from 'path'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { LOCALES } from '@/lib/i18n/config'
import { photoKey, imageAlt } from '@/lib/image-alt'

const ROOT = resolve(import.meta.dirname, '..')

// Marketing photos shown at a meaningful size must have localized alt text.
// "-thumb" crops are decorative (phone mockups, small collages) and exempt.
const FILES = [
  ...readdirSync(resolve(ROOT, 'components'))
    .filter((f) => f.endsWith('landing-page.jsx'))
    .map((f) => `components/${f}`),
  'components/marketing/editorial.jsx',
]

function photosIn(file) {
  const source = readFileSync(resolve(ROOT, file), 'utf8')
  return [...source.matchAll(/\/marketing-placeholder\/([\w-]+)\.jpg/g)]
    .map((m) => m[0])
    .filter((src) => !src.includes('-thumb'))
}

describe('photoKey', () => {
  it('maps crops and aliases to one key', () => {
    expect(photoKey('/marketing-placeholder/wedding-couple-card.jpg')).toBe('wedding-couple')
    expect(photoKey('/marketing-placeholder/party-conversation-square.jpg')).toBe('party-conversation')
    expect(photoKey('/marketing-placeholder/usecase-corporate-card.jpg')).toBe('corporate-celebration')
  })
})

describe('every marketing photo has alt text in every locale', () => {
  const photos = [...new Set(FILES.flatMap(photosIn))]

  it('finds the photos', () => {
    expect(photos.length).toBeGreaterThan(20)
  })

  it.each(LOCALES)('%s', (locale) => {
    const t = dictionaries[locale].landing
    const missing = photos.filter((src) => !imageAlt(t, src))
    expect(missing).toEqual([])
  })
})
