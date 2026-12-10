import { NextResponse } from 'next/server'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { verifyOwnerSessionToken } from '@/lib/server/owner-auth'
import { resolveCanonicalOwner } from '@/lib/server/owner-resolution'
import { countActiveEvents } from '@/lib/event-retention'

export const dynamic = 'force-dynamic'

export async function GET(request) {
  try {
    const token = request.cookies.get('snaprooms_owner_session')?.value
    const ownerEmail = await verifyOwnerSessionToken(token)
    if (!ownerEmail) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    const prisma = await getPrismaClient()
    if (!prisma) {
      return NextResponse.json({ error: 'Database unavailable' }, { status: 503 })
    }

    const owner = await resolveCanonicalOwner(ownerEmail)
    if (!owner) {
      return NextResponse.json({ error: 'Owner not found' }, { status: 404 })
    }

    const ownerId = owner.id

    const [events, totalPhotos, premiumEvent] = await Promise.all([
      // Only the fields the retention rule needs, to tell active from expired
      prisma.event.findMany({
        where: { ownerId },
        select: { createdAt: true, billingTier: true, vaultExtendedUntil: true, gracePeriodUntil: true, archiveLocked: true },
      }),
      prisma.photo.count({
        where: {
          event: { ownerId },
        },
      }),
      prisma.event.findFirst({
        where: { ownerId, billingTier: { not: null } },
        select: { billingTier: true },
      }),
    ])

    const eventsCount = events.length
    // Same rule as the dashboard's per-event "expired" state
    const activeEventsCount = countActiveEvents(events, owner)

    const hasPremiumEvents = !!premiumEvent
    const hasWeddingPro = premiumEvent?.billingTier === 'wedding_pro'
    const hasProEvent = premiumEvent?.billingTier === 'pro_event'

    return NextResponse.json({
      plan: owner.plan || 'free',
      eventsCount,
      activeEventsCount,
      totalPhotos,
      hasPremiumEvents,
      hasWeddingPro,
      hasProEvent,
    })
  } catch (error) {
    console.error('[analytics/overview] error:', error)
    return NextResponse.json({ error: 'Failed to fetch overview' }, { status: 500 })
  }
}
