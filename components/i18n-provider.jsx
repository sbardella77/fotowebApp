'use client'

import { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { LOCALES, DEFAULT_LOCALE, LOCALE_COOKIE_NAME, LOCALIZED_PUBLIC_PATHS } from '@/lib/i18n/config'
import { DEFAULT_CURRENCY, normalizeCurrency, formatPrice } from '@/lib/currency'

const I18nContext = createContext(null)

const EMPTY_DICTIONARY = Object.freeze({})

/**
 * The dictionary is computed on the server (layouts call getPricedDictionary
 * for the request's locale and currency) and passed in as a prop. This file
 * must NOT import lib/i18n/dictionaries.js or priced-dictionary.js: doing so
 * bundles all six locales (~750 KB raw) into every page's JavaScript.
 * A language switch navigates (or reloads), and the server sends the new
 * locale's dictionary with the re-rendered layout.
 */
export function I18nProvider({ children, initialLocale = DEFAULT_LOCALE, currency: currencyProp, dictionary: dictionaryProp }) {
  const [locale, setLocaleState] = useState(initialLocale)

  // Follow the server: after a locale navigation the layout re-renders with
  // the new initialLocale/dictionary props.
  useEffect(() => {
    setLocaleState(initialLocale)
  }, [initialLocale])
  const router = useRouter()
  const pathname = usePathname()

  // A nested provider (app/[locale]/layout.js) inherits the root's currency.
  const parent = useContext(I18nContext)
  const currency = normalizeCurrency(currencyProp || parent?.currency || DEFAULT_CURRENCY)

  // Already priced ({{price.*}} filled in the visitor's currency) on the
  // server, and limited to the namespaces this subtree uses. A nested
  // provider adds its namespaces to the parent's when the locale matches;
  // with a different locale it never mixes languages.
  const dictionary = useMemo(() => {
    if (!dictionaryProp) return parent?.dictionary || EMPTY_DICTIONARY
    if (parent && parent.locale === initialLocale) return { ...parent.dictionary, ...dictionaryProp }
    return dictionaryProp
  }, [dictionaryProp, parent, initialLocale])

  const setLocale = useCallback(
    (newLocale) => {
      if (!LOCALES.includes(newLocale) || newLocale === locale) return

      // Persist preference
      try {
        const secureFlag = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : ''
        document.cookie = `${LOCALE_COOKIE_NAME}=${newLocale}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax${secureFlag}`
      } catch {
        // ignore cookie errors
      }

      // Switch URL to new locale while preserving path
      const segments = pathname.split('/')
      const currentHasLocale = LOCALES.includes(segments[1])

      if (currentHasLocale) {
        segments[1] = newLocale
        const newPath = segments.join('/')
        setLocaleState(newLocale)
        router.push(newPath)
        return
      }

      // For non-localized paths, only prepend locale if it's a known public page.
      // Private routes (event, dashboard, etc.) don't have locale-prefixed versions;
      // we just reload so the cookie is picked up by the root layout.
      const isPublicPage = LOCALIZED_PUBLIC_PATHS.some(
        (p) => pathname === p || pathname.startsWith(`${p}/`)
      )

      if (isPublicPage) {
        const newPath = `/${newLocale}${pathname}`
        setLocaleState(newLocale)
        router.push(newPath)
      } else {
        setLocaleState(newLocale)
        if (typeof window !== 'undefined') {
          window.location.reload()
        }
      }
    },
    [locale, pathname, router]
  )

  // Keep html lang attribute in sync on the client
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale
    }
  }, [locale])

  return (
    <I18nContext.Provider
      value={{
        locale,
        setLocale,
        dictionary,
        t: dictionary,
        currency,
      }}
    >
      {children}
    </I18nContext.Provider>
  )
}

export function useLocale() {
  const ctx = useContext(I18nContext)
  if (!ctx) return DEFAULT_LOCALE
  return ctx.locale
}

export function useSetLocale() {
  const ctx = useContext(I18nContext)
  if (!ctx) return () => {}
  return ctx.setLocale
}

export function useDictionary() {
  const ctx = useContext(I18nContext)
  if (!ctx) return EMPTY_DICTIONARY
  return ctx.dictionary
}

/** Visitor currency plus a formatter for list prices (lib/currency.js). */
export function useCurrency() {
  const ctx = useContext(I18nContext)
  const currency = ctx?.currency || DEFAULT_CURRENCY
  const locale = ctx?.locale || DEFAULT_LOCALE
  return useMemo(
    () => ({ currency, price: (key) => formatPrice(key, currency, locale) }),
    [currency, locale]
  )
}

export function useTranslations(namespace) {
  const dict = useDictionary()
  return dict[namespace] || {}
}
