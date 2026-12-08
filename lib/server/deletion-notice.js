/**
 * One-off notice to owners of events that had ALREADY expired when automatic
 * deletion was switched on (EXPIRED_EVENT_DELETION_ENABLED_AT). Their earlier
 * reminders never mentioned permanent deletion.
 *
 * - Dry run by default: returns counts only (no emails, names or addresses).
 * - Uses the same expiry resolver and deletion-date rule as the deletion
 *   cron, so the date in the email is the date the cron will act on.
 * - Sending is guarded against accidental repeats (one send per 30 days).
 */

import { resolveEventRetentionState } from '@/lib/event-retention'
import { parseDeletionEnabledAt, resolveDeletionDueAt } from '@/lib/server/expired-event-deletion'

export const DELETION_NOTICE_LOCALES = ['de', 'en', 'it']
export const DELETION_NOTICE_REPEAT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000

/**
 * @param {object} deps
 * @param {object} deps.prisma
 * @param {string|undefined} deps.enabledAtRaw
 * @param {boolean} deps.send
 * @param {string} deps.locale
 * @param {string} deps.appUrl
 * @param {(args: object) => Promise<{sent?: boolean}>} deps.sendEmail
 * @param {() => Promise<{limited: boolean}>} [deps.claimSendWindow]  repeat guard
 * @param {Date} [deps.now]
 */
export async function runDeletionNotice({ prisma, enabledAtRaw, send, locale, appUrl, sendEmail, claimSendWindow, now = new Date() }) {
  const enabledAt = parseDeletionEnabledAt(enabledAtRaw, now)
  if (!enabledAt) {
    return { ok: false, status: 409, error: 'Automatic deletion is not enabled (EXPIRED_EVENT_DELETION_ENABLED_AT); nothing to announce.' }
  }
  if (!DELETION_NOTICE_LOCALES.includes(locale)) {
    return { ok: false, status: 400, error: `locale must be one of ${DELETION_NOTICE_LOCALES.join(', ')}` }
  }

  const events = await prisma.event.findMany({
    where: { archiveLocked: false, expiredAt: { not: null }, ownerId: { not: null } },
    select: {
      id: true, name: true, slug: true, createdAt: true, expiredAt: true, billingTier: true,
      vaultExtendedUntil: true, gracePeriodUntil: true, archiveLocked: true,
      owner: { select: { id: true, email: true, plan: true, subscriptionCanceledAt: true, emailNotificationsEnabled: true } },
    },
    orderBy: { expiredAt: 'asc' },
  })

  const byOwner = new Map()
  let skippedNotExpired = 0
  for (const event of events) {
    const state = resolveEventRetentionState({ event, ownerPlan: event.owner?.plan, ownerSubscriptionCanceledAt: event.owner?.subscriptionCanceledAt, now })
    if (!state.isExpired || !event.owner?.email) { skippedNotExpired += 1; continue }
    const entry = byOwner.get(event.owner.id) || { owner: event.owner, events: [] }
    entry.events.push({ id: event.id, name: event.name || event.slug, deletionDate: resolveDeletionDueAt({ expiredAt: event.expiredAt, enabledAt }) })
    byOwner.set(event.owner.id, entry)
  }

  const owners = [...byOwner.values()]
  const summary = {
    dryRun: !send,
    locale,
    owners: owners.length,
    events: owners.reduce((n, o) => n + o.events.length, 0),
    ownersWithNotificationsOff: owners.filter((o) => o.owner.emailNotificationsEnabled === false).length,
    skippedNotExpired,
    earliestDeletion: owners.flatMap((o) => o.events.map((e) => e.deletionDate)).sort((a, b) => a - b)[0]?.toISOString() || null,
  }
  if (!send) return { ok: true, status: 200, ...summary }

  if (claimSendWindow) {
    const guard = await claimSendWindow()
    if (guard?.limited) return { ok: false, status: 409, error: 'The deletion notice was already sent in the last 30 days.', ...summary }
  }

  let sent = 0
  let failed = 0
  for (const { owner, events: list } of owners) {
    try {
      const result = await sendEmail({ owner: { id: owner.id, email: owner.email }, events: list, appUrl, locale })
      if (result?.sent === false) failed += 1
      else sent += 1
    } catch {
      failed += 1
    }
  }
  return { ok: true, status: 200, ...summary, sent, failed }
}
