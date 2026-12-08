/**
 * Stripe webhook — checkout.session.* handlers (completed, async payment succeeded/failed, expired)
 * and the extra-free-event credit fulfilment they share.
 *
 * Moved verbatim out of app/api/stripe/webhook/route.js, which still owns
 * signature verification, the event-receipt claim and the dispatch by
 * event.type. No logic changes.
 */
import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { trackServerEvent } from '@/lib/analytics/track-server'
import { getOwnerAnalyticsId } from '@/lib/analytics/identity'
import { sendExtraFreeEventCreditGrantedEmail, sendProEventPurchasedEmail, sendWeddingProPurchasedEmail, sendProfessionalActivatedEmail } from '@/lib/server/billing-emails'
import { EVENT_CHECKOUT_COMPLETED, EVENT_ORIGINAL_DOWNLOAD_CHECKOUT_COMPLETED, EVENT_UPSELL_CONVERSION } from '@/lib/analytics/events'
import { sendOpsAlert } from '@/lib/server/ops-alerts'
import { serializeProviderError } from '@/lib/server/safe-log'
import { markStripeWebhookEventProcessed, StripeWebhookFencingError } from '@/lib/server/stripe-webhook-receipt'
import { StripeWebhookRunOutcome } from '@/lib/server/stripe-webhook-wrapper'
import { fulfillExtraFreeEventCreditCanonical, fulfillExtraFreeEventBuyAndCreate, expireExtraFreeEventCheckout } from '@/lib/server/extra-free-event-fulfillment'
import { getAppUrl } from './shared'

