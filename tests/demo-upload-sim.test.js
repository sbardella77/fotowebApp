import { describe, expect, it } from 'vitest'
import {
  DEMO_STATUS,
  demoGalleryCounts,
  demoMediaKind,
  nextDemoStatus,
  selectDemoFiles,
} from '@/lib/demo-upload-sim'

const file = (type) => ({ type })

describe('guest demo upload simulation', () => {
  it('accepts only images and videos, capped at max', () => {
    const picked = [file('image/jpeg'), file('application/pdf'), file('video/mp4'), file('image/heic')]
    expect(selectDemoFiles(picked, 10)).toEqual({ accepted: [picked[0], picked[2], picked[3]], overLimit: false })
    expect(selectDemoFiles(picked, 2)).toEqual({ accepted: [picked[0], picked[2]], overLimit: true })
    expect(demoMediaKind(file(''))).toBeNull()
  })

  it('moves photos straight to visible and videos through processing', () => {
    expect(nextDemoStatus({ kind: 'photo', status: DEMO_STATUS.SENDING })).toBe(DEMO_STATUS.VISIBLE)
    expect(nextDemoStatus({ kind: 'video', status: DEMO_STATUS.SENDING })).toBe(DEMO_STATUS.PROCESSING)
    expect(nextDemoStatus({ kind: 'video', status: DEMO_STATUS.PROCESSING })).toBe(DEMO_STATUS.VISIBLE)
  })

  it('counts published and processing media on top of the samples', () => {
    const items = [
      { status: DEMO_STATUS.VISIBLE },
      { status: DEMO_STATUS.PROCESSING },
      { status: DEMO_STATUS.SENDING },
    ]
    expect(demoGalleryCounts(items, 9)).toEqual({ published: 10, processing: 1 })
  })

  it('never imports network or storage code', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('lib/demo-upload-sim.js', 'utf8') + readFileSync('components/demo/guest-demo-page.jsx', 'utf8')
    expect(src).not.toMatch(/\bfetch\(|XMLHttpRequest|@vercel\/blob|\/api\/|navigator\.sendBeacon|localStorage/)
  })
})
