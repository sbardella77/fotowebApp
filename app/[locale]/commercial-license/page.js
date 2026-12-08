import { I18nNamespaces } from '@/components/i18n-namespaces'
import { CommercialLicensePage } from '@/components/commercial-license-page'
import { notFound } from 'next/navigation'
import { LOCALES } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n/utils'
import { JsonLd } from '@/lib/structured-data/json-ld'
import { getMarketingPageGraph } from '@/lib/structured-data/page-graph'
import { withSocialMetadata } from '@/lib/seo/social-metadata'

export async function generateMetadata(props) {
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  const t = getDictionary(locale)
  return withSocialMetadata(locale, {
    title: t.meta.commercialTitle,
    description: t.meta.commercialDescription,
    alternates: {
      canonical: `/${locale}/commercial-license`,
      languages: {
        en: '/en/commercial-license',
        de: '/de/commercial-license',
        it: '/it/commercial-license',
        fr: '/fr/commercial-license',
        es: '/es/commercial-license',
        'pt-BR': '/pt-BR/commercial-license',
        'x-default': '/en/commercial-license',
      },
    },
  })
}

export default async function CommercialLicense(props) {
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  const t = getDictionary(locale)
  const graph = getMarketingPageGraph({
    locale,
    path: '/commercial-license',
    name: t.meta.commercialTitle,
    description: t.meta.commercialDescription,
  })
  return (
    <I18nNamespaces locale={locale} names={['legal']}>
      <JsonLd data={graph} />
      <CommercialLicensePage locale={locale} />
    </I18nNamespaces>
  )
}
