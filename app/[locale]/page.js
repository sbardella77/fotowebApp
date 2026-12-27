import { I18nNamespaces } from '@/components/i18n-namespaces'
import { notFound } from 'next/navigation'
import { LOCALES } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n/utils'
import { HomePageClient } from '@/components/home-page-client'
import { JsonLd } from '@/lib/structured-data/json-ld'
import { getMarketingPageGraph } from '@/lib/structured-data/page-graph'
import { withSocialMetadata } from '@/lib/seo/social-metadata'
import { Fraunces } from 'next/font/google'

// Editorial serif for the homepage headings only (scoped via .home-editorial
// in globals.css), so the rest of the product keeps Space Grotesk.
const editorialSerif = Fraunces({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-editorial',
  axes: ['opsz'],
})

export async function generateMetadata(props) {
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  const t = getDictionary(locale)
  return withSocialMetadata(locale, {
    title: t.meta.homeTitle,
    description: t.meta.homeDescription,
    alternates: {
      canonical: `/${locale}`,
      languages: {
        en: '/en',
        de: '/de',
        it: '/it',
        fr: '/fr',
        es: '/es',
        'pt-BR': '/pt-BR',
        'x-default': '/en',
      },
    },
  })
}

export default async function HomePage(props) {
  const params = await props.params
  const { locale } = params
  if (!LOCALES.includes(locale)) notFound()
  const t = getDictionary(locale)
  const graph = getMarketingPageGraph({
    locale,
    path: '/',
    name: t.meta.homeTitle,
    description: t.meta.homeDescription,
    includeApp: true,
  })
  return (
    <I18nNamespaces locale={locale} names={['common', 'landing']}>
      <JsonLd data={graph} />
      <div className={editorialSerif.variable}>
        <HomePageClient locale={locale} />
      </div>
    </I18nNamespaces>
  )
}
