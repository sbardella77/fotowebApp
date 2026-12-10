import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { countActiveEvents } from '@/lib/event-retention'

const now = new Date('2026-12-10T12:00:00Z')
const daysAgo = (n) => new Date(now.getTime() - n * 86400000)

describe('countActiveEvents', () => {
  it('free owner: events older than the 90-day retention are not active', () => {
    const events = [{ createdAt: daysAgo(10) }, { createdAt: daysAgo(200) }, { createdAt: daysAgo(89) }]
    expect(countActiveEvents(events, { plan: 'free' }, now)).toBe(2)
  })

  it('paid tiers keep their own windows; archive-locked never expires', () => {
    const events = [
      { createdAt: daysAgo(300), billingTier: 'pro_event' },
      { createdAt: daysAgo(400), billingTier: 'pro_event' },
      { createdAt: daysAgo(400), billingTier: 'wedding_pro' },
      { createdAt: daysAgo(900), archiveLocked: true },
    ]
    expect(countActiveEvents(events, { plan: 'free' }, now)).toBe(3)
  })

  it('handles an empty list', () => {
    expect(countActiveEvents([], null, now)).toBe(0)
  })
})

describe('event insights wiring', () => {
  it('the overview API returns activeEventsCount and the page shows it in the "Active events" card', () => {
    const route = readFileSync(resolve(import.meta.dirname, '../app/api/owner/analytics/overview/route.js'), 'utf8')
    expect(route).toContain('activeEventsCount')
    const page = readFileSync(resolve(import.meta.dirname, '../app/dashboard/analytics/page.js'), 'utf8')
    expect(page).toMatch(/activeEvents \|\| 'Active events'\} value=\{activeEventsCount/)
  })
})
