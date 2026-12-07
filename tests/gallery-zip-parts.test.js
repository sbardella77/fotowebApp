import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@upstash/redis', () => ({ Redis: vi.fn() }))
vi.mock('@/lib/server/prisma-client', () => ({ getPrismaClient: vi.fn(), getAdminAuthDriver: vi.fn().mockReturnValue('env') }))
vi.mock('@/lib/server/event-access', () => ({ getEffectiveEventAccessState: vi.fn() }))
vi.mock('@/lib/server/download-representation', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, resolveDownloadRepresentation: vi.fn() }
})

import {
  GALLERY_ZIP_PART_SIZE,
  buildMissingFilesNote,
  buildZipPartNote,
  countGalleryZipParts,
  resolveGalleryZipPart,
} from '@/lib/server/gallery-zip-parts'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { getEffectiveEventAccessState } from '@/lib/server/event-access'
import { resolveDownloadRepresentation } from '@/lib/server/download-representation'
import { GET } from '@/app/api/download/gallery/route'


describe('gallery ZIP part math', () => {
  it.each([
    [0, 1], [1, 1], [199, 1], [200, 1], [201, 2], [400, 2], [401, 3], [1000, 5],
  ])('%i photos → %i part(s)', (photos, parts) => {
    expect(countGalleryZipParts(photos)).toBe(parts)
  })

  it('every photo belongs to exactly one part (199/200/201/601)', () => {
    for (const total of [199, 200, 201, 601]) {
      const seen = []
      const parts = countGalleryZipParts(total)
      for (let p = 1; p <= parts; p++) {
        const r = resolveGalleryZipPart({ totalPhotos: total, requestedPart: String(p) })
        expect(r.ok).toBe(true)
        expect(r.end - r.start).toBeLessThanOrEqual(GALLERY_ZIP_PART_SIZE)
        for (let i = r.start; i < r.end; i++) seen.push(i)
      }
      expect(seen).toEqual(Array.from({ length: total }, (_, i) => i))
    }
  })

  it('defaults to part 1 and rejects out-of-range or malformed parts', () => {
    expect(resolveGalleryZipPart({ totalPhotos: 450, requestedPart: null })).toMatchObject({ ok: true, part: 1, start: 0, end: 200 })
    for (const bad of ['0', '4', '-1', '1.5', 'abc', '1e2']) {
      expect(resolveGalleryZipPart({ totalPhotos: 450, requestedPart: bad }).ok).toBe(false)
    }
  })

  it('notes: none for single-part galleries, explicit for multi-part and failures', () => {
    expect(buildZipPartNote({ part: 1, totalParts: 1, start: 0, end: 10, totalPhotos: 10 })).toBeNull()
    expect(buildZipPartNote({ part: 2, totalParts: 3, start: 200, end: 400, totalPhotos: 450 })).toContain('part 2 of 3')
    expect(buildMissingFilesNote([])).toBeNull()
    expect(buildMissingFilesNote(['a.jpg'])).toContain('- a.jpg')
  })
})

const EVENT = { id: 'e1', slug: 'big-wedding', name: 'Big Wedding', billingTier: 'wedding_pro', originalDownloadUnlocked: false, ownerId: 'o1' }
const makePhotos = (n) => Array.from({ length: n }, (_, i) => ({
  id: `p${i + 1}`, originalName: `photo-${i + 1}.jpg`, storedName: `photo-${i + 1}.jpg`, mimeType: 'image/jpeg', url: `https://x/p${i + 1}.jpg`,
}))

let ipCounter = 0
const request = (query) => ({
  url: `https://snaprooms.app/api/download/gallery?eventSlug=${EVENT.slug}${query}`,
  headers: { get: (n) => (n === 'x-forwarded-for' ? `198.51.100.${++ipCounter}` : null) },
})

describe('GET /api/download/gallery — multi-part export', () => {
  let photoFindMany

  beforeEach(() => {
    vi.clearAllMocks()
    photoFindMany = vi.fn(async ({ where }) => (where.mediaType === 'IMAGE' ? makePhotos(450) : []))
    getPrismaClient.mockResolvedValue({
      event: { findUnique: vi.fn().mockResolvedValue(EVENT) },
      photo: { findMany: photoFindMany },
    })
    getEffectiveEventAccessState.mockResolvedValue({ canDownloadGallery: true, hasUnbrandedDownloads: true, canDownloadOriginal: true })
    resolveDownloadRepresentation.mockImplementation(async ({ photo }) => ({
      quality: 'original', buffer: Buffer.from(`source:${photo.id}`), contentType: 'image/jpeg', extension: null, representation: 'source',
    }))
  })

  it('summary reports every photo and the number of parts, without building an archive', async () => {
    const response = await GET(request('&summary=1'))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ photoCount: 450, totalParts: 3, partSize: 200 })
    expect(resolveDownloadRepresentation).not.toHaveBeenCalled()
  })

  it('part 3 of 3 contains exactly the last 50 photos (oldest-first order)', async () => {
    const response = await GET(request('&part=3'))
    expect(response.status).toBe(200)
    expect(response.headers.get('x-gallery-zip-total-parts')).toBe('3')
    expect(decodeURIComponent(response.headers.get('content-disposition'))).toContain('part-3-of-3.zip')
    await response.arrayBuffer()
    const ids = resolveDownloadRepresentation.mock.calls.map(([args]) => args.photo.id)
    expect(ids).toEqual(Array.from({ length: 50 }, (_, i) => `p${401 + i}`))
    expect(photoFindMany.mock.calls[0][0].orderBy).toEqual([{ createdAt: 'asc' }, { id: 'asc' }])
  })

  it('rejects a part beyond the last one', async () => {
    const response = await GET(request('&part=4'))
    expect(response.status).toBe(400)
    expect((await response.json()).totalParts).toBe(3)
  })

  it('lists photos that failed to export in MISSING_FILES.txt instead of dropping them silently', async () => {
    resolveDownloadRepresentation.mockImplementation(async ({ photo }) => {
      if (photo.id === 'p2') throw new Error('storage hiccup')
      return { quality: 'original', buffer: Buffer.from('x'), contentType: 'image/jpeg', extension: null, representation: 'source' }
    })
    const response = await GET(request('&part=1'))
    const bytes = Buffer.from(await response.arrayBuffer())
    expect(bytes.includes(Buffer.from('MISSING_FILES.txt'))).toBe(true)
    expect(bytes.includes(Buffer.from('README.txt'))).toBe(true)
  })
})
