import { describe, it, expect, vi, beforeEach } from 'vitest'

const { emailsSend } = vi.hoisted(() => ({ emailsSend: vi.fn() }))
vi.mock('resend', () => ({ Resend: class { constructor() { this.emails = { send: emailsSend } } } }))

import { runDeletionNotice } from '@/lib/server/deletion-notice'
import { sendEventDeletionNoticeEmail } from '@/lib/server/owner-notification-emails'

const NOW = new Date('2026-12-10T10:00:00Z')
const daysAgo = (n) => new Date(NOW.getTime() - n * 86400000)
const owner = (id, extra = {}) => ({ id, email: `${id}@example.test`, plan: 'free', subscriptionCanceledAt: null, emailNotificationsEnabled: true, ...extra })
const expiredEvent = (id, o, extra = {}) => ({
  id, name: `Event ${id}`, slug: `ev-${id}`, createdAt: daysAgo(200), expiredAt: daysAgo(100), billingTier: null,
  vaultExtendedUntil: null, gracePeriodUntil: null, archiveLocked: false, owner: o, ...extra,
})
const base = (events, extra = {}) => ({
  prisma: { event: { findMany: vi.fn().mockResolvedValue(events) } },
  enabledAtRaw: '2026-12-08',
  locale: 'it',
  appUrl: 'https://snaprooms.app',
  sendEmail: vi.fn().mockResolvedValue({ sent: true }),
  claimSendWindow: vi.fn().mockResolvedValue({ limited: false }),
  now: NOW,
  ...extra,
})

describe('runDeletionNotice', () => {
  it('refuses when automatic deletion is not enabled', async () => {
    const r = await runDeletionNotice({ ...base([]), enabledAtRaw: undefined, send: false })
    expect(r).toMatchObject({ ok: false, status: 409 })
  })

  it('rejects unsupported locales', async () => {
    const r = await runDeletionNotice({ ...base([]), locale: 'fr', send: false })
    expect(r).toMatchObject({ ok: false, status: 400 })
  })

  it('dry run: counts owners/events, sends nothing, returns no personal data', async () => {
    const a = owner('a'); const b = owner('b', { emailNotificationsEnabled: false })
    const deps = base([expiredEvent('1', a), expiredEvent('2', a), expiredEvent('3', b)])
    const r = await runDeletionNotice({ ...deps, send: false })
    expect(r).toMatchObject({ ok: true, dryRun: true, owners: 2, events: 3, ownersWithNotificationsOff: 1 })
    expect(r.earliestDeletion).toBe('2026-12-23T00:00:00.000Z')
    expect(deps.sendEmail).not.toHaveBeenCalled()
    expect(JSON.stringify(r)).not.toMatch(/example\.test|Event 1/)
  })

  it('send: one email per owner listing all their expired events with the cron deletion date', async () => {
    const a = owner('a'); const b = owner('b')
    const deps = base([expiredEvent('1', a), expiredEvent('2', a), expiredEvent('3', b)])
    const r = await runDeletionNotice({ ...deps, send: true })
    expect(r).toMatchObject({ sent: 2, failed: 0 })
    const first = deps.sendEmail.mock.calls.find(([arg]) => arg.owner.id === 'a')[0]
    expect(first.events.map((e) => e.name)).toEqual(['Event 1', 'Event 2'])
    expect(first.events[0].deletionDate.toISOString()).toBe('2026-12-23T00:00:00.000Z')
    expect(first.locale).toBe('it')
  })

  it('skips events that are no longer expired (upgraded since marking)', async () => {
    const deps = base([expiredEvent('1', owner('a'), { billingTier: 'pro_event', createdAt: daysAgo(30) })])
    const r = await runDeletionNotice({ ...deps, send: false })
    expect(r).toMatchObject({ owners: 0, events: 0, skippedNotExpired: 1 })
  })

  it('never sends twice within the guard window', async () => {
    const deps = base([expiredEvent('1', owner('a'))], { claimSendWindow: vi.fn().mockResolvedValue({ limited: true }) })
    const r = await runDeletionNotice({ ...deps, send: true })
    expect(r).toMatchObject({ ok: false, status: 409 })
    expect(deps.sendEmail).not.toHaveBeenCalled()
  })
})

describe('sendEventDeletionNoticeEmail', () => {
  beforeEach(() => {
    process.env.RESEND_API_KEY = 're_test'
    process.env.RESEND_FROM_EMAIL = 'SnapRooms <hello@snaprooms.app>'
    globalThis.__snaproomsResendClient = undefined
    emailsSend.mockReset().mockResolvedValue({ data: { id: 'm1' }, error: null })
  })

  it.each([
    ['it', 'Importante: 2 eventi scaduti verranno cancellati', '23 dicembre 2026', 'Vai alla dashboard'],
    ['de', 'Wichtig: 2 abgelaufene Events werden gelöscht', '23. Dezember 2026', 'Zum Dashboard'],
    ['en', 'Important: 2 expired events will be deleted', '23 December 2026', 'Go to dashboard'],
  ])('%s: subject, event list with date and dashboard CTA', async (locale, subject, date, cta) => {
    await sendEventDeletionNoticeEmail({
      owner: { id: 'o1', email: 'o1@example.test' },
      events: [{ name: 'Matrimonio Rossi', deletionDate: new Date('2026-12-23T00:00:00Z') }, { name: 'Festa', deletionDate: new Date('2026-12-23T00:00:00Z') }],
      appUrl: 'https://snaprooms.app',
      locale,
    })
    const payload = emailsSend.mock.calls[0][0]
    expect(payload.to).toBe('o1@example.test')
    expect(payload.subject).toBe(subject)
    expect(payload.html).toContain('Matrimonio Rossi')
    expect(payload.html).toContain(date)
    expect(payload.html).toContain(cta)
    expect(payload.html).toContain('https://snaprooms.app/dashboard')
  })
})
