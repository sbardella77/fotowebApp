import { NextResponse } from 'next/server'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { getGalleryRepository } from '@/lib/server/gallery-repository'
import { deleteEventAndStorage } from '@/lib/server/event-routes'
import { runExpiredEventDeletion } from '@/lib/server/expired-event-deletion'
import { sendOpsAlert } from '@/lib/server/ops-alerts'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Step 3 of docs/retention-policy.md: permanently delete events 15 days
// after expiry. Dry run (reports only) unless EXPIRED_EVENT_DELETION_ENABLED_AT
// is set — see lib/server/expired-event-deletion.js for every safeguard.

function verifyCronAuth(request) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    console.error('[cron:delete-expired-events] CRON_SECRET not configured')
    return { ok: false, error: 'CRON_SECRET not configured', status: 503 }
  }
  const token = request.headers.get('authorization')?.replace('Bearer ', '')
  if (!token || token !== secret) {
    console.warn('[cron:delete-expired-events] Unauthorized attempt')
    return { ok: false, error: 'Unauthorized', status: 401 }
  }
  return { ok: true }
}

async function handle(request) {
  const auth = verifyCronAuth(request)
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const prisma = await getPrismaClient()
  if (!prisma) return NextResponse.json({ error: 'Database not available' }, { status: 503 })

  const start = Date.now()
  try {
    const stats = await runExpiredEventDeletion({
      prisma,
      repository: await getGalleryRepository(),
      deleteEvent: deleteEventAndStorage,
      enabledAtRaw: process.env.EXPIRED_EVENT_DELETION_ENABLED_AT,
      alert: sendOpsAlert,
    })
    const durationMs = Date.now() - start
    console.log(`[cron:delete-expired-events] durationMs=${durationMs}`, stats)
    return NextResponse.json({ ok: true, durationMs, ...stats })
  } catch (error) {
    console.error('[cron:delete-expired-events] run failed')
    try {
      await sendOpsAlert({
        severity: 'warning',
        type: 'ops:cron:delete_expired_events_failed',
        title: 'Delete-expired-events cron failed',
        message: error?.message || 'Unknown error',
        context: { durationMs: Date.now() - start },
      })
    } catch {
      // Alerting must never mask the original failure below.
    }
    return NextResponse.json({ error: 'Delete-expired-events run failed' }, { status: 500 })
  }
}

export async function GET(request) {
  return handle(request)
}

export async function POST(request) {
  return handle(request)
}
