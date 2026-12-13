import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import { createCsrfToken } from '@/lib/server/csrf'

vi.mock('@/lib/server/prisma-client', () => ({ getPrismaClient: vi.fn() }))
vi.mock('@/lib/server/stripe', () => ({ getStripe: vi.fn() }))
vi.mock('@/lib/server/owner-auth', () => ({ verifyOwnerSessionToken: vi.fn() }))
vi.mock('@/lib/server/owner-resolution', () => ({ resolveCanonicalOwner: vi.fn() }))

import { POST } from '@/app/api/stripe/checkout-session/route'
import { getPrismaClient } from '@/lib/server/prisma-client'
import { getStripe } from '@/lib/server/stripe'
import { verifyOwnerSessionToken } from '@/lib/server/owner-auth'
import { resolveCanonicalOwner } from '@/lib/server/owner-resolution'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'
import { PROMO_COOKIE_NAME } from '@/lib/promo-code'

const originalEnv = process.env
beforeAll(() => {
  process.env = {
    ...originalEnv,
    NODE_ENV: 'test',
    CSRF_SECRET: 'test-csrf-secret',
    ALLOWED_ORIGINS: 'https://snaprooms.app',
    NEXT_PUBLIC_BASE_URL: 'https://snaprooms.app',
    STRIPE_PRICE_ID_PRO_EVENT: 'price_pro_event_test',
    STRIPE_PRICE_ID_WEDDING_PRO: 'price_wedding_pro_test',
  }
})
afterAll(() => { process.env = originalEnv })

const email = 'owner@example.com'
const baseOwner = { id: 'owner-1', email, plan: 'free', stripeCustomerId: 'cus_test' }

function createRequest(intent, promo) {
  const cookies = { snaprooms_owner_session: 'session', ...(promo ? { [PROMO_COOKIE_NAME]: promo } : {}) }
  const headers = new Map([['origin', 'https://snaprooms.app'], ['x-csrf-token', createCsrfToken(email)]])
  return {
    cookies: { get: vi.fn((name) => (cookies[name] ? { value: cookies[name] } : undefined)) },
    headers: { get: (name) => headers.get(name) },
    json: vi.fn().mockResolvedValue({ intent, eventId: 'evt-1' }),
  }
}

let stripe
beforeEach(() => {
  vi.clearAllMocks()
  getPrismaClient.mockResolvedValue({
    event: { findFirst: vi.fn().mockResolvedValue({ id: 'evt-1', slug: 'abc', billingTier: 'free' }) },
    owner: { update: vi.fn() },
  })
  stripe = {
    customers: { create: vi.fn() },
    promotionCodes: { list: vi.fn().mockResolvedValue({ data: [{ id: 'promo_123', expires_at: null }] }) },
    checkout: { sessions: { create: vi.fn().mockResolvedValue({ id: 'cs_test', url: 'https://checkout.stripe.com/test' }) } },
  }
  getStripe.mockReturnValue(stripe)
  verifyOwnerSessionToken.mockResolvedValue(email)
  resolveCanonicalOwner.mockResolvedValue({ ...baseOwner })
})

describe('Wedding Pro checkout and promotion codes', () => {
  it('without a shared code, shows the manual promotion-code field', async () => {
    const res = await POST(createRequest('wedding_pro'))
    expect(res.status).toBe(200)
    const config = stripe.checkout.sessions.create.mock.calls[0][0]
    expect(config.allow_promotion_codes).toBe(true)
    expect(config.discounts).toBeUndefined()
  })

  it('a code from a shared link that Stripe knows is pre-applied', async () => {
    const res = await POST(createRequest('wedding_pro', 'WEDDING15'))
    expect(res.status).toBe(200)
    expect(stripe.promotionCodes.list).toHaveBeenCalledWith({ code: 'WEDDING15', active: true, limit: 1 })
    const config = stripe.checkout.sessions.create.mock.calls[0][0]
    expect(config.discounts).toEqual([{ promotion_code: 'promo_123' }])
    expect(config.allow_promotion_codes).toBeUndefined()
  })

  it('an unknown or expired code falls back to the manual field', async () => {
    stripe.promotionCodes.list.mockResolvedValueOnce({ data: [] })
    await POST(createRequest('wedding_pro', 'NOPE123'))
    expect(stripe.checkout.sessions.create.mock.calls[0][0].allow_promotion_codes).toBe(true)

    stripe.promotionCodes.list.mockResolvedValueOnce({ data: [{ id: 'promo_old', expires_at: 1 }] })
    await POST(createRequest('wedding_pro', 'OLD15'))
    expect(stripe.checkout.sessions.create.mock.calls[1][0].discounts).toBeUndefined()
  })

  it('if Stripe refuses the pre-applied code, checkout still opens with the manual field', async () => {
    stripe.checkout.sessions.create
      .mockRejectedValueOnce(new Error('This coupon cannot be applied to any line items'))
      .mockResolvedValueOnce({ id: 'cs_test', url: 'https://checkout.stripe.com/test' })
    const res = await POST(createRequest('wedding_pro', 'WEDDING15'))
    expect(res.status).toBe(200)
    const retry = stripe.checkout.sessions.create.mock.calls[1][0]
    expect(retry.discounts).toBeUndefined()
    expect(retry.allow_promotion_codes).toBe(true)
  })

  it('other plans neither look up nor accept codes', async () => {
    await POST(createRequest('pro_event', 'WEDDING15'))
    expect(stripe.promotionCodes.list).not.toHaveBeenCalled()
    const config = stripe.checkout.sessions.create.mock.calls[0][0]
    expect(config.allow_promotion_codes).toBeUndefined()
    expect(config.discounts).toBeUndefined()
  })
})

