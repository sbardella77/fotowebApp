import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { resolve } from 'path'

// app/event/[slug]/page.js contains JSX in a .js file, which the test
// transformer does not parse, so this is a source contract.
const ROOT = resolve(import.meta.dirname, '..')
const PAGE = readFileSync(resolve(ROOT, 'app/event/[slug]/page.js'), 'utf8')

describe('/event/[slug] — HTTP 404 for missing rooms (QA F06)', () => {
  it('calls notFound() only when the lookup succeeded and found no room', () => {
    expect(PAGE).toContain("import { notFound } from 'next/navigation'")
    expect(PAGE).toContain('if (!event && !unavailable) notFound()')
  })

  it('a database error is "unavailable", never "not found"', () => {
    const lookup = PAGE.slice(PAGE.indexOf('const lookupEvent'), PAGE.indexOf('export async function generateMetadata'))
    expect(lookup).toContain('return { event: null, unavailable: true }')
    expect(lookup).toContain('unavailable: false')
  })

  it('has a route-level not-found page that reuses RoomNotFound', () => {
    const file = resolve(ROOT, 'app/event/[slug]/not-found.js')
    expect(existsSync(file)).toBe(true)
    expect(readFileSync(file, 'utf8')).toContain('<RoomNotFound />')
  })
})
