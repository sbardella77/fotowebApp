import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import {
  EXPIRED_EVENT_DELETION_BATCH_LIMIT,
  EXPIRED_EVENT_DELETION_GRACE_DAYS,
  parseDeletionEnabledAt,
  resolveDeletionDueAt,
  runExpiredEventDeletion,
} from '@/lib/server/expired-event-deletion'

const NOW = new Date('2027-03-01T10:00:00Z')
const daysAgo = (n) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000)

// A Free event created long ago: expired per resolveEventRetentionState.
const freeEvent = (id, expiredDaysAgo, extra = {}) => ({
  id,
  slug: `room-${id}`,
  name: `Room ${id}`,
  billingTier: null,
  createdAt: daysAgo(90 + expiredDaysAgo + 1),
  expiredAt: daysAgo(expiredDaysAgo),
  archiveLocked: false,
  vaultExtendedUntil: null,
  owner: { plan: 'free', subscriptionCanceledAt: null },
  ...extra,
})

const setup = (events) => {
  const prisma = { event: { findMany: vi.fn().mockResolvedValue(events) } }
  const deleteEvent = vi.fn().mockResolvedValue({ photoSourceCount: 1, privateAssetCount: 0 })
  const alert = vi.fn().mockResolvedValue({})
  return { prisma, deleteEvent, alert, repository: {} }
}

describe('expired-event deletion — helpers', () => {
  it('grace period is 15 days', () => {
    expect(EXPIRED_EVENT_DELETION_GRACE_DAYS).toBe(15)
  })

  it.each([undefined, '', 'true', 'yes', '2027-13-45', 'not-a-date'])('treats %s as "deletion off"', (raw) => {
    expect(parseDeletionEnabledAt(raw, NOW)).toBeNull()
  })

  it('a future enable date keeps deletion off until it arrives', () => {
    expect(parseDeletionEnabledAt('2027-04-01', NOW)).toBeNull()
    expect(parseDeletionEnabledAt('2027-02-01', NOW)?.toISOString()).toBe('2027-02-01T00:00:00.000Z')
  })

  it('the 15-day clock starts at the later of expiry and activation', () => {
    const enabledAt = new Date('2027-02-20T00:00:00Z')
    // Expired long before activation → due 15 days after activation.
    expect(resolveDeletionDueAt({ expiredAt: new Date('2026-06-01T00:00:00Z'), enabledAt }).toISOString()).toBe('2027-03-07T00:00:00.000Z')
    // Expired after activation → due 15 days after expiry.
    expect(resolveDeletionDueAt({ expiredAt: new Date('2027-02-25T00:00:00Z'), enabledAt }).toISOString()).toBe('2027-03-12T00:00:00.000Z')
  })
})

