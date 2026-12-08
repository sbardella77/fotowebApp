import { I18nNamespaces } from '@/components/i18n-namespaces'
import { PrivacyPage } from '@/components/privacy-page'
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
    title: t.meta.privacyTitle,
    description: t.meta.privacyDescription,
    alternates: {
      canonical: `/${locale}/privacy`,
      languages: {
        en: '/en/privacy',
        de: '/de/privacy',
        it: '/it/privacy',
        fr: '/fr/privacy',
        es: '/es/privacy',
        'pt-BR': '/pt-BR/privacy',
        'x-default': '/en/privacy',
      },
    },
  })
}

export default async function Privacy(props) {
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  const t = getDictionary(locale)
  const graph = getMarketingPageGraph({
    locale,
    path: '/privacy',
    name: t.meta.privacyTitle,
    description: t.meta.privacyDescription,
  })
  return (
    <I18nNamespaces locale={locale} names={['legal']}>
      <JsonLd data={graph} />
      <PrivacyPage locale={locale} />
    </I18nNamespaces>
  )
}
