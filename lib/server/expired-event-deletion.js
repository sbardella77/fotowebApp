/**
 * Step 3 of the retention pipeline (docs/retention-policy.md): permanently
 * delete events 15 days after they expired.
 *
 * Safeguards, all enforced here (the cron route is a thin wrapper):
 * - Kill switch / start date: nothing is deleted unless
 *   EXPIRED_EVENT_DELETION_ENABLED_AT is a valid ISO date in the past.
 *   Without it the run is a dry run that only reports candidates.
 * - The 15-day clock starts at the LATER of `expiredAt` and the enable date,
 *   so events that expired long before the policy was switched on still get
 *   15 full days from activation instead of being wiped on the first run.
 * - Expiry is re-resolved at deletion time with the same resolver the
 *   dashboard uses; a plan upgrade, Vault extension or archive lock since the
 *   event was marked saves it. `archiveLocked` events are never selected.
 * - At most EXPIRED_EVENT_DELETION_BATCH_LIMIT deletions per run.
 * - Deletion reuses deleteEventAndStorage (snapshot → DB delete → storage
 *   cleanup), the same path as a manual delete.
 * Logs and alerts carry event ids only: never names, slugs, emails or URLs.
 */

import { resolveEventRetentionState } from '@/lib/event-retention'

export const EXPIRED_EVENT_DELETION_GRACE_DAYS = 15
export const EXPIRED_EVENT_DELETION_BATCH_LIMIT = 25

const DAY_MS = 24 * 60 * 60 * 1000

/** @returns {Date|null} the activation date, or null when deletion is off */
export function parseDeletionEnabledAt(raw, now = new Date()) {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(raw.trim())) return null
  const date = new Date(raw.trim())
  if (Number.isNaN(date.getTime())) return null
  return date.getTime() <= now.getTime() ? date : null
}

/** When an expired event becomes deletable. */
export function resolveDeletionDueAt({ expiredAt, enabledAt }) {
  const expired = expiredAt instanceof Date ? expiredAt : new Date(expiredAt)
  const start = enabledAt && enabledAt.getTime() > expired.getTime() ? enabledAt : expired
  return new Date(start.getTime() + EXPIRED_EVENT_DELETION_GRACE_DAYS * DAY_MS)
}

/**
 * @param {object} deps
 * @param {object} deps.prisma
 * @param {object} deps.repository                gallery repository
 * @param {(repository, event, opts) => Promise<object>} deps.deleteEvent  deleteEventAndStorage
 * @param {string|undefined} deps.enabledAtRaw     process.env.EXPIRED_EVENT_DELETION_ENABLED_AT
 * @param {Date} [deps.now]
 * @param {(alert: object) => Promise<unknown>} [deps.alert]
 */
export async function runExpiredEventDeletion({ prisma, repository, deleteEvent, enabledAtRaw, now = new Date(), alert }) {
  const enabledAt = parseDeletionEnabledAt(enabledAtRaw, now)
  const dryRun = !enabledAt
  const expiredBefore = new Date(now.getTime() - EXPIRED_EVENT_DELETION_GRACE_DAYS * DAY_MS)

  const candidates = await prisma.event.findMany({
    where: { archiveLocked: false, expiredAt: { not: null, lte: expiredBefore } },
    include: { owner: true },
    orderBy: { expiredAt: 'asc' },
  })

  const stats = { dryRun, scanned: candidates.length, eligible: 0, deleted: 0, failed: 0, notYetDue: 0, noLongerExpired: 0, deferredByBatchLimit: 0 }
  const deletedIds = []
  const failedIds = []

  for (const event of candidates) {
    const state = resolveEventRetentionState({
      event,
      ownerPlan: event.owner?.plan,
      ownerSubscriptionCanceledAt: event.owner?.subscriptionCanceledAt,
      now,
    })
    if (!state.isExpired) { stats.noLongerExpired += 1; continue }

    if (dryRun) { stats.eligible += 1; continue }

    if (resolveDeletionDueAt({ expiredAt: event.expiredAt, enabledAt }).getTime() > now.getTime()) {
      stats.notYetDue += 1
      continue
    }
    stats.eligible += 1
    if (stats.deleted + stats.failed >= EXPIRED_EVENT_DELETION_BATCH_LIMIT) { stats.deferredByBatchLimit += 1; continue }

    try {
      await deleteEvent(repository, event, { operation: 'deleteExpiredEvent' })
      stats.deleted += 1
      deletedIds.push(event.id)
      console.log(`[audit] Retention deletion of expired event id=${event.id} expiredAt=${new Date(event.expiredAt).toISOString()}`)
    } catch (error) {
      stats.failed += 1
      failedIds.push(event.id)
      console.error('[cron:delete-expired-events] Failed for event:', { eventId: event.id, error: error?.name })
    }
  }

  if (alert && (stats.deleted > 0 || stats.failed > 0 || (dryRun && stats.eligible > 0))) {
    try {
      await alert({
        severity: stats.failed > 0 ? 'warning' : 'info',
        type: dryRun ? 'ops:retention:deletion_dry_run' : 'ops:retention:expired_events_deleted',
        title: dryRun
          ? `Retention dry run: ${stats.eligible} expired event(s) would be deletable`
          : `Retention: ${stats.deleted} expired event(s) deleted${stats.failed ? `, ${stats.failed} failed` : ''}`,
        message: dryRun
          ? 'Automatic deletion is OFF (EXPIRED_EVENT_DELETION_ENABLED_AT not set). Nothing was deleted.'
          : 'Expired events were permanently deleted 15 days after expiry, per the retention policy.',
        context: { ...stats, deletedIds: deletedIds.slice(0, 50), failedIds: failedIds.slice(0, 50) },
      })
    } catch {
      // Alerting must never mask the run result.
    }
  }

  return stats
}
