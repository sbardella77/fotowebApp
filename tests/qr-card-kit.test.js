import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { CARD_FORMATS, cardPixelSize, mmToPx, qrCardFilename, resolveCardCopy, resolveCardFormat } from '@/lib/qr-card-kit'
import { dictionaries } from '@/lib/i18n/dictionaries'
import { withMediaCopy } from '@/lib/room-copy'

describe('QR card kit', () => {
  it('offers A4, A5, A6 and four A6 on an A4 sheet', () => {
    expect(Object.keys(CARD_FORMATS)).toEqual(['a4', 'a5', 'a6', 'a6x4'])
    const sheet = CARD_FORMATS.a6x4
    expect(sheet.widthMm * 2).toBe(210)
    expect(sheet.heightMm * 2).toBe(297)
  })

  it('exports PNGs at 300 dpi', () => {
    expect(mmToPx(25.4)).toBe(300)
    expect(cardPixelSize('a4')).toEqual({ width: 2480, height: 3508 })
    expect(cardPixelSize('a6')).toEqual({ width: 1240, height: 1748 })
    expect(cardPixelSize('nonsense')).toEqual(cardPixelSize('a6'))
  })

  it('builds a safe filename per format', () => {
    expect(qrCardFilename('Matrimonio di Giulia & Luca', 'a4')).toBe('matrimonio-di-giulia-luca-qr-card-a4.png')
    expect(qrCardFilename('', 'a6x4')).toBe('snaprooms-event-qr-card-a6.png')
    expect(resolveCardFormat('a5')).toBe('a5')
  })

  it.each(Object.keys(dictionaries))('%s: card copy is localized and photo/video aware', (locale) => {
    const room = dictionaries[locale].room
    const free = resolveCardCopy(room, 'wedding')
    const paid = resolveCardCopy(withMediaCopy(room, true), 'wedding')
    expect(free.headline).toBe(room.qrHeadlineWedding)
    expect(paid.headline).toBe(room.withVideo.qrHeadlineWedding)
    expect(resolveCardCopy(room, undefined).headline).toBe(room.qrHeadlineGeneric)
    for (const key of ['qrKitTitle', 'qrKitHint', 'qrKitFormatA4', 'qrKitFormatA5', 'qrKitFormatA6', 'qrKitFormatA6x4', 'qrKitPrint', 'qrKitDownloadPng', 'qrKitCutHint', 'qrKitNotFound', 'qrKitGoHome']) {
      expect(room[key], `${locale}.room.${key}`).toBeTruthy()
    }
  })

  it('the print page uses the kit and no hard-coded English copy', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../app/event/[slug]/print/page.js'), 'utf8')
    expect(src).toContain('CARD_FORMATS')
    expect(src).toContain('renderQrCardPng')
    expect(src).toContain("markSetupStep(slug, 'qr')")
    expect(src).not.toMatch(/hasAutoPrinted|Room code|Go home|Print Room QR Card/)
  })
})
