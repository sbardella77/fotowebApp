import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { readSetupFlags, writeSetupFlag, resolveSetupChecklist, SETUP_STEPS } from '@/lib/owner-setup-checklist'
import { dictionaries } from '@/lib/i18n/dictionaries'

function memoryStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }
}

describe('owner setup checklist', () => {
  it('orders the steps create → test photo → QR → share', () => {
    expect(SETUP_STEPS).toEqual(['created', 'testPhoto', 'qr', 'share'])
  })

  it('a fresh event has only "created" done and points to the test photo', () => {
    const c = resolveSetupChecklist({ photoCount: 0, flags: {} })
    expect(c.completed).toBe(1)
    expect(c.nextStep).toBe('testPhoto')
    expect(c.allDone).toBe(false)
  })

  it('a photo completes the test step; flags complete QR and share', () => {
    expect(resolveSetupChecklist({ photoCount: 3, flags: {} }).nextStep).toBe('qr')
    const c = resolveSetupChecklist({ photoCount: 3, flags: { qr: true, share: true } })
    expect(c.allDone).toBe(true)
    expect(c.nextStep).toBe(null)
  })

  it('treats a null photo count as no photo', () => {
    expect(resolveSetupChecklist({ photoCount: null }).steps[1].done).toBe(false)
  })

  it('persists flags per event and survives broken storage', () => {
    const storage = memoryStorage()
    writeSetupFlag('abc', 'qr', storage)
    writeSetupFlag('abc', 'share', storage)
    expect(readSetupFlags('abc', storage)).toEqual({ qr: true, share: true })
    expect(readSetupFlags('other', storage)).toEqual({})

    storage.setItem('snaprooms:setup:bad', '{not json')
    expect(readSetupFlags('bad', storage)).toEqual({})

    const throwing = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(readSetupFlags('abc', throwing)).toEqual({})
    expect(() => writeSetupFlag('abc', 'qr', throwing)).not.toThrow()
  })

  it('every locale has the checklist copy in the dashboard namespace', () => {
    const keys = ['setupChecklistTitle', 'setupChecklistProgress', 'setupChecklistDismiss', 'setupStepCreated', 'setupStepTestPhoto', 'setupStepTestPhotoHint', 'setupStepTestPhotoAction', 'setupStepQr', 'setupStepQrHint', 'setupStepQrAction', 'setupStepShare', 'setupStepShareHint', 'setupStepShareAction']
    for (const [locale, dict] of Object.entries(dictionaries)) {
      for (const key of keys) expect(dict.dashboard[key], `${locale}.dashboard.${key}`).toBeTruthy()
      expect(dict.dashboard.setupChecklistProgress).toContain('{done}')
      expect(dict.dashboard.setupChecklistProgress).toContain('{total}')
    }
  })

  it('the QR modal and the dashboard share action record progress', () => {
    const root = resolve(import.meta.dirname, '..')
    const modal = readFileSync(resolve(root, 'components/event-qr-modal.jsx'), 'utf8')
    expect(modal).toContain("markSetupStep(event?.slug, 'qr')")
    expect(modal).toContain("markSetupStep(event?.slug, 'share')")
    const page = readFileSync(resolve(root, 'app/dashboard/page.js'), 'utf8')
    expect(page).toContain("markSetupStep(event.slug, 'share')")
  })
})
