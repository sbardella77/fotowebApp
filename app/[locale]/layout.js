import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import { LOCALES } from '@/lib/i18n/config'
import { I18nProvider } from '@/components/i18n-provider'
import { LocaleHtmlAttributes } from '@/components/locale-html-attributes'
import { getPricedDictionary } from '@/lib/i18n/priced-dictionary'
import { currencyForHeaders } from '@/lib/server/request-currency'

export default async function LocaleLayout({ children, params }) {
  const { locale } = await params
  if (!LOCALES.includes(locale)) {
    notFound()
  }

  // Only this locale's strings are sent to the browser (see i18n-provider).
  // Same currency as the root layout, so the cached dictionary object is shared.
  const currency = currencyForHeaders(await headers())

  return (
    <I18nProvider initialLocale={locale} currency={currency} dictionary={getPricedDictionary(locale, currency)}>
      <LocaleHtmlAttributes />
      {children}
    </I18nProvider>
  )
}
