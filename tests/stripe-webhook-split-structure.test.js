import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const read = (rel) => readFileSync(resolve(import.meta.dirname, '..', rel), 'utf8')
const ROUTE = read('app/api/stripe/webhook/route.js')

describe('Stripe webhook split by event type', () => {
  it.each([
    ['checkout.session.completed', 'handleCheckoutSessionCompleted', 'checkout'],
    ['checkout.session.async_payment_succeeded', 'handleCheckoutSessionAsyncPaymentSucceeded', 'checkout'],
    ['checkout.session.async_payment_failed', 'handleCheckoutSessionAsyncPaymentFailed', 'checkout'],
    ['checkout.session.expired', 'handleCheckoutSessionExpired', 'checkout'],
    ['customer.subscription.updated', 'handleSubscriptionUpdated', 'subscription'],
    ['customer.subscription.deleted', 'handleSubscriptionDeleted', 'subscription'],
    ['invoice.payment_failed', 'handleInvoicePaymentFailed', 'invoice'],
    ['invoice.payment_succeeded', 'handleInvoicePaymentSucceeded', 'invoice'],
  ])('%s → %s from lib/server/stripe-webhook/%s', (type, handler, mod) => {
    expect(ROUTE).toContain(`event.type === '${type}'`)
    expect(ROUTE).toMatch(new RegExp(`import \\{[^}]*\\b${handler}\\b[^}]*\\} from '@/lib/server/stripe-webhook/${mod}'`))
    expect(read(`lib/server/stripe-webhook/${mod}.js`)).toMatch(new RegExp(`async function ${handler}\\(`))
  })

  it('the route keeps signature verification and stays small', () => {
    expect(ROUTE).toMatch(/constructEvent|verifyStripeWebhook|stripe-signature/i)
    expect(ROUTE.split('\n').length).toBeLessThan(250)
  })
})
