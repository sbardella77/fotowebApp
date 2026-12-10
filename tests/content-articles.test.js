import { describe, it, expect } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy as middleware } from '@/proxy'
import sitemap from '@/app/sitemap'
import { LOCALES, LOCALIZED_PUBLIC_PATHS } from '@/lib/i18n/config'
import { ARTICLES, ARTICLE_PAGE_LABELS, ARTICLE_SECTION_LABEL, getArticle, getArticleAlternates, getArticlesForLocale } from '@/lib/content/articles'
import { getArticleNode } from '@/lib/structured-data/article'
import { buildLlmsTxt } from '@/lib/seo/llms-txt'
import { fillPriceTokensDeep } from '@/lib/currency'

describe('editorial articles', () => {
  it('have unique locale+slug pairs in a supported locale', () => {
    const keys = ARTICLES.map((a) => `${a.locale}/${a.slug}`)
    expect(new Set(keys).size).toBe(keys.length)
    for (const a of ARTICLES) {
      expect(LOCALES).toContain(a.locale)
      expect(a.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    }
  })

  it.each(ARTICLES.map((a) => [a.slug, a]))('%s has the fields the page, schema and footer need', (_slug, a) => {
    for (const field of ['title', 'description', 'h1', 'eyebrow', 'navLabel', 'published', 'updated']) {
      expect(a[field], field).toBeTruthy()
    }
    expect(a.published).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(a.updated >= a.published).toBe(true)
    expect(a.description.length).toBeLessThanOrEqual(170)
    expect(a.intro.length).toBeGreaterThan(0)
    expect(a.sections.length).toBeGreaterThan(0)
    expect(a.cta.title).toBeTruthy()
    for (const slug of a.related || []) expect(getArticle(a.locale, slug), slug).not.toBeNull()
    for (const s of a.sections) {
      if (s.table) for (const row of s.table.rows) expect(row).toHaveLength(s.table.head.length)
    }
    expect(ARTICLE_SECTION_LABEL[a.locale]).toBeTruthy()
  })

  it('comparisons about other products cite sources and a check date', () => {
    for (const a of ARTICLES.filter((x) => x.kind === 'comparison')) {
      expect(a.sources?.length).toBeGreaterThan(0)
      expect(a.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(a.disclaimer).toBeTruthy()
    }
  })

  it('quote SnapRooms prices only as currency tokens', () => {
    const text = JSON.stringify(ARTICLES)
    expect(text).not.toMatch(/€|\$\d/)
    expect(text).toContain('{{price.proEvent}}')
    const filled = JSON.stringify(fillPriceTokensDeep(ARTICLES, 'usd', 'es'))
    expect(filled).not.toContain('{{price.')
    expect(filled).toMatch(/29\s\$/)
  })

  it('links each topic across locales with hreflang, one article per locale', () => {
    for (const a of ARTICLES) {
      expect(a.topic, a.slug).toBeTruthy()
      const alternates = getArticleAlternates(a)
      expect(alternates[a.locale]).toBe(`/${a.locale}/${a.slug}`)
      const sameTopic = ARTICLES.filter((x) => x.topic === a.topic)
      expect(Object.keys(alternates)).toHaveLength(sameTopic.length)
    }
    expect(getArticleAlternates(getArticle('it', 'alternativa-wedshoots'))).toEqual({
      es: '/es/alternativa-wedshoots',
      it: '/it/alternativa-wedshoots',
      en: '/en/wedshoots-alternative',
    })
    expect(getArticleAlternates(getArticle('es', 'guia-fotos-invitados-boda'))).toEqual({
      es: '/es/guia-fotos-invitados-boda',
      it: '/it/guida-foto-invitati-matrimonio',
      en: '/en/wedding-guest-photos-guide',
      de: '/de/hochzeitsfotos-gaeste-sammeln',
    })
  })

  it('resolves each article only in its own locale', () => {
    expect(getArticle('en', 'alternativa-wedshoots')).toBeNull()
    expect(getArticle('es', 'wedshoots-alternative')).toBeNull()
    expect(getArticlesForLocale('en').map((a) => a.slug)).toEqual([
      'wedding-guest-photos-guide',
      'wedshoots-alternative',
    ])
  })

  it('English comparison cites the English WedShoots pages it was checked against', () => {
    const a = getArticle('en', 'wedshoots-alternative')
    expect(a.sources.map((s) => s.href)).toEqual([
      'https://www.wedshoots.com/uk',
      'https://www.hitched.co.uk/album-wedding-wedshoots',
    ])
    expect(a.intro.join(' ')).toContain('21 November 2026')
    expect(a.checkedOn).toBe('2026-11-21')
  })

  it('Spanish comparison cites the upload steps and duration and links to a real QR test flow', () => {
    const a = getArticle('es', 'alternativa-wedshoots')
    expect(a.checkedOn).toBe(a.updated)
    expect(a.sources.map(({ href }) => href)).toContain('https://ayuda.bodas.net/hc/es-es/articles/48873038660756')

    const { rows } = a.sections[0].table
    expect(rows.find(([label]) => label === 'Duración del álbum')).toEqual([
      'Duración del álbum',
      'Sigue activo mientras exista el perfil, según Bodas.net',
      'Free: 90 días; Pro Event: 12 meses; Wedding Pro: 24 meses',
    ])
    expect(rows.find(([label]) => label === 'Precio').join(' ')).toContain('{{price.proEvent}}')

    const qrTest = a.sections.find(({ heading }) => heading.includes('QR real'))
    expect(qrTest.link.path).toBe('/wedding-photo-sharing#create')
    expect(qrTest.list.ordered).toBe(true)
    expect(qrTest.list.items).toHaveLength(3)
  })

  it('English articles render prices in the visitor currency', () => {
    const filled = JSON.stringify(fillPriceTokensDeep(getArticlesForLocale('en'), 'usd', 'en'))
    expect(filled).not.toContain('{{price.')
    expect(filled).toContain('$29')
  })

  it('is listed in the sitemap with its real edit date', () => {
    const entries = sitemap()
    for (const a of ARTICLES) {
      const entry = entries.find((e) => e.url === `https://snaprooms.app/${a.locale}/${a.slug}`)
      expect(entry).toBeTruthy()
      expect(entry.lastModified.toISOString().slice(0, 10)).toBe(a.updated)
    }
  })

  it('is listed in llms.txt', () => {
    const text = buildLlmsTxt()
    for (const a of ARTICLES) expect(text).toContain(`https://snaprooms.app/${a.locale}/${a.slug})`)
  })

  it('emits an Article node tied to the page', () => {
    const a = ARTICLES[0]
    const node = getArticleNode({ article: a })
    expect(node['@type']).toBe('Article')
    expect(node.headline).toBe(a.h1)
    expect(node.mainEntityOfPage['@id']).toBe(`https://snaprooms.app/${a.locale}/${a.slug}#webpage`)
    // Google's Article check wants ISO 8601 date-times with a time zone.
    expect(node.datePublished).toBe(`${a.published}T00:00:00+00:00`)
    expect(node.dateModified).toBe(`${a.updated}T00:00:00+00:00`)
  })

  it('locale-prefixed article URLs pass through middleware without a redirect', () => {
    const a = ARTICLES[0]
    const response = middleware(new NextRequest(new URL(`/${a.locale}/${a.slug}`, 'https://snaprooms.app')))
    expect([307, 308]).not.toContain(response.status)
  })

  it('has every page label in each locale that has articles', () => {
    const keys = Object.keys(ARTICLE_PAGE_LABELS.es)
    for (const locale of new Set(ARTICLES.map((a) => a.locale))) {
      for (const key of keys) expect(ARTICLE_PAGE_LABELS[locale]?.[key], `${locale}.${key}`).toBeTruthy()
    }
  })

  it('links sections only to pages that exist in the article locale', () => {
    for (const a of ARTICLES) {
      for (const section of a.sections) {
        if (!section.link) continue
        const { path } = section.link
        const [route] = path.split('#')
        const isArticle = Boolean(getArticle(a.locale, route.slice(1)))
        expect(LOCALIZED_PUBLIC_PATHS.includes(route) || isArticle, `${a.slug} → ${path}`).toBe(true)
      }
    }
  })

  it('never promises original-resolution uploads (guest photos are resized to 2400 px)', () => {
    const text = JSON.stringify(ARTICLES)
    expect(text).not.toMatch(/resolución original|risoluzione originale|archivos originales|con gli originali/)
  })
})