// ── checkout.session.completed ──
async function handleCheckoutSessionCompleted({ event, prisma, attempt }) {
  const session = event.data.object
  const intent = session.metadata?.intent
  const ownerId = session.metadata?.ownerId
  const eventId = session.metadata?.eventId

  // ── High-quality download unlock (guest or owner, no auth required) ──
  if (intent === 'high_quality_download') {
    if (!eventId) {
      // Nothing to write, so nothing to make atomic: the wrapper's
      // standalone markStripeWebhookEventProcessed on this legacy response
      // is already correct and sufficient.
      console.warn('[stripe/webhook] Missing eventId for high_quality_download')
      return NextResponse.json({ received: true })
    }

    // `eventId` above is the SnapRooms gallery Event id from checkout
    // metadata; `stripeEventId` is the Stripe webhook event id used to
    // fence the receipt — kept explicitly distinct within this branch.
    const stripeEventId = event.id

    const existing = await prisma.event.findFirst({
      where: { id: eventId, originalDownloadCheckoutSessionId: session.id },
    })
    if (existing) {
      // Already fulfilled: nothing to write, standalone finalization.
      console.log(`[stripe/webhook] Event ${existing.slug} already fulfilled for download unlock session ${session.id}`)
      return NextResponse.json({ received: true })
    }

    let updatedEvent
    try {
      await prisma.$transaction(async (tx) => {
        updatedEvent = await tx.event.update({
          where: { id: eventId },
          data: {
            originalDownloadUnlocked: true,
            originalDownloadCheckoutSessionId: session.id,
            updatedAt: new Date(),
          },
        })

        await tx.upsellEvent.create({
          data: {
            eventName: EVENT_UPSELL_CONVERSION,
            upsellType: session.metadata?.upsellType || 'original_quality_unlock',
            source: session.metadata?.upsellSource || 'lightbox',
            ctaPlan: 'unlock',
            eventId: eventId || null,
            eventSlug: session.metadata?.roomSlug || null,
          },
        })

        await markStripeWebhookEventProcessed({ prisma: tx, eventId: stripeEventId, attempt })
      })
    } catch (dbError) {
      if (dbError instanceof StripeWebhookFencingError) {
        // Another worker already reclaimed this delivery; Prisma already
        // rolled back the Event/UpsellEvent writes above. Let the wrapper
        // handle it (503, no markFailed with this now-stale attempt).
        throw dbError
      }
      if (dbError instanceof Prisma.PrismaClientKnownRequestError && dbError.code === 'P2025') {
        // The Event was deleted/unavailable: the transaction rolled back on
        // its own (no business state committed), so this is a legitimate
        // skip, not a finalized receipt — legacy response, standalone
        // finalization by the wrapper, never the tagged outcome.
        console.warn('[stripe/webhook] Event not found for fulfillment, skipping:', eventId)
        return NextResponse.json({ received: true })
      }
      console.error('[stripe/webhook] Failed to unlock original downloads:', serializeProviderError('db', 'unlock_original_downloads', dbError))
      await sendOpsAlert({
        severity: 'critical',
        type: 'billing:webhook:download_unlock_failed',
        title: 'Original download unlock fulfillment failed',
        message: dbError.message,
        context: {
          stripeEventId: event?.id,
          stripeSessionId: session.id,
          eventId,
          roomSlug: session.metadata?.roomSlug,
        },
      })
      return NextResponse.json({ error: 'Database update failed' }, { status: 500 })
    }

    trackServerEvent(
      EVENT_ORIGINAL_DOWNLOAD_CHECKOUT_COMPLETED,
      {
        billing_intent: intent,
        event_id: eventId,
        room_slug: session.metadata?.roomSlug || null,
        stripe_session_id: session.id,
      },
      // No Owner auth is required for this purchase (guest or owner) — never
      // fall back to session.customer_email or the Stripe customer id here,
      // only the room's own slug/eventId. A raw Stripe customer id would
      // let PostHog link separate anonymous guest purchases together via
      // distinctId even with personProfile:false (PRIVACY-SERVER-003A/B) —
      // the room-scoped identifier gives the same within-room correlation
      // without that cross-purchase linkage. No reliable Person exists for
      // this branch, so this is captured as a non-person event —
      // $process_person_profile:false means this value can never become a
      // PostHog Person regardless.
      { distinctId: `room:${session.metadata?.roomSlug || eventId}`, personProfile: false }
    )

    trackServerEvent(
      EVENT_UPSELL_CONVERSION,
      {
        billing_intent: intent,
        upsell_type: session.metadata?.upsellType || 'original_quality_unlock',
        source: session.metadata?.upsellSource || 'lightbox',
        event_id: eventId,
        room_slug: session.metadata?.roomSlug || null,
        stripe_session_id: session.id,
      },
      // No Owner auth is required for this purchase (guest or owner) — never
      // fall back to session.customer_email or the Stripe customer id here,
      // only the room's own slug/eventId. A raw Stripe customer id would
      // let PostHog link separate anonymous guest purchases together via
      // distinctId even with personProfile:false (PRIVACY-SERVER-003A/B) —
      // the room-scoped identifier gives the same within-room correlation
      // without that cross-purchase linkage. No reliable Person exists for
      // this branch, so this is captured as a non-person event —
      // $process_person_profile:false means this value can never become a
      // PostHog Person regardless.
      { distinctId: `room:${session.metadata?.roomSlug || eventId}`, personProfile: false }
    )

    console.log(`[stripe/webhook] Event ${updatedEvent.slug} unlocked for original quality downloads`)

    return {
      kind: StripeWebhookRunOutcome.RECEIPT_ALREADY_FINALIZED,
      response: NextResponse.json({ received: true }),
    }
  }

  if (!ownerId) {
    console.warn('[stripe/webhook] Missing ownerId in session metadata')
    await sendOpsAlert({
      severity: 'warning',
      type: 'billing:webhook:missing_owner_id',
      title: 'Stripe checkout.session.completed missing ownerId',
      message: 'The checkout session metadata did not include ownerId.',
      context: { stripeEventId: event?.id, stripeSessionId: session.id, intent },
    })
    return NextResponse.json({ received: true })
  }

  // ── Extra Free Event one-time credit ──
  if (intent === 'extra_event') {
    const postPurchaseAction = session.metadata?.postPurchaseAction

    // Stripe webhook event id, kept explicit and distinct from any
    // business-entity id to fence the receipt for the canonical credit path.
    const stripeEventId = event.id

    // New canonical path: every extra_event checkout has a unique pending row.
    const pendingCheckout = await prisma.extraFreeEventCheckout.findUnique({
      where: { stripeCheckoutSessionId: session.id },
    })

    if (pendingCheckout) {
      // Payment-safety gate (STEP: billing PR 1) — checkout.session.completed
      // fires whether or not payment has actually settled. Synchronous
      // methods (cards) are 'paid' by the time this fires, but delayed/async
      // methods (e.g. bank debits) can complete this event with
      // payment_status still 'unpaid', settling later via a separate
      // checkout.session.async_payment_succeeded event. Fulfillment must
      // never run ahead of confirmed payment — no code-level restriction to
      // synchronous-only payment methods exists (checkout-session/route.js
      // sets no payment_method_types), so this cannot be assumed away.
      if (session.payment_status !== 'paid') {
        console.log(
          `[stripe/webhook] Extra free event checkout ${pendingCheckout.id} completed with payment_status!=paid, deferring fulfillment to async_payment_succeeded`,
        )
        return NextResponse.json({ received: true })
      }

      const finalizeInTransaction = (tx) => markStripeWebhookEventProcessed({ prisma: tx, eventId: stripeEventId, attempt })
      const fulfillmentArgs = { prisma, session, ownerId, intent, pendingCheckout, finalizeInTransaction }

      await (postPurchaseAction === 'create_event'
        ? fulfillExtraFreeEventBuyAndCreate(fulfillmentArgs)
        : fulfillExtraFreeEventCreditCanonical(fulfillmentArgs))

      return {
        kind: StripeWebhookRunOutcome.RECEIPT_ALREADY_FINALIZED,
        response: NextResponse.json({ received: true }),
      }
    }

    // Legacy fallback: sessions created before the pending-row migration —
    // no local ExtraFreeEventCheckout row exists to gate/correlate against.
    if (session.payment_status !== 'paid') {
      console.log('[stripe/webhook] Legacy extra free event session completed with payment_status!=paid, deferring fulfillment')
      return NextResponse.json({ received: true })
    }
    return await fulfillExtraFreeEventCredit({ prisma, session, ownerId, intent, stripeEventId, attempt })
  }

  // ── Event-based one-time purchase ──
  if (intent === 'pro_event' || intent === 'wedding_pro') {
    if (!eventId) {
      console.warn('[stripe/webhook] Missing eventId for event-based purchase:', intent)
      return NextResponse.json({ received: true })
    }

    // `eventId` above is the SnapRooms gallery Event id from checkout
    // metadata; `stripeEventId` is the Stripe webhook event id used to
    // fence the receipt — kept explicitly distinct within this branch.
    const stripeEventId = event.id

    // Idempotency: skip if this exact session already fulfilled
    const existing = await prisma.event.findFirst({
      where: { id: eventId, stripeCheckoutSessionId: session.id },
    })
    if (existing) {
      console.log(`[stripe/webhook] Event ${existing.slug} already fulfilled for session ${session.id}`)
      return NextResponse.json({ received: true })
    }

    const eventBeforeUpdate = await prisma.event.findUnique({
      where: { id: eventId },
      select: { billingTier: true },
    })
    if (eventBeforeUpdate?.billingTier === intent) {
      console.log(`[stripe/webhook] Event ${eventId} already has billingTier=${intent}, skipping`)
      return NextResponse.json({ received: true })
    }
    if (intent === 'pro_event' && eventBeforeUpdate?.billingTier === 'wedding_pro') {
      console.log(`[stripe/webhook] Event ${eventId} is already Wedding Pro, skipping pro_event downgrade`)
      return NextResponse.json({ received: true })
    }

    let updatedEvent
    try {
      await prisma.$transaction(async (tx) => {
        updatedEvent = await tx.event.update({
          where: { id: eventId },
          data: {
            billingTier: intent,
            stripeCheckoutSessionId: session.id,
            billingPurchasedAt: new Date(),
          },
        })

        await tx.upsellEvent.create({
          data: {
            eventName: EVENT_UPSELL_CONVERSION,
            upsellType: session.metadata?.upsellType || intent,
            source: session.metadata?.upsellSource || session.metadata?.entryPoint || 'unknown',
            ctaPlan: intent,
            ownerId: ownerId || null,
            eventId: eventId || null,
            eventSlug: session.metadata?.roomSlug || null,
          },
        })

        await markStripeWebhookEventProcessed({ prisma: tx, eventId: stripeEventId, attempt })
      })
    } catch (dbError) {
      if (dbError instanceof StripeWebhookFencingError) {
        // Another worker already reclaimed this delivery; Prisma already
        // rolled back the Event/UpsellEvent writes above. Let the wrapper
        // handle it (503, no markFailed with this now-stale attempt).
        throw dbError
      }
      // If event was deleted, don't retry forever
      if (dbError instanceof Prisma.PrismaClientKnownRequestError && dbError.code === 'P2025') {
        console.warn('[stripe/webhook] Event not found for fulfillment, skipping:', eventId)
        return NextResponse.json({ received: true })
      }
      console.error('[stripe/webhook] Failed to update event billing:', serializeProviderError('db', 'update_event_billing', dbError))
      await sendOpsAlert({
        severity: 'critical',
        type: 'billing:webhook:event_upgrade_failed',
        title: 'Event-level purchase fulfillment failed',
        message: dbError.message,
        context: {
          stripeEventId: event?.id,
          stripeSessionId: session.id,
          ownerId,
          eventId,
          intent,
          roomSlug: session.metadata?.roomSlug,
        },
      })
      return NextResponse.json({ error: 'Database update failed' }, { status: 500 })
    }

    const appUrl = getAppUrl()
    if (intent === 'wedding_pro') {
      await sendWeddingProPurchasedEmail({ owner: { id: ownerId, email: session.metadata?.ownerEmail }, event: updatedEvent, appUrl })
    } else {
      await sendProEventPurchasedEmail({ owner: { id: ownerId, email: session.metadata?.ownerEmail }, event: updatedEvent, appUrl })
    }

    trackServerEvent(
      EVENT_CHECKOUT_COMPLETED,
      {
        billing_intent: intent,
        event_id: eventId,
        room_slug: session.metadata?.roomSlug || null,
        stripe_session_id: session.id,
      },
      { distinctId: getOwnerAnalyticsId(ownerId), personProfile: true }
    )

    trackServerEvent(
      EVENT_UPSELL_CONVERSION,
      {
        billing_intent: intent,
        upsell_type: session.metadata?.upsellType || intent,
        source: session.metadata?.upsellSource || session.metadata?.entryPoint || 'unknown',
        event_id: eventId,
        room_slug: session.metadata?.roomSlug || null,
        stripe_session_id: session.id,
      },
      { distinctId: getOwnerAnalyticsId(ownerId), personProfile: true }
    )

    console.log(`[stripe/webhook] Event ${updatedEvent.slug} upgraded to ${intent}`)

    return {
      kind: StripeWebhookRunOutcome.RECEIPT_ALREADY_FINALIZED,
      response: NextResponse.json({ received: true }),
    }
  }

  // ── Account-level recurring subscription ──
  else if (intent === 'professional') {
    // Stripe webhook event id, kept explicit and distinct from any
    // business-entity id to fence the receipt for this branch.
    const stripeEventId = event.id

    // Idempotency: skip if this exact session already fulfilled
    const existing = await prisma.owner.findFirst({
      where: { id: ownerId, stripeCheckoutSessionId: session.id },
    })
    if (existing) {
      console.log(`[stripe/webhook] Owner ${existing.id} already fulfilled for session ${session.id}`)
      return NextResponse.json({ received: true })
    }

    let owner
    try {
      await prisma.$transaction(async (tx) => {
        owner = await tx.owner.update({
          where: { id: ownerId },
          data: {
            plan: 'professional',
            subscriptionStatus: 'active',
            stripeSubscriptionId: session.subscription || null,
            stripeCheckoutSessionId: session.id,
            subscriptionBillingInterval: session.metadata?.billingInterval === 'annual' ? 'annual' : 'monthly',
            planUpdatedAt: new Date(),
            // Clear any previous failure/cancellation timestamps on re-subscription.
            paymentFailedAt: null,
            subscriptionGraceUntil: null,
            subscriptionCanceledAt: null,
            lastPaymentError: null,
            // Billing ordering cursor: a new subscription scope starts with no
            // history — markers stay null until the first real webhook
            // establishes a Stripe-origin watermark (STEP 5.3b design).
            stripeBillingCursorSubscriptionId: session.subscription || null,
            lastStripeSubscriptionEventCreated: null,
            lastStripeInvoiceEventCreated: null,
          },
        })

        await tx.upsellEvent.create({
          data: {
            eventName: EVENT_UPSELL_CONVERSION,
            upsellType: session.metadata?.upsellType || intent,
            source: session.metadata?.upsellSource || session.metadata?.entryPoint || 'unknown',
            ctaPlan: intent,
            ownerId: owner.id,
          },
        })

        await markStripeWebhookEventProcessed({ prisma: tx, eventId: stripeEventId, attempt })
      })
    } catch (dbError) {
      if (dbError instanceof StripeWebhookFencingError) {
        // Another worker already reclaimed this delivery; Prisma already
        // rolled back the Owner/UpsellEvent writes above. Let the wrapper
        // handle it (503, no markFailed with this now-stale attempt).
        throw dbError
      }
      if (dbError instanceof Prisma.PrismaClientKnownRequestError && dbError.code === 'P2025') {
        console.warn('[stripe/webhook] Owner not found for fulfillment, skipping:', ownerId)
        return NextResponse.json({ received: true })
      }
      console.error('[stripe/webhook] Failed to update owner plan:', serializeProviderError('db', 'update_owner_plan', dbError))
      await sendOpsAlert({
        severity: 'critical',
        type: 'billing:webhook:professional_upgrade_failed',
        title: 'Professional subscription fulfillment failed',
        message: dbError.message,
        context: {
          stripeEventId: event?.id,
          stripeSessionId: session.id,
          ownerId,
          stripeSubscriptionId: session.subscription,
        },
      })
      return NextResponse.json({ error: 'Database update failed' }, { status: 500 })
    }

    await sendProfessionalActivatedEmail({ owner, appUrl: getAppUrl() })

    trackServerEvent(
      EVENT_CHECKOUT_COMPLETED,
      {
        billing_intent: intent,
        stripe_session_id: session.id,
        stripe_subscription_id: session.subscription,
      },
      { distinctId: getOwnerAnalyticsId(owner.id), personProfile: true }
    )

    trackServerEvent(
      EVENT_UPSELL_CONVERSION,
      {
        billing_intent: intent,
        upsell_type: session.metadata?.upsellType || intent,
        source: session.metadata?.upsellSource || session.metadata?.entryPoint || 'unknown',
        stripe_session_id: session.id,
        stripe_subscription_id: session.subscription,
      },
      { distinctId: getOwnerAnalyticsId(owner.id), personProfile: true }
    )

    console.log('[stripe/webhook] Owner upgraded to Professional:', owner.id)

    return {
      kind: StripeWebhookRunOutcome.RECEIPT_ALREADY_FINALIZED,
      response: NextResponse.json({ received: true }),
    }
  }

  else {
    console.warn('[stripe/webhook] Unknown checkout intent:', intent)
    await sendOpsAlert({
      severity: 'warning',
      type: 'billing:webhook:unknown_intent',
      title: 'Unknown checkout intent in Stripe webhook',
      message: `Received checkout.session.completed with intent=${intent}`,
      context: { stripeEventId: event?.id, stripeSessionId: session.id, intent },
    })
  }

  return NextResponse.json({ received: true })
}

