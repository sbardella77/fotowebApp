import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

vi.mock('@upstash/redis', () => ({ Redis: vi.fn() }))
const { getPrismaClient } = vi.hoisted(() => ({ getPrismaClient: vi.fn() }))
vi.mock('@/lib/server/prisma-client', () => ({ getPrismaClient, getAdminAuthDriver: vi.fn(), getDataAccessDriver: vi.fn() }))

import { prismaGalleryRepository } from '@/lib/server/prisma-gallery-repository'

const makePrisma = () => {
  const findUnique = vi.fn().mockResolvedValue({ id: 'e1', slug: 'party', name: 'Party', photos: [], moments: [] })
  return { prisma: { event: { findUnique }, photo: { count: vi.fn().mockResolvedValue(250) } }, findUnique }
}

describe('getEventBySlug — lite lookup (perf)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('loads at most one photo row when lite, 100 otherwise', async () => {
    const { prisma, findUnique } = makePrisma()
    getPrismaClient.mockResolvedValue(prisma)
    await prismaGalleryRepository.getEventBySlug('party', { lite: true })
    expect(findUnique.mock.calls[0][0].include.photos.take).toBe(1)
    await prismaGalleryRepository.getEventBySlug('party')
    expect(findUnique.mock.calls[1][0].include.photos.take).toBe(100)
  })

  it('still reports the real visible photo count in lite mode', async () => {
    const { prisma } = makePrisma()
    getPrismaClient.mockResolvedValue(prisma)
    const event = await prismaGalleryRepository.getEventBySlug('party', { lite: true })
    expect(event.photoCount).toBe(250)
  })
})

describe('hot paths use the lite lookup (source contract)', () => {
  const read = (rel) => readFileSync(resolve(import.meta.dirname, '..', rel), 'utf8')

  it.each([
    ['lib/server/photo-likes.js', 'getEventBySlug(slug, { lite: true })'],
    ['lib/server/video-uploads.js', 'getEventBySlug(payload.eventSlug, { lite: true })'],
    ['app/api/uploads/init/route.js', 'getEventBySlug(payload.eventSlug, { lite: true })'],
    ['app/event/[slug]/page.js', 'getEventBySlug(slug, { lite: true })'],
    ['app/api/[[...path]]/route.js', 'getEventBySlug(event.slug, { lite: true })'],
    ['lib/server/event-routes.js', "options.includeHidden ? options : { ...options, lite: true }"],
  ])('%s', (file, needle) => {
    expect(read(file)).toContain(needle)
  })

  it('room analytics reads photoCount, not the photos array', () => {
    expect(read('components/room-page-client.jsx')).toContain('photo_count: payload.event?.photoCount ?? 0')
  })
})
