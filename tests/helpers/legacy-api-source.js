import { readFileSync } from 'fs'
import { resolve } from 'path'

// The former app/api/[[...path]]/route.js catch-all is being split into
// dedicated modules (code moved verbatim). Source-contract tests that
// asserted over the catch-all read the union of the catch-all and the
// modules its code moved into, so the same invariants keep holding.
export const LEGACY_API_FILES = [
  'app/api/[[...path]]/route.js',
  'lib/server/owner-routes.js',
  'lib/server/photographer-upload-routes.js',
  'lib/server/admin-routes.js',
  'lib/server/ensure-photo-display.js',
]

export function readLegacyApiSource() {
  const root = resolve(import.meta.dirname, '..', '..')
  return LEGACY_API_FILES.map((f) => readFileSync(resolve(root, f), 'utf8')).join('\n')
}

// app/api/stripe/webhook/route.js was split by event type into
// lib/server/stripe-webhook/* (code moved verbatim).
export const STRIPE_WEBHOOK_FILES = [
  'app/api/stripe/webhook/route.js',
  'lib/server/stripe-webhook/shared.js',
  'lib/server/stripe-webhook/checkout.js',
  'lib/server/stripe-webhook/subscription.js',
  'lib/server/stripe-webhook/invoice.js',
]

export function readStripeWebhookSource() {
  const root = resolve(import.meta.dirname, '..', '..')
  return STRIPE_WEBHOOK_FILES.map((f) => readFileSync(resolve(root, f), 'utf8')).join('\n')
}