// ── checkout.session.async_payment_succeeded ──
// Fires when a delayed/asynchronous payment method (e.g. a bank debit) that
// was still 'unpaid' at checkout.session.completed time finally settles as
// paid. Only extra_event's canonical (pendingCheckout-based) path is wired
// here — the legacy pre-migration fallback has no local row to correlate
// against and is, by construction, a decaying historical-only path.
async function handleCheckoutSessionAsyncPaymentSucceeded({ event, prisma, attempt }) {
  const session = event.data.object
  const intent = session.metadata?.intent
  const ownerId = session.metadata?.ownerId

  if (intent !== 'extra_event' || !ownerId) {
    return NextResponse.json({ received: true })
  }

  if (session.payment_status !== 'paid') {
    console.warn('[stripe/webhook] checkout.session.async_payment_succeeded without payment_status=paid, skipping')
    return NextResponse.json({ received: true })
  }

  const stripeEventId = event.id
  const postPurchaseAction = session.metadata?.postPurchaseAction

  const pendingCheckout = await prisma.extraFreeEventCheckout.findUnique({
    where: { stripeCheckoutSessionId: session.id },
  })
  if (!pendingCheckout) {
    console.warn('[stripe/webhook] async_payment_succeeded: no pending checkout found, skipping')
    return NextResponse.json({ received: true })
  }

  const finalizeInTransaction = (tx) => markStripeWebhookEventProcessed({ prisma: tx, eventId: stripeEventId, attempt })
  const fulfillmentArgs = { prisma, session, ownerId, intent, pendingCheckout, finalizeInTransaction }

  await (postPurchaseAction === 'create_event'
    ? fulfillExtraFreeEventBuyAndCreate(fulfillmentArgs)
    : fulfillExtraFreeEventCreditCanonical(fulfillmentArgs))

  return {
    kind: StripeWebhookRunOutcome.RECEIPT_ALREADY_FINALIZED,
    response: NextResponse.json({ received: true }),
  }
}

