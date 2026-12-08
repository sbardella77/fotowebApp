import { I18nNamespaces } from '@/components/i18n-namespaces'
import { WeddingLandingPage } from '@/components/wedding-landing-page'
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
    title: t.meta.weddingTitle,
    description: t.meta.weddingDescription,
    alternates: {
      canonical: `/${locale}/wedding-photo-sharing`,
      languages: {
        en: '/en/wedding-photo-sharing',
        de: '/de/wedding-photo-sharing',
        it: '/it/wedding-photo-sharing',
        fr: '/fr/wedding-photo-sharing',
        es: '/es/wedding-photo-sharing',
        'pt-BR': '/pt-BR/wedding-photo-sharing',
        'x-default': '/en/wedding-photo-sharing',
      },
    },
  })
}

export default async function WeddingPhotoSharing(props) {
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  // Visible FAQ answers quote prices in the visitor currency; the FAQPage
  // schema must say the same.
  const t = getDictionary(locale, await getRequestCurrency())
  const graph = getMarketingPageGraph({
    locale,
    path: '/wedding-photo-sharing',
    name: t.meta.weddingTitle,
    description: t.meta.weddingDescription,
    questions: collectFaqPairs(t.wedding, 'faq', 8),
  })
  return (
    <I18nNamespaces locale={locale} names={['landing', 'wedding']}>
      <JsonLd data={graph} />
      <WeddingLandingPage locale={locale} />
    </I18nNamespaces>
  )
}
