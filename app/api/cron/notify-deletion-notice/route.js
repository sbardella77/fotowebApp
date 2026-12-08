import { NextResponse } from 'next/server'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { getAppUrl } from '@/lib/server/event-routes'
import { sendEventDeletionNoticeEmail } from '@/lib/server/owner-notification-emails'
import { runDeletionNotice, DELETION_NOTICE_REPEAT_WINDOW_MS } from '@/lib/server/deletion-notice'
import { checkRateLimit } from '@/lib/server/rate-limiter'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// MANUAL, one-off endpoint (deliberately NOT scheduled in vercel.json).
//   GET  /api/cron/notify-deletion-notice?locale=de          -> dry run (counts only)
//   POST /api/cron/notify-deletion-notice?locale=de&send=1   -> sends the notice
// Authorization: Bearer <CRON_SECRET>. See lib/server/deletion-notice.js.

function authorize(request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: 'CRON_SECRET not configured' }, { status: 503 })
  const token = request.headers.get('authorization')?.replace('Bearer ', '')
  if (!token || token !== secret) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return null
}

async function handle(request, { allowSend }) {
  const denied = authorize(request)
  if (denied) return denied
  const prisma = await getPrismaClient()
  if (!prisma) return NextResponse.json({ error: 'Database not available' }, { status: 503 })

  const { searchParams } = new URL(request.url)
  const result = await runDeletionNotice({
    prisma,
    enabledAtRaw: process.env.EXPIRED_EVENT_DELETION_ENABLED_AT,
    send: allowSend && searchParams.get('send') === '1',
    locale: searchParams.get('locale') || 'de',
    appUrl: getAppUrl(),
    sendEmail: sendEventDeletionNoticeEmail,
    claimSendWindow: () => checkRateLimit('deletion-notice:send', 1, DELETION_NOTICE_REPEAT_WINDOW_MS),
  })
  const { status, ...body } = result
  console.log('[cron:notify-deletion-notice]', { dryRun: body.dryRun, owners: body.owners, events: body.events, sent: body.sent, failed: body.failed })
  return NextResponse.json(body, { status })
}

export async function GET(request) {
  return handle(request, { allowSend: false })
}

export async function POST(request) {
  return handle(request, { allowSend: true })
}