// ── checkout.session.async_payment_failed ──
// A delayed/asynchronous payment method ultimately failed to settle. This
// is NOT the same as the existing 'failed' checkout status, which means
// "payment succeeded, auto-create failed, compensation credit granted" —
// reusing it here would corrupt that signal. No entitlement is granted, no
// local status is changed: the checkout stays 'checkout_created' so the
// customer can retry with a new checkout, or a future authoritative
// reconciliation pass can resolve any long-lived case against Stripe's own
// current state. No new terminal state is invented from this event alone.
async function handleCheckoutSessionAsyncPaymentFailed({ event }) {
  const session = event.data.object
  const intent = session.metadata?.intent

  if (intent !== 'extra_event') {
    return NextResponse.json({ received: true })
  }

  console.log('[stripe/webhook] Extra free event async payment failed — no local state change, checkout remains checkout_created')
  return NextResponse.json({ received: true })
}

// ── checkout.session.expired ──
// The Checkout Session itself reached Stripe's terminal 'expired' state
// (unpaid, permanently unpayable — a session cannot later transition to
// complete once expired). Transitions a local 'checkout_created' row to
// 'expired'; every other local status is left untouched, never downgraded.
async function handleCheckoutSessionExpired({ event, prisma, attempt }) {
  const session = event.data.object
  const intent = session.metadata?.intent

  if (intent !== 'extra_event') {
    return NextResponse.json({ received: true })
  }

  const stripeEventId = event.id

  const pendingCheckout = await prisma.extraFreeEventCheckout.findFirst({
    where: { stripeCheckoutSessionId: session.id },
  })
  if (!pendingCheckout) {
    return NextResponse.json({ received: true })
  }

  const finalizeInTransaction = (tx) => markStripeWebhookEventProcessed({ prisma: tx, eventId: stripeEventId, attempt })
  const result = await expireExtraFreeEventCheckout({ prisma, pendingCheckout, finalizeInTransaction })

  console.log(
    `[stripe/webhook] Extra free event checkout ${pendingCheckout.id}: ${result.status}${result.reason ? ` (${result.reason})` : ''}`,
  )

  return {
    kind: StripeWebhookRunOutcome.RECEIPT_ALREADY_FINALIZED,
    response: NextResponse.json({ received: true }),
  }
}

