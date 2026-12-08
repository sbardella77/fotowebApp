import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const read = (rel) => readFileSync(resolve(import.meta.dirname, '..', rel), 'utf8')

// Importing the dictionaries from a client component bundles all six
// locales (~750 KB raw / ~155 KB brotli) into every page's JavaScript.
describe('i18n dictionaries stay out of the client bundle', () => {
  it('the client provider never imports the dictionaries', () => {
    const provider = read('components/i18n-provider.jsx')
    expect(provider.startsWith("'use client'")).toBe(true)
    expect(provider).not.toMatch(/from ['"]@\/lib\/i18n\/(dictionaries|priced-dictionary|utils)['"]/)
  })

  it.each(['app/layout.js', 'app/[locale]/layout.js'])('%s passes a server-built dictionary subset to the provider', (file) => {
    // Since the namespace split, layouts send only a subset (see
    // tests/i18n-namespace-coverage.test.js for the completeness check).
    expect(read(file)).toMatch(/dictionary=\{getDictionarySubset\(locale, currency, [A-Z_]+\)\}/)
  })
})
