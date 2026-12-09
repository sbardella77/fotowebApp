import { notFound } from 'next/navigation'
import { I18nNamespaces } from '@/components/i18n-namespaces'
import { GuestDemoPage } from '@/components/demo/guest-demo-page'
import { LOCALES } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n/utils'
import { withSocialMetadata } from '@/lib/seo/social-metadata'

// Guest demo: sample room with a simulated upload queue. Nothing the visitor
// picks is uploaded (lib/demo-upload-sim.js). Kept out of the index and the
// sitemap: it is a tool page, not content.
export async function generateMetadata(props) {
  const { locale } = await props.params
  if (!LOCALES.includes(locale)) notFound()
  const t = getDictionary(locale)
  return withSocialMetadata(locale, {
    title: t.demo.metaTitle,
    description: t.demo.metaDescription,
    alternates: {
      canonical: `/${locale}/demo`,
      languages: {
        en: '/en/demo',
        de: '/de/demo',
        it: '/it/demo',
        fr: '/fr/demo',
        es: '/es/demo',
        'pt-BR': '/pt-BR/demo',
        'x-default': '/en/demo',
      },
    },
    robots: { index: false, follow: true },
  })
}

export default async function DemoPage(props) {
  const { locale } = await props.params
  if (!LOCALES.includes(locale)) notFound()
  return (
    <I18nNamespaces locale={locale} names={['demo', 'landing']}>
      <GuestDemoPage locale={locale} />
    </I18nNamespaces>
  )
}
