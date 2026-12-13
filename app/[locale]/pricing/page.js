import { I18nNamespaces } from '@/components/i18n-namespaces'
import { PricingPage } from '@/components/pricing-page'
import { notFound } from 'next/navigation'
import { LOCALES } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n/utils'
import { normalizePricingPlanParam } from '@/lib/pricing-deep-link'
import { JsonLd } from '@/lib/structured-data/json-ld'
import { getMarketingPageGraph } from '@/lib/structured-data/page-graph'
import { collectFaqPairs } from '@/lib/structured-data/faq'
import { withSocialMetadata } from '@/lib/seo/social-metadata'
import { getRequestCurrency } from '@/lib/server/request-currency'
import { cookies } from 'next/headers'
import { getStripe } from '@/lib/server/stripe'
import { PROMO_COOKIE_NAME, findActivePromotion } from '@/lib/promo-code'

// Banner only for a code Stripe confirms as active and percent-based; any
// failure (no key, network, unknown code) simply shows no banner.
async function resolvePromoBanner(searchParams) {
  const raw = searchParams?.promo || (await cookies()).get(PROMO_COOKIE_NAME)?.value
  if (!raw) return null
  try {
    const promo = await findActivePromotion(getStripe(), raw)
    return promo?.percentOff ? { code: promo.code, percentOff: promo.percentOff } : null
  } catch {
    return null
  }
}

export async function generateMetadata(props) {
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  const t = getDictionary(locale)
  return withSocialMetadata(locale, {
    title: t.pricing.title + ' — SnapRooms',
    description: t.pricing.description,
    alternates: {
      canonical: `/${locale}/pricing`,
      languages: {
        en: '/en/pricing',
        de: '/de/pricing',
        it: '/it/pricing',
        fr: '/fr/pricing',
        es: '/es/pricing',
        'pt-BR': '/pt-BR/pricing',
        'x-default': '/en/pricing',
      },
    },
  })
}

export const dynamic = 'force-dynamic'

export default async function Pricing(props) {
  const searchParams = await props.searchParams
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  const fromDashboard = searchParams?.from === 'dashboard'
  const highlightPlan = normalizePricingPlanParam(searchParams?.plan)
  const eventSlug = searchParams?.eventSlug || null
  const billingInterval = searchParams?.billing === 'annual' ? 'annual' : null
  // Visible FAQ answers quote prices in the visitor currency; the FAQPage
  // schema must say the same.
  const t = getDictionary(locale, await getRequestCurrency())
  const promo = await resolvePromoBanner(searchParams)
  const graph = getMarketingPageGraph({
    locale,
    path: '/pricing',
    name: t.pricing.title + ' — SnapRooms',
    description: t.pricing.description,
    questions: collectFaqPairs(t.pricing, 'pricingFaq', 11),
    includeApp: true,
  })
  return (
    <I18nNamespaces locale={locale} names={['common', 'landing', 'meta', 'pricing']}>
      <JsonLd data={graph} />
      <PricingPage locale={locale} fromDashboard={fromDashboard} highlightPlan={highlightPlan} eventSlug={eventSlug} billingInterval={billingInterval} promo={promo} />
    </I18nNamespaces>
  )
}
