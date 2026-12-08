import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { resolve } from 'path'

const root = resolve(import.meta.dirname, '..')
const read = (rel) => readFileSync(resolve(root, rel), 'utf8')
const ROUTES = {
  "app/api/owner/session/route.js": [
    "GET",
    "POST"
  ],
  "app/api/owner/login/route.js": [
    "POST"
  ],
  "app/api/owner/logout/route.js": [
    "POST"
  ],
  "app/api/owner/resend/route.js": [
    "POST"
  ],
  "app/api/owner/recover/route.js": [
    "GET"
  ],
  "app/api/owner/forgot-password/route.js": [
    "POST"
  ],
  "app/api/owner/reset-password/route.js": [
    "GET",
    "POST"
  ],
  "app/api/owner/setup/route.js": [
    "GET",
    "POST"
  ],
  "app/api/owner/account/notifications/route.js": [
    "GET",
    "PATCH"
  ],
  "app/api/owner/events/route.js": [
    "GET"
  ],
  "app/api/owner/events/[slug]/route.js": [
    "GET",
    "PATCH",
    "DELETE"
  ],
  "app/api/owner/events/[slug]/analytics/route.js": [
    "GET"
  ],
  "app/api/owner/photos/[photoId]/route.js": [
    "PATCH",
    "DELETE"
  ],
  "app/api/owner/events/[slug]/private-delivery/route.js": [
    "GET"
  ],
  "app/api/owner/events/[slug]/private-delivery/init/route.js": [
    "POST"
  ],
  "app/api/owner/events/[slug]/private-delivery/blob/route.js": [
    "POST"
  ],
  "app/api/owner/events/[slug]/private-delivery/complete/route.js": [
    "POST"
  ],
  "app/api/owner/private-delivery/[assetId]/route.js": [
    "DELETE"
  ],
  "app/api/owner/events/[slug]/photographer-links/route.js": [
    "POST",
    "GET"
  ],
  "app/api/owner/events/[slug]/photographer-links/[linkId]/route.js": [
    "DELETE"
  ],
  "app/api/owner/events/[slug]/cover/route.js": [
    "POST",
    "DELETE"
  ],
  "app/api/owner/events/[slug]/moments/route.js": [
    "GET",
    "POST"
  ],
  "app/api/owner/events/[slug]/moments/[momentId]/route.js": [
    "PATCH",
    "DELETE"
  ]
}

describe('/api/owner/* is served by dedicated route files, not the catch-all', () => {
  it.each(Object.entries(ROUTES))('%s exports %j and delegates to lib/server/owner-routes', (file, methods) => {
    expect(existsSync(resolve(root, file))).toBe(true)
    const src = read(file)
    expect(src).toContain("from '@/lib/server/owner-routes'")
    for (const m of methods) expect(src).toMatch(new RegExp(`export async function ${m}\\(`))
  })

  it('the catch-all no longer dispatches or defines owner handlers', () => {
    const src = read('app/api/[[...path]]/route.js')
    expect(src).not.toMatch(/segments\[0\] === 'owner'/)
    expect(src).not.toMatch(/const (loginOwner|requireOwner|requireOwnerWithCsrf|checkOwnerRateLimit|deleteOwnerEvent) =/)
  })

  it('owner writes keep session + CSRF', () => {
    const src = read('lib/server/owner-routes.js')
    for (const fn of ['updateOwnerEvent', 'deleteOwnerEvent', 'moderateOwnerPhoto', 'deleteOwnerPhoto', 'createOwnerEventMoment', 'deletePrivateDeliveryAsset', 'uploadEventCover']) {
      const start = src.indexOf(`const ${fn} = `)
      expect(start, fn).toBeGreaterThan(-1)
      const body = src.slice(start, start + 600)
      expect(body, fn).toMatch(/requireOwnerWithCsrf\(request\)/)
    }
  })
})
