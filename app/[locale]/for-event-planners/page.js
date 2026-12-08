import { I18nNamespaces } from '@/components/i18n-namespaces'
import { PlannersLandingPage } from '@/components/planners-landing-page'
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
    title: t.meta.plannersTitle,
    description: t.meta.plannersDescription,
    alternates: {
      canonical: `/${locale}/for-event-planners`,
      languages: {
        en: '/en/for-event-planners',
        de: '/de/for-event-planners',
        it: '/it/for-event-planners',
        fr: '/fr/for-event-planners',
        es: '/es/for-event-planners',
        'pt-BR': '/pt-BR/for-event-planners',
        'x-default': '/en/for-event-planners',
      },
    },
  })
}

export default async function ForEventPlanners(props) {
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  const t = getDictionary(locale)
  const graph = getMarketingPageGraph({
    locale,
    path: '/for-event-planners',
    name: t.meta.plannersTitle,
    description: t.meta.plannersDescription,
  })
  return (
    <I18nNamespaces locale={locale} names={['landing', 'planners']}>
      <JsonLd data={graph} />
      <PlannersLandingPage locale={locale} />
    </I18nNamespaces>
  )
}
