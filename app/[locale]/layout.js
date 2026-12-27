import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import { LOCALES } from '@/lib/i18n/config'
import { I18nProvider } from '@/components/i18n-provider'
import { LocaleHtmlAttributes } from '@/components/locale-html-attributes'
import { ScrollReveal } from '@/components/scroll-reveal'
import { getDictionarySubset } from '@/lib/i18n/dictionary-subset'
import { currencyForHeaders } from '@/lib/server/request-currency'

// Shared by every localized marketing page (header, footer, install CTA,
// cookie banner); each page adds its own namespaces via <I18nNamespaces>.
const LOCALE_LAYOUT_NAMESPACES = ['consent', 'footer', 'install', 'nav']

export default async function LocaleLayout({ children, params }) {
  const { locale } = await params
  if (!LOCALES.includes(locale)) {
    notFound()
  }

  // Only this locale's strings are sent to the browser (see i18n-provider).
  // Same currency as the root layout, so the cached dictionary object is shared.
  const currency = currencyForHeaders(await headers())

  return (
    <I18nProvider initialLocale={locale} currency={currency} dictionary={getDictionarySubset(locale, currency, LOCALE_LAYOUT_NAMESPACES)}>
      <LocaleHtmlAttributes />
      <ScrollReveal />
      {children}
    </I18nProvider>
  )
}
