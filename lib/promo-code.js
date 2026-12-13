/** Cookie holding a promotion code from a shared ?promo= link. */
export const PROMO_COOKIE_NAME = 'SR_PROMO'

/**
 * Look up an active Stripe promotion code by its customer-facing code.
 * Returns the promotion code id, or null when it does not exist, is
 * inactive or expired, or Stripe cannot be reached (checkout then just
 * shows the manual "Add promotion code" field).
 */
export async function findActivePromotionCodeId(stripe, rawCode) {
  const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : ''
  if (!/^[A-Z0-9]{3,40}$/.test(code)) return null
  try {
    const { data } = await stripe.promotionCodes.list({ code, active: true, limit: 1 })
    const promo = data?.[0]
    if (!promo) return null
    if (promo.expires_at && promo.expires_at * 1000 <= Date.now()) return null
    return promo.id
  } catch {
    return null
  }
}
