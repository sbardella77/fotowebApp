/**
 * Stripe webhook — Helpers shared by the Stripe webhook handlers.
 *
 * Moved verbatim out of app/api/stripe/webhook/route.js, which still owns
 * signature verification, the event-receipt claim and the dispatch by
 * event.type. No logic changes.
 */


function getAppUrl() {
  return (process.env.NEXT_PUBLIC_BASE_URL || 'https://snaprooms.app').replace(/\/$/, '')
}

export {
  getAppUrl,
}
