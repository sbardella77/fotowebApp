/** Cookie holding a promotion code from a shared ?promo= link. */
export const PROMO_COOKIE_NAME = 'SR_PROMO'

export function normalizePromoCode(raw) {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : ''
  return /^[A-Z0-9]{3,40}$/.test(code) ? code : null
}

/**
 * Look up an active Stripe promotion code by its customer-facing code.
 * Returns { id, code, percentOff } or null when it does not exist, is
 * inactive or expired, or Stripe cannot be reached (checkout then just
 * shows the manual "Add promotion code" field, the pricing page shows no
 * banner).
 */
export async function findActivePromotion(stripe, rawCode) {
  const code = normalizePromoCode(rawCode)
  if (!code) return null
  try {
    const { data } = await stripe.promotionCodes.list({ code, active: true, limit: 1 })
    const promo = data?.[0]
    if (!promo) return null
    if (promo.expires_at && promo.expires_at * 1000 <= Date.now()) return null
    // API versions differ: `coupon` (≤ 2025-03) or `promotion.coupon`.
    let coupon = promo.coupon ?? promo.promotion?.coupon ?? null
    if (typeof coupon === 'string' && stripe.coupons?.retrieve) coupon = await stripe.coupons.retrieve(coupon)
    if (coupon && coupon.valid === false) return null
    return { id: promo.id, code, percentOff: typeof coupon?.percent_off === 'number' ? coupon.percent_off : null }
  } catch {
    return null
  }
}

export async function findActivePromotionCodeId(stripe, rawCode) {
  return (await findActivePromotion(stripe, rawCode))?.id ?? null
}
