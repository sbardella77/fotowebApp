import { cookies, headers } from 'next/headers'
import { I18nProvider } from '@/components/i18n-provider'
import { getDictionarySubset } from '@/lib/i18n/dictionary-subset'
import { currencyForHeaders } from '@/lib/server/request-currency'
import { LOCALES, DEFAULT_LOCALE, LOCALE_COOKIE_NAME } from '@/lib/i18n/config'

/**
 * Server component: provides the dictionary namespaces a page or layout
 * needs to the client components below it. Nested providers merge with the
 * parent when the locale matches, so each level only adds its own
 * namespaces. `locale` defaults to the visitor's cookie locale (the same rule
 * as the root layout) for routes without a locale in the URL.
 *
 * tests/i18n-namespace-coverage.test.js recomputes, from the import graph,
 * which namespaces each page uses and fails if any is not provided here.
 */
export async function I18nNamespaces({ locale, names, children }) {
  let resolved = locale
  if (!resolved) {
    const cookieLocale = (await cookies()).get(LOCALE_COOKIE_NAME)?.value
    resolved = LOCALES.includes(cookieLocale) ? cookieLocale : DEFAULT_LOCALE
  }
  const currency = currencyForHeaders(await headers())
  return (
    <I18nProvider initialLocale={resolved} currency={currency} dictionary={getDictionarySubset(resolved, currency, names)}>
      {children}
    </I18nProvider>
  )
}