describe('runExpiredEventDeletion', () => {
  it('only queries non-archived events expired at least 15 days ago', async () => {
    const deps = setup([])
    await runExpiredEventDeletion({ ...deps, enabledAtRaw: '2026-01-01', now: NOW })
    const { where } = deps.prisma.event.findMany.mock.calls[0][0]
    expect(where.archiveLocked).toBe(false)
    expect(where.expiredAt.lte.toISOString()).toBe(daysAgo(15).toISOString())
  })

  it('dry run (switch not set): deletes nothing, reports candidates', async () => {
    const deps = setup([freeEvent('a', 20), freeEvent('b', 40)])
    const stats = await runExpiredEventDeletion({ ...deps, enabledAtRaw: undefined, now: NOW })
    expect(deps.deleteEvent).not.toHaveBeenCalled()
    expect(stats).toMatchObject({ dryRun: true, eligible: 2, deleted: 0 })
    expect(deps.alert.mock.calls[0][0].type).toBe('ops:retention:deletion_dry_run')
  })

  it('enabled: deletes events whose 15 days have passed since expiry', async () => {
    const deps = setup([freeEvent('a', 20)])
    const stats = await runExpiredEventDeletion({ ...deps, enabledAtRaw: '2026-01-01', now: NOW })
    expect(deps.deleteEvent).toHaveBeenCalledWith(deps.repository, expect.objectContaining({ id: 'a' }), { operation: 'deleteExpiredEvent' })
    expect(stats).toMatchObject({ dryRun: false, deleted: 1 })
  })

  it('just enabled: events that expired long ago are NOT wiped on the first run', async () => {
    const deps = setup([freeEvent('old', 200)])
    const stats = await runExpiredEventDeletion({ ...deps, enabledAtRaw: daysAgo(3).toISOString(), now: NOW })
    expect(deps.deleteEvent).not.toHaveBeenCalled()
    expect(stats.notYetDue).toBe(1)
  })

  it('an event that is no longer expired (upgrade / Vault since marking) is spared', async () => {
    const upgraded = freeEvent('u', 20, { billingTier: 'pro_event', createdAt: daysAgo(30) })
    const vaulted = freeEvent('v', 20, { vaultExtendedUntil: new Date('2028-01-01T00:00:00Z') })
    const deps = setup([upgraded, vaulted])
    const stats = await runExpiredEventDeletion({ ...deps, enabledAtRaw: '2026-01-01', now: NOW })
    expect(deps.deleteEvent).not.toHaveBeenCalled()
    expect(stats.noLongerExpired).toBe(2)
  })

  it('an active Professional owner keeps their events', async () => {
    const deps = setup([freeEvent('p', 20, { owner: { plan: 'professional', subscriptionCanceledAt: null } })])
    await runExpiredEventDeletion({ ...deps, enabledAtRaw: '2026-01-01', now: NOW })
    expect(deps.deleteEvent).not.toHaveBeenCalled()
  })

  it(`deletes at most ${EXPIRED_EVENT_DELETION_BATCH_LIMIT} events per run`, async () => {
    const events = Array.from({ length: EXPIRED_EVENT_DELETION_BATCH_LIMIT + 5 }, (_, i) => freeEvent(`e${i}`, 30))
    const deps = setup(events)
    const stats = await runExpiredEventDeletion({ ...deps, enabledAtRaw: '2026-01-01', now: NOW })
    expect(deps.deleteEvent).toHaveBeenCalledTimes(EXPIRED_EVENT_DELETION_BATCH_LIMIT)
    expect(stats.deferredByBatchLimit).toBe(5)
  })

  it('one failure does not stop the run and raises a warning with ids only', async () => {
    const deps = setup([freeEvent('a', 20), freeEvent('b', 20)])
    deps.deleteEvent.mockRejectedValueOnce(new Error('inventory unavailable'))
    const stats = await runExpiredEventDeletion({ ...deps, enabledAtRaw: '2026-01-01', now: NOW })
    expect(stats).toMatchObject({ deleted: 1, failed: 1 })
    const sent = deps.alert.mock.calls[0][0]
    expect(sent.severity).toBe('warning')
    expect(sent.context.failedIds).toEqual(['a'])
    expect(JSON.stringify(sent)).not.toMatch(/Room a|room-a/)
  })
})

describe('wiring', () => {
  const read = (rel) => readFileSync(resolve(import.meta.dirname, '..', rel), 'utf8')

  it('cron is scheduled after mark-expired-events and protected by CRON_SECRET', () => {
    const crons = JSON.parse(read('vercel.json')).crons
    const mark = crons.find((c) => c.path === '/api/cron/mark-expired-events')
    const del = crons.find((c) => c.path === '/api/cron/delete-expired-events')
    expect(del?.schedule).toBe('0 10 * * *')
    expect(mark?.schedule).toBe('0 9 * * *')
    const route = read('app/api/cron/delete-expired-events/route.js')
    expect(route).toContain('CRON_SECRET')
    expect(route).toContain('enabledAtRaw: process.env.EXPIRED_EVENT_DELETION_ENABLED_AT')
    expect(route).toContain('deleteEvent: deleteEventAndStorage')
  })

  it('retention delete runs the shared deleteEventAndStorage pipeline', () => {
    expect(read('lib/server/event-routes.js')).toContain('export async function deleteEventAndStorage(')
    expect(read('app/api/cron/delete-expired-events/route.js')).toContain('deleteEvent: deleteEventAndStorage')
  })
})
