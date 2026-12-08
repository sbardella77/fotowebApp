import { I18nNamespaces } from '@/components/i18n-namespaces'
import { CorporateLandingPage } from '@/components/corporate-landing-page'
import { notFound } from 'next/navigation'
import { LOCALES } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n/utils'
import { JsonLd } from '@/lib/structured-data/json-ld'
import { getMarketingPageGraph } from '@/lib/structured-data/page-graph'
import { collectFaqPairs } from '@/lib/structured-data/faq'
import { withSocialMetadata } from '@/lib/seo/social-metadata'
import { getRequestCurrency } from '@/lib/server/request-currency'

export async function generateMetadata(props) {
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  const t = getDictionary(locale)
  return withSocialMetadata(locale, {
    title: t.meta.corporateTitle,
    description: t.meta.corporateDescription,
    alternates: {
      canonical: `/${locale}/corporate-event-photo-sharing`,
      languages: {
        en: '/en/corporate-event-photo-sharing',
        de: '/de/corporate-event-photo-sharing',
        it: '/it/corporate-event-photo-sharing',
        fr: '/fr/corporate-event-photo-sharing',
        es: '/es/corporate-event-photo-sharing',
        'pt-BR': '/pt-BR/corporate-event-photo-sharing',
        'x-default': '/en/corporate-event-photo-sharing',
      },
    },
  })
}

export default async function CorporateEventPhotoSharing(props) {
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  // Visible FAQ answers quote prices in the visitor currency; the FAQPage
  // schema must say the same.
  const t = getDictionary(locale, await getRequestCurrency())
  const graph = getMarketingPageGraph({
    locale,
    path: '/corporate-event-photo-sharing',
    name: t.meta.corporateTitle,
    description: t.meta.corporateDescription,
    questions: collectFaqPairs(t.corporate, 'faq', 7),
  })
  return (
    <I18nNamespaces locale={locale} names={['corporate', 'landing']}>
      <JsonLd data={graph} />
      <CorporateLandingPage locale={locale} />
    </I18nNamespaces>
  )
}
