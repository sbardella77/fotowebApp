import { I18nNamespaces } from '@/components/i18n-namespaces'
import { TermsPage } from '@/components/terms-page'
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
    title: t.meta.termsTitle,
    description: t.meta.termsDescription,
    alternates: {
      canonical: `/${locale}/terms`,
      languages: {
        en: '/en/terms',
        de: '/de/terms',
        it: '/it/terms',
        fr: '/fr/terms',
        es: '/es/terms',
        'pt-BR': '/pt-BR/terms',
        'x-default': '/en/terms',
      },
    },
  })
}

export default async function Terms(props) {
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  const t = getDictionary(locale)
  const graph = getMarketingPageGraph({
    locale,
    path: '/terms',
    name: t.meta.termsTitle,
    description: t.meta.termsDescription,
  })
  return (
    <I18nNamespaces locale={locale} names={['legal']}>
      <JsonLd data={graph} />
      <TermsPage locale={locale} page="terms" />
    </I18nNamespaces>
  )
}
