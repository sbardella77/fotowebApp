import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { dictionaries } from '@/lib/i18n/dictionaries'

const read = (rel) => readFileSync(resolve(import.meta.dirname, '..', rel), 'utf8')

describe('dashboard QR modal', () => {
  it('quick print uses a zero page margin so the browser adds no date/title/URL header', () => {
    const src = read('components/event-qr-modal.jsx')
    const page = src.match(/@page\s*{[^}]*}/)?.[0] || ''
    expect(page).toMatch(/margin:\s*0;/)
  })

  it('gets the event media context, so paid events read "photos and videos" like the event page', () => {
    const src = read('app/dashboard/page.js')
    expect(src).toMatch(/<RoomMediaContext\.Provider[\s\S]{0,400}<EventQRModal/)
  })
})

describe('Italian dashboard copy uses the masculine "evento"', () => {
  it('has no feminine agreement left over from "stanza"', () => {
    const text = JSON.stringify(dictionaries.it)
    expect(text).not.toMatch(/\b(le|delle|nelle|queste|tutte le) eventi\b/)
    expect(text).not.toMatch(/\b(nuova|una|questa) evento\b/)
    expect(text).not.toMatch(/\bevento attiva\b/)
  })
})
