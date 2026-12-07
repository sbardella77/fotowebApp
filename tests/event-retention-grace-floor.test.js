import { describe, it, expect } from 'vitest'
import { addDays } from 'date-fns'
import { resolveEventRetentionState, FREE_RETENTION_DAYS } from '@/lib/event-retention'

const NOW = new Date('2027-03-01T00:00:00Z')
const daysAgo = (n) => new Date(NOW.getTime() - n * 86400000)
const free = (createdDaysAgo) => ({ createdAt: daysAgo(createdDaysAgo), billingTier: null, archiveLocked: false })

describe('retention: cancellation grace never shortens the Free floor', () => {
  it('a former Professional owner (canceled long ago) creating a new Free event gets 90 days, not "expired today"', () => {
    const state = resolveEventRetentionState({ event: free(1), ownerPlan: 'free', ownerSubscriptionCanceledAt: daysAgo(400), now: NOW })
    expect(state.isExpired).toBe(false)
    expect(state.policy).toBe('free_90_days')
    expect(state.retentionUntil.toISOString()).toBe(addDays(daysAgo(1), 90).toISOString())
  })

  it('the grace period still wins when it is LATER than the Free floor', () => {
    const state = resolveEventRetentionState({ event: free(200), ownerPlan: 'free', ownerSubscriptionCanceledAt: daysAgo(10), now: NOW })
    expect(state.policy).toBe('professional_grace_90_days')
    expect(state.isExpired).toBe(false)
  })

  it('an old Free event past both dates is expired', () => {
    const state = resolveEventRetentionState({ event: free(300), ownerPlan: 'free', ownerSubscriptionCanceledAt: daysAgo(200), now: NOW })
    expect(state.isExpired).toBe(true)
  })

  it('no event younger than FREE_RETENTION_DAYS is ever expired, whatever the owner history', () => {
    for (const canceled of [null, daysAgo(1), daysAgo(100), daysAgo(1000)]) {
      for (const tier of [null, 'pro_event', 'wedding_pro']) {
        const state = resolveEventRetentionState({
          event: { ...free(FREE_RETENTION_DAYS - 1), billingTier: tier, vaultExtendedUntil: daysAgo(5) },
          ownerPlan: 'free',
          ownerSubscriptionCanceledAt: canceled,
          now: NOW,
        })
        expect(state.isExpired).toBe(false)
      }
    }
  })
})
