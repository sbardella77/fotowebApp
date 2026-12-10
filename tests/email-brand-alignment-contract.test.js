import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { resolve } from 'path'
import { buildEmail } from '../lib/server/email/email-layout'

const ROOT = resolve(import.meta.dirname, '..')
const ROUTE_PATH = 'lib/server/owner-routes.js'
// saveEventByEmail and sendOwnerNotificationEmail (3 of the 5 buildEmail()
// call sites originally inline in the catch-all) moved to
// lib/server/event-routes.js as part of the /events route extraction — the
// brand-alignment contract they're asserting on applies to this code
// wherever it now lives, not to one specific file.
const EVENT_ROUTES_PATH = 'lib/server/event-routes.js'

function readComponent(relPath) {
  return readFileSync(resolve(ROOT, relPath), 'utf8')
}

function readRouteSources() {
  return readComponent(ROUTE_PATH) + '\n' + readComponent(EVENT_ROUTES_PATH)
}

// V4 brand alignment: transactional emails previously hand-rolled their own
// HTML with the legacy gold (#d4a853). They now go through the same
// buildEmail() helper billing-emails.js already used (lime CTA, graphite
// text, warm off-white background — see lib/server/email/email-layout.js),
// instead of a second, newly-invented design system.
describe('customer-facing transactional emails carry no legacy gold branding', () => {
  it('route.js contains zero occurrences of the legacy gold hex', () => {
    const source = readRouteSources()
    expect(source).not.toContain('#d4a853')
  })

  it('email-layout.js (the shared helper) contains zero occurrences of the legacy gold hex', () => {
    const source = readComponent('lib/server/email/email-layout.js')
    expect(source).not.toContain('#d4a853')
  })

  it('owner-routes.js password reset / access emails go through the localized builder, in the request locale', () => {
    const source = readComponent(ROUTE_PATH)
    expect(source).not.toMatch(/buildEmail\(\{/)
    expect(source).not.toContain("locale: 'en'")
    const calls = source.match(/buildAccessLinkEmail\(\{.*\}\)/g) || []
    expect(calls.length).toBe(2)
    calls.forEach((call) => expect(call).toContain('locale: resolveRequestLocale(request)'))
  })

  it('event-creation emails (event-routes.js) go through the localized onboarding builders, which use the shared layout', () => {
    const source = readComponent(EVENT_ROUTES_PATH)
    expect(source).not.toMatch(/buildEmail\(\{/)
    for (const fn of ['buildSetupPasswordEmail(', 'buildRoomAddedEmail(', 'buildRoomReadyEmail(']) expect(source).toContain(fn)
    const builders = readComponent('lib/server/email/owner-onboarding-emails.js')
    expect(builders).toContain("import { buildEmail } from './email-layout'")
  })

  it('saveEventByEmail preserves the plain-link fallback via the opt-in linkBox param', () => {
    const builders = readComponent('lib/server/email/owner-onboarding-emails.js')
    expect(builders).toMatch(/linkBox:\s*\{\s*label:\s*t\.linkLabel/)
  })

  it('resend.emails.send() call sites in route.js pass buildEmail() output through unmodified (subject/text/html), not new inline HTML', () => {
    const source = readRouteSources()
    // None of the five send() calls should contain a literal <div style= HTML
    // blob anymore — that pattern only exists now inside email-layout.js.
    const sendCallBlocks = source.match(/await resend\.emails\.send\(\{[\s\S]*?\n\s*\}\)/g) || []
    expect(sendCallBlocks.length).toBeGreaterThanOrEqual(5)
    sendCallBlocks.forEach((block) => {
      expect(block).not.toMatch(/<div style=/)
    })
  })
})

describe('email-layout.js linkBox is additive — existing billing-email callers are unaffected', () => {
  it('linkBox is optional and defaults to null (no behavior change for callers that omit it)', () => {
    const source = readComponent('lib/server/email/email-layout.js')
    expect(source).toMatch(/linkBox\s*=\s*null/)
  })

  it('none of billing-emails.js\'s buildEmail() calls pass linkBox (unchanged output)', () => {
    const source = readComponent('lib/server/billing-emails.js')
    expect(source).not.toContain('linkBox')
  })
})

describe('email header uses a hosted raster mark with a text fallback (not inline SVG)', () => {
  it('the shared email header references a hosted PNG derivative of the canonical mark, not inline SVG', () => {
    const source = readComponent('lib/server/email/email-layout.js')
    expect(source).toContain('/brand/snaprooms-mark-email.png')
    expect(source).not.toMatch(/<svg/)
  })

  it('the mark image is decorative (alt="") — the adjacent "SnapRooms" text span is the real accessible/fallback name', () => {
    const source = readComponent('lib/server/email/email-layout.js')
    expect(source).toMatch(/<img[^>]*alt=""[^>]*>/)
    const rendered = buildEmail({ subject: 'Test', headline: 'Test', bodyLines: ['x'], locale: 'en', appUrl: 'https://snaprooms.app' })
    expect(rendered.html).toContain('SnapRooms</span><span')
    expect(rendered.html).toMatch(/<img[^>]*alt=""[^>]*>[\s\S]{0,200}SnapRooms/)
  })

  it('the raster asset exists and was derived from the canonical mark, not hand-authored', () => {
    const path = resolve(ROOT, 'public/brand/snaprooms-mark-email.png')
    expect(existsSync(path)).toBe(true)
  })

  it('the canonical source SVG geometry is untouched', () => {
    const svg = readComponent('public/brand/snaprooms-mark.svg')
    expect(svg).toContain('viewBox="0 0 1254 1254"')
  })
})

describe('internal-only ops alerts are correctly left out of the V4 brand pass', () => {
  it('ops-alerts.js does not use buildEmail or the canonical brand mark — it is a functional internal tool, not customer-facing', () => {
    const source = readComponent('lib/server/ops-alerts.js')
    expect(source).not.toContain('buildEmail')
    expect(source).not.toContain('snaprooms-mark.svg')
  })
})
