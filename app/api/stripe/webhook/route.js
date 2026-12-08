import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { getStripe } from '@/lib/server/stripe'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { sendOpsAlert } from '@/lib/server/ops-alerts'
import { claimStripeWebhookEvent, StripeWebhookClaimAction } from '@/lib/server/stripe-webhook-receipt'
import { processClaimedStripeWebhookEvent } from '@/lib/server/stripe-webhook-wrapper'
import { handleCheckoutSessionCompleted, handleCheckoutSessionAsyncPaymentSucceeded, handleCheckoutSessionAsyncPaymentFailed, handleCheckoutSessionExpired } from '@/lib/server/stripe-webhook/checkout'
import { handleSubscriptionUpdated, handleSubscriptionDeleted } from '@/lib/server/stripe-webhook/subscription'
import { handleInvoicePaymentFailed, handleInvoicePaymentSucceeded } from '@/lib/server/stripe-webhook/invoice'

export const dynamic = 'force-dynamic'

// The only Stripe event types this endpoint acts on. Anything else is
// acknowledged with 200 and never gets a durable receipt — there is no
// business action to protect, so claiming it would just grow the table.
const HANDLED_STRIPE_EVENT_TYPES = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'checkout.session.expired',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.payment_failed',
  'invoice.payment_succeeded',
])


export async function POST(request) {
  const stripe = getStripe()
  const payload = await request.text()
  const signature = request.headers.get('stripe-signature')

  let event
  try {
    event = stripe.webhooks.constructEvent(
      payload,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    )
  } catch (err) {
    console.error('[stripe/webhook] Signature verification failed:', err.message)
    await sendOpsAlert({
      severity: 'warning',
      type: 'stripe:webhook:signature_failed',
      title: 'Stripe webhook signature verification failed',
      message: err.message,
      context: { stripeEventId: event?.id },
    })
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  // Unsupported event types are decided from the (now signature-verified)
  // event alone — before touching Prisma at all — so their response never
  // depends on database availability.
  if (!HANDLED_STRIPE_EVENT_TYPES.has(event.type)) {
    return NextResponse.json({ received: true })
  }

  const prisma = await getPrismaClient()
  if (!prisma) {
    console.error('[stripe/webhook] Database unavailable')
    await sendOpsAlert({
      severity: 'critical',
      type: 'db:unavailable',
      title: 'Database unavailable when handling Stripe webhook',
      message: 'Prisma client could not be initialized during a Stripe webhook delivery.',
      context: { stripeEventId: event?.id, stripeEventType: event?.type },
    })
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 })
  }

  const stripeEventId = event.id
  const claim = await claimStripeWebhookEvent({ prisma, eventId: stripeEventId, eventType: event.type })

  if (claim.action === StripeWebhookClaimAction.ALREADY_PROCESSED) {
    return NextResponse.json({ received: true })
  }

  if (claim.action === StripeWebhookClaimAction.IN_PROGRESS) {
    // Retry-After is a hint, not a guarantee Stripe honors it exactly — the
    // non-2xx status alone is what keeps this delivery eligible for
    // Stripe's own retry/backoff policy.
    return NextResponse.json(
      { received: false, code: 'webhook_processing_in_progress' },
      { status: 503, headers: { 'Retry-After': '5' } }
    )
  }

  const processingAttempt = claim.receipt.attempts

  if (event.type === 'checkout.session.completed') {
    return processClaimedStripeWebhookEvent({
      prisma,
      eventId: stripeEventId,
      attempt: processingAttempt,
      run: () => handleCheckoutSessionCompleted({ event, prisma, attempt: processingAttempt }),
    })
  }

  if (event.type === 'checkout.session.async_payment_succeeded') {
    return processClaimedStripeWebhookEvent({
      prisma,
      eventId: stripeEventId,
      attempt: processingAttempt,
      run: () => handleCheckoutSessionAsyncPaymentSucceeded({ event, prisma, attempt: processingAttempt }),
    })
  }

  if (event.type === 'checkout.session.async_payment_failed') {
    return processClaimedStripeWebhookEvent({
      prisma,
      eventId: stripeEventId,
      attempt: processingAttempt,
      run: () => handleCheckoutSessionAsyncPaymentFailed({ event }),
    })
  }

  if (event.type === 'checkout.session.expired') {
    return processClaimedStripeWebhookEvent({
      prisma,
      eventId: stripeEventId,
      attempt: processingAttempt,
      run: () => handleCheckoutSessionExpired({ event, prisma, attempt: processingAttempt }),
    })
  }

  if (event.type === 'customer.subscription.updated') {
    return processClaimedStripeWebhookEvent({
      prisma,
      eventId: stripeEventId,
      attempt: processingAttempt,
      run: () => handleSubscriptionUpdated({ event, prisma, stripe, attempt: processingAttempt }),
    })
  }

  if (event.type === 'customer.subscription.deleted') {
    return processClaimedStripeWebhookEvent({
      prisma,
      eventId: stripeEventId,
      attempt: processingAttempt,
      run: () => handleSubscriptionDeleted({ event, prisma, stripe, attempt: processingAttempt }),
    })
  }

  if (event.type === 'invoice.payment_failed') {
    return processClaimedStripeWebhookEvent({
      prisma,
      eventId: stripeEventId,
      attempt: processingAttempt,
      run: () => handleInvoicePaymentFailed({ event, prisma, stripe, attempt: processingAttempt }),
    })
  }

  if (event.type === 'invoice.payment_succeeded') {
    return processClaimedStripeWebhookEvent({
      prisma,
      eventId: stripeEventId,
      attempt: processingAttempt,
      run: () => handleInvoicePaymentSucceeded({ event, prisma, stripe, attempt: processingAttempt }),
    })
  }
}