// ── Helper: Extra Free Event credit fulfillment (legacy path, atomic —
// sessions created before the pending-row migration, no pendingCheckout row) ──
async function fulfillExtraFreeEventCredit({ prisma, session, ownerId, intent, stripeEventId, attempt }) {
  const existing = await prisma.owner.findFirst({
    where: { id: ownerId, extraEventCheckoutSessionId: session.id },
  })
  if (existing) {
    console.log(`[stripe/webhook] Owner ${existing.id} already fulfilled for extra free event session ${session.id}`)
    return NextResponse.json({ received: true })
  }

  let updatedOwner
  try {
    updatedOwner = await prisma.$transaction(async (tx) => {
      const owner = await tx.owner.update({
        where: { id: ownerId },
        data: {
          extraEventCredits: { increment: 1 },
          extraEventCheckoutSessionId: session.id,
          updatedAt: new Date(),
        },
      })

      await tx.upsellEvent.create({
        data: {
          eventName: EVENT_UPSELL_CONVERSION,
          upsellType: session.metadata?.upsellType || 'extra_event',
          source: session.metadata?.upsellSource || session.metadata?.entryPoint || 'unknown',
          ctaPlan: 'extra_event',
          ownerId: ownerId || null,
        },
      })

      await markStripeWebhookEventProcessed({ prisma: tx, eventId: stripeEventId, attempt })

      return owner
    })
  } catch (dbError) {
    if (dbError instanceof StripeWebhookFencingError) {
      // Another worker already reclaimed this delivery; Prisma already
      // rolled back the credit/marker/UpsellEvent writes above. Let the
      // wrapper handle it (503, no markFailed with this now-stale attempt).
      throw dbError
    }
    if (dbError instanceof Prisma.PrismaClientKnownRequestError && dbError.code === 'P2025') {
      console.warn('[stripe/webhook] Owner not found for extra free event fulfillment, skipping:', ownerId)
      return NextResponse.json({ received: true })
    }
    console.error('[stripe/webhook] Failed to grant extra free event credit:', serializeProviderError('db', 'grant_extra_free_event_credit', dbError))
    await sendOpsAlert({
      severity: 'critical',
      type: 'billing:extra_free_event:credit_grant_failed',
      title: 'Extra Free Event credit grant failed',
      message: dbError.message,
      context: {
        stripeSessionId: session.id,
        ownerId,
        pendingCheckoutId: undefined,
      },
    })
    return NextResponse.json({ error: 'Database update failed' }, { status: 500 })
  }

  trackServerEvent(
    EVENT_CHECKOUT_COMPLETED,
    {
      billing_intent: intent,
      product_type: session.metadata?.productType || 'extra_free_event',
      restrictions: session.metadata?.restrictions || 'free_plan',
      stripe_session_id: session.id,
      extra_event_credits: updatedOwner.extraEventCredits,
    },
    { distinctId: getOwnerAnalyticsId(ownerId), personProfile: true }
  )

  trackServerEvent(
    EVENT_UPSELL_CONVERSION,
    {
      billing_intent: intent,
      upsell_type: session.metadata?.upsellType || 'extra_event',
      product_type: session.metadata?.productType || 'extra_free_event',
      restrictions: session.metadata?.restrictions || 'free_plan',
      source: session.metadata?.upsellSource || session.metadata?.entryPoint || 'unknown',
      stripe_session_id: session.id,
      extra_event_credits: updatedOwner.extraEventCredits,
    },
    { distinctId: getOwnerAnalyticsId(ownerId), personProfile: true }
  )

  console.log(`[stripe/webhook] Owner ${updatedOwner.id} granted extra free event credit. Total credits: ${updatedOwner.extraEventCredits}`)

  await sendExtraFreeEventCreditGrantedEmail({
    owner: updatedOwner,
    credits: updatedOwner.extraEventCredits,
    appUrl: getAppUrl(),
  })

  return {
    kind: StripeWebhookRunOutcome.RECEIPT_ALREADY_FINALIZED,
    response: NextResponse.json({ received: true }),
  }
}

export {
  handleCheckoutSessionCompleted,
  handleCheckoutSessionAsyncPaymentSucceeded,
  handleCheckoutSessionAsyncPaymentFailed,
  handleCheckoutSessionExpired,
}
