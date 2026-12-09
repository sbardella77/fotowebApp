import { describe, expect, it } from 'vitest'
import { UPLOAD_STATUS, getUploadStatusLabel } from '@/components/room/upload-progress-list'
import { dictionaries } from '@/lib/i18n/dictionaries'

const t = dictionaries.it.room
const tCommon = { done: 'Fatto' }

describe('upload queue status label', () => {
  it('says a finished video is still processing', () => {
    expect(getUploadStatusLabel({ status: UPLOAD_STATUS.DONE, isVideo: true }, t, tCommon)).toBe('Caricato · video in elaborazione')
  })

  it('keeps "done" for photos', () => {
    expect(getUploadStatusLabel({ status: UPLOAD_STATUS.DONE, isVideo: false }, t, tCommon)).toBe('Fatto')
  })

  it('has the partial-success copy with both placeholders in every locale', () => {
    for (const dict of Object.values(dictionaries)) {
      expect(dict.room.partialUploadSuccess).toContain('{done}')
      expect(dict.room.partialUploadSuccess).toContain('{total}')
      expect(dict.room.uploadedVideoProcessing).toBeTruthy()
    }
  })
})
