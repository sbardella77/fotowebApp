import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

vi.mock('@upstash/redis', () => ({ Redis: vi.fn() }))

import { randomSlugSuffix } from '@/lib/server/prisma-gallery-repository'
import { getClientIp } from '@/lib/server/rate-limiter'
import {
  EVENT_LOOKUP_MISS_LIMIT,
  isEventLookupBlocked,
  recordEventLookupMiss,
  clientIpFromHeaders,
} from '@/lib/server/event-lookup-guard'

const src = (p) => readFileSync(resolve(import.meta.dirname, '..', p), 'utf8')
const req = (headers) => ({ headers: new Headers(headers) })

describe('new event slugs are not guessable', () => {
  it('suffix is 8 chars of [a-z0-9] and varies', () => {
    const seen = new Set()
    for (let i = 0; i < 200; i += 1) {
      const s = randomSlugSuffix()
      expect(s).toMatch(/^[a-z0-9]{8}$/)
      seen.add(s)
    }
    expect(seen.size).toBe(200)
  })

  it('buildUniqueSlug appends the random suffix instead of -2, -3', () => {
    const repo = src('lib/server/prisma-gallery-repository.js')
    expect(repo).toContain('`${baseSlug}-${randomSlugSuffix()}`')
    expect(repo).not.toContain('`${baseSlug}-${suffix}`')
  })
})

describe('client IP cannot be spoofed with cf-connecting-ip', () => {
  it('ignores cf-connecting-ip and uses the Vercel headers', () => {
    expect(getClientIp(req({ 'cf-connecting-ip': '6.6.6.6', 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }))).toBe('1.2.3.4')
    expect(getClientIp(req({ 'cf-connecting-ip': '6.6.6.6', 'x-vercel-forwarded-for': '5.6.7.8', 'x-forwarded-for': '1.2.3.4' }))).toBe('5.6.7.8')
    expect(getClientIp(req({ 'cf-connecting-ip': '6.6.6.6' }))).toBe('unknown')
    expect(getClientIp({})).toBe('unknown')
    expect(clientIpFromHeaders(new Headers({ 'cf-connecting-ip': '6.6.6.6', 'x-forwarded-for': '1.2.3.4' }))).toBe('1.2.3.4')
  })
})

describe('slug guessing is throttled per IP, real visits are not', () => {
  beforeEach(() => vi.useRealTimers())

  it('blocks an IP after the allowed number of misses, others are unaffected', async () => {
    const ip = `203.0.113.${Math.floor(Math.random() * 200)}`
    for (let i = 0; i < EVENT_LOOKUP_MISS_LIMIT.max - 1; i += 1) await recordEventLookupMiss(ip)
    expect(await isEventLookupBlocked(ip)).toBe(false)
    await recordEventLookupMiss(ip)
    expect(await isEventLookupBlocked(ip)).toBe(true)
    expect(await isEventLookupBlocked('198.51.100.7')).toBe(false)
  })

  it('unknown IPs are never blocked (no shared bucket for everyone)', async () => {
    for (let i = 0; i < EVENT_LOOKUP_MISS_LIMIT.max + 5; i += 1) await recordEventLookupMiss('unknown')
    expect(await isEventLookupBlocked('unknown')).toBe(false)
  })

  it('the room page, GET /events/:slug and its photos all use the guard and count only misses', () => {
    const page = src('app/event/[slug]/page.js')
    expect(page).toContain('isEventLookupBlocked(ip)')
    expect(page).toMatch(/if \(!event\) await recordEventLookupMiss\(ip\)/)
    const routes = src('lib/server/event-routes.js')
    expect(routes.match(/isEventLookupBlocked\(lookupIp\)/g)?.length).toBe(2)
    expect(routes.match(/recordEventLookupMiss\(lookupIp\)/g)?.length).toBe(2)
  })
})
