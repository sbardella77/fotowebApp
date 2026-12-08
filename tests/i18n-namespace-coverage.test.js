import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync, readdirSync, statSync } from 'fs'
import { resolve, dirname, relative, join } from 'path'

// Every client component reads its strings with useTranslations('<ns>'),
// and useTranslations returns {} for a namespace that was not sent to the
// browser — strings would silently render empty. Pages now only receive the
// namespaces they declare (root layout, area layouts, <I18nNamespaces> in
// pages). This test walks each page's import graph and fails if any
// namespace it uses is not provided along its layout chain.

const ROOT = resolve(import.meta.dirname, '..')
const EXTS = ['', '.js', '.jsx', '.ts', '.tsx', '/index.js', '/index.jsx']
const read = (rel) => readFileSync(resolve(ROOT, rel), 'utf8')

function resolveImport(spec, from) {
  let base
  if (spec.startsWith('@/')) base = resolve(ROOT, spec.slice(2))
  else if (spec.startsWith('.')) base = resolve(dirname(resolve(ROOT, from)), spec)
  else return null
  for (const ext of EXTS) {
    const p = base + ext
    if (existsSync(p) && statSync(p).isFile()) return relative(ROOT, p)
  }
  return null
}

const cache = new Map()
function fileInfo(rel) {
  if (!cache.has(rel)) {
    const src = read(rel)
    const deps = []
    for (const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const dep = resolveImport(m[1] || m[2], rel)
      if (dep) deps.push(dep)
    }
    const ns = [...src.matchAll(/useTranslations\(\s*['"](\w+)['"]\s*\)/g)].map((m) => m[1])
    cache.set(rel, { deps, ns })
  }
  return cache.get(rel)
}

function namespacesUsedBy(entry) {
  const seen = new Set()
  const used = new Set()
  const stack = [entry]
  while (stack.length) {
    const f = stack.pop()
    if (seen.has(f)) continue
    seen.add(f)
    const { deps, ns } = fileInfo(f)
    ns.forEach((n) => used.add(n))
    stack.push(...deps)
  }
  return used
}

function declared(rel) {
  if (!existsSync(resolve(ROOT, rel))) return []
  const src = read(rel)
  const out = []
  for (const m of src.matchAll(/names=\{\[([^\]]*)\]\}|(?:ROOT_NAMESPACES|LOCALE_LAYOUT_NAMESPACES) = \[([^\]]*)\]/g)) {
    out.push(...[...(m[1] || m[2]).matchAll(/'(\w+)'/g)].map((x) => x[1]))
  }
  return out
}

function listPages(dir) {
  const out = []
  for (const name of readdirSync(resolve(ROOT, dir))) {
    const rel = join(dir, name)
    if (statSync(resolve(ROOT, rel)).isDirectory()) out.push(...listPages(rel))
    else if (/^(page|not-found)\.(js|jsx|tsx)$/.test(name)) out.push(rel)
  }
  return out
}

function provided(page) {
  const parts = dirname(page).split('/')
  const layouts = []
  for (let i = 1; i <= parts.length; i++) {
    const base = join(...parts.slice(0, i), 'layout')
    layouts.push(existsSync(resolve(ROOT, base + '.jsx')) ? base + '.jsx' : base + '.js')
  }
  const set = new Set(declared(page))
  for (const l of layouts) {
    // Under app/[locale], the root provider may hold a different (cookie)
    // locale and is never merged in — only the [locale] chain counts.
    if (l === 'app/layout.js' && page.startsWith('app/[locale]/')) continue
    declared(l).forEach((n) => set.add(n))
  }
  return set
}

const PAGES = listPages('app')

describe('every page receives the i18n namespaces its client components use', () => {
  it('finds the pages', () => {
    expect(PAGES.length).toBeGreaterThan(20)
  })

  it.each(PAGES)('%s', (page) => {
    const missing = [...namespacesUsedBy(page)].filter((n) => !provided(page).has(n))
    expect(missing, `${page} uses namespaces nobody provides: ${missing.join(', ')}`).toEqual([])
  })

  it('the client provider never imports a dictionary module', () => {
    expect(read('components/i18n-provider.jsx')).not.toMatch(/from ['"]@\/lib\/i18n\/(dictionaries|priced-dictionary|dictionary-subset|utils)['"]/)
  })
})
