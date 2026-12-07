import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import {
  MAX_VIDEO_DURATION_SEC,
  MAX_VIDEO_FILE_SIZE_BYTES,
  MAX_VIDEOS_PER_EVENT,
  isVideoDurationOverClientLimit,
  isVideoRejectedForLength,
} from '@/lib/video-limits'
import * as schemas from '@/lib/server/schemas'
import * as videoUploads from '@/lib/server/video-uploads'
import { dictionaries } from '@/lib/i18n/dictionaries'

describe('video limits — single source of truth (QA F01)', () => {
  it('server modules re-export the shared limits, not their own copies', () => {
    expect(schemas.MAX_VIDEO_DURATION_SEC).toBe(MAX_VIDEO_DURATION_SEC)
    expect(schemas.MAX_VIDEO_FILE_SIZE_BYTES).toBe(MAX_VIDEO_FILE_SIZE_BYTES)
    expect(videoUploads.MAX_VIDEOS_PER_EVENT).toBe(MAX_VIDEOS_PER_EVENT)
    expect([MAX_VIDEO_DURATION_SEC, MAX_VIDEO_FILE_SIZE_BYTES, MAX_VIDEOS_PER_EVENT]).toEqual([60, 150 * 1024 * 1024, 500])
  })

  it.each([
    [59, false], [60, false], [61, false], [61.01, true], [65, true], [66, true], [null, false], [NaN, false],
  ])('browser pre-check: %s s over the limit → %s', (duration, expected) => {
    expect(isVideoDurationOverClientLimit(duration)).toBe(expected)
  })

  it('recognises a video refused for length after processing', () => {
    expect(isVideoRejectedForLength({ mediaType: 'VIDEO', videoStatus: 'FAILED', durationSec: 66 })).toBe(true)
    expect(isVideoRejectedForLength({ mediaType: 'VIDEO', videoStatus: 'FAILED', durationSec: null })).toBe(false)
    expect(isVideoRejectedForLength({ mediaType: 'VIDEO', videoStatus: 'READY', durationSec: 66 })).toBe(false)
  })

  it('every locale has the new room messages and publishes size and per-event quota in the pricing FAQ', () => {
    for (const locale of ['en', 'de', 'it', 'fr', 'es', 'pt-BR']) {
      const d = dictionaries[locale]
      expect(d.room.uploadSuccessVideoProcessing?.length).toBeGreaterThan(0)
      expect(d.room.videoRejectedTooLong).toContain('60')
      expect(d.pricing.pricingFaq9Answer).toContain('150')
      expect(d.pricing.pricingFaq9Answer).toContain('500')
    }
  })

  it('room page checks duration before upload and explains post-processing rejections', () => {
    const room = readFileSync(resolve(import.meta.dirname, '..', 'components/room-page-client.jsx'), 'utf8')
    expect(room).toContain('isVideoDurationOverClientLimit(await readVideoDurationSec(file))')
    expect(room).toContain("reason: 'video_too_long'")
    expect(room).toContain('isVideoRejectedForLength(photo)')
    expect(room).toContain('t.uploadSuccessVideoProcessing')
  })
})
