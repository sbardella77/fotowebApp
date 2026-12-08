import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const read = (rel) => readFileSync(resolve(import.meta.dirname, '..', rel), 'utf8')

// These dialogs only appear after a user action; importing them statically
// puts their code (lightbox ~840 lines, QR library, upgrade modal) on the
// initial JavaScript of the room / dashboard pages.
describe('heavy dialogs are lazy-loaded and mounted on first open', () => {
  it.each([
    ['components/room-page-client.jsx', ['photo-lightbox', 'event-qr-modal', 'gallery-blocked-modal']],
    ['app/dashboard/page.js', ['photo-lightbox', 'event-qr-modal', 'professional-upgrade-modal']],
  ])('%s', (file, modules) => {
    const src = read(file)
    expect(src).toContain("import dynamic from 'next/dynamic'")
    for (const mod of modules) {
      expect(src, `${mod} must not be statically imported`).not.toMatch(new RegExp(`^import [^\\n]* from '[^']*${mod}'`, 'm'))
      expect(src, `${mod} must be loaded through dynamic()`).toMatch(new RegExp(`import\\('[^']*${mod}'\\)`))
    }
    expect(src).toMatch(/useHasBeenTrue\(/)
  })

  it('the room warms the lightbox when the browser is idle', () => {
    expect(read('components/room-page-client.jsx')).toContain('usePreloadWhenIdle(loadPhotoLightbox)')
  })
})
