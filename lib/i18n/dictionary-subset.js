import { getPricedDictionary } from '@/lib/i18n/priced-dictionary'

const cache = new Map()

/**
 * Server-only: the priced dictionary restricted to `namespaces`, so the
 * browser receives only the strings the current page actually uses (the
 * full dictionary is ~124 KB per locale). Cached per (locale, currency,
 * namespaces) so identical subsets are the same object (serialized once).
 */
export function getDictionarySubset(locale, currency, namespaces) {
  const key = `${locale}|${currency}|${[...namespaces].sort().join(',')}`
  if (!cache.has(key)) {
    const full = getPricedDictionary(locale, currency)
    const subset = {}
    for (const ns of namespaces) {
      if (full[ns]) subset[ns] = full[ns]
    }
    cache.set(key, subset)
  }
  return cache.get(key)
}