describe('?promo= links remember the code', () => {
  const visit = (path) => proxy(new NextRequest(new URL(path, 'https://snaprooms.app'), { headers: { 'x-vercel-ip-country': 'DE' } }))

  it('stores a valid code (uppercased, httpOnly, 30 days) on locale pages and on the root redirect', () => {
    for (const path of ['/it/pricing?plan=wedding-pro&promo=wedding15', '/?promo=WEDDING15']) {
      const cookie = visit(path).cookies.get(PROMO_COOKIE_NAME)
      expect(cookie?.value).toBe('WEDDING15')
      expect(cookie?.httpOnly).toBe(true)
      expect(cookie?.maxAge).toBe(60 * 60 * 24 * 30)
    }
  })

  it('ignores malformed codes and pages without promo', () => {
    expect(visit('/it/pricing?promo=<script>').cookies.get(PROMO_COOKIE_NAME)).toBeUndefined()
    expect(visit('/it/pricing').cookies.get(PROMO_COOKIE_NAME)).toBeUndefined()
  })
})

describe('pricing page promo banner', async () => {
  const { readFileSync } = await import('fs')
  const { resolve } = await import('path')
  const { getDictionary } = await import('@/lib/i18n/utils')
  const { LOCALES } = await import('@/lib/i18n/config')
  const { findActivePromotion } = await import('@/lib/promo-code')

  it.each(LOCALES)('%s has banner copy with the {percent} and {code} slots', (locale) => {
    const t = getDictionary(locale).pricing
    expect(t.promoBannerTitle).toContain('{percent}')
    expect(t.promoBannerTitle).toContain('Wedding Pro')
    expect(t.promoBannerBody).toContain('{code}')
    expect(t.promoCardBadge).toContain('{percent}')
    expect(t.promoCardBadge).toContain('{code}')
  })

  it('the Wedding Pro card (and only it) shows the struck-through and discounted price', () => {
    const ui = readFileSync(resolve(import.meta.dirname, '../components/pricing-page.jsx'), 'utf8')
    expect(ui).toContain("tier.id !== 'wedding-pro'")
    expect(ui).toContain('data-testid="promo-original-price"')
    expect(ui).toContain('data-testid="promo-discounted-price"')
    expect(ui).toContain('data-testid="promo-card-badge"')
    expect(ui).toMatch(/isHighlighted=\{tier\.id === highlightPlan\} promo=\{promo\}/)
  })

  it('reads the percentage from the coupon (old and new Stripe shapes) and rejects invalid coupons', async () => {
    const make = (promo, coupon) => ({
      promotionCodes: { list: vi.fn().mockResolvedValue({ data: [promo] }) },
      coupons: { retrieve: vi.fn().mockResolvedValue(coupon) },
    })
    expect(await findActivePromotion(make({ id: 'p1', coupon: { percent_off: 15, valid: true } }), 'wedding15'))
      .toEqual({ id: 'p1', code: 'WEDDING15', percentOff: 15 })
    expect((await findActivePromotion(make({ id: 'p2', promotion: { coupon: 'c1' } }, { percent_off: 15, valid: true }), 'WEDDING15')).percentOff).toBe(15)
    expect(await findActivePromotion(make({ id: 'p3', coupon: { percent_off: 15, valid: false } }), 'WEDDING15')).toBeNull()
  })

  it('the page only renders the banner for a Stripe-confirmed code', () => {
    const page = readFileSync(resolve(import.meta.dirname, '../app/[locale]/pricing/page.js'), 'utf8')
    expect(page).toContain('findActivePromotion(getStripe(), raw)')
    expect(page).toContain('promo={promo}')
    const ui = readFileSync(resolve(import.meta.dirname, '../components/pricing-page.jsx'), 'utf8')
    expect(ui).toMatch(/\{promo && \(/)
  })
})
