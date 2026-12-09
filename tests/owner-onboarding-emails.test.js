import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import {
  ONBOARDING_EMAIL_LOCALES,
  buildSetupPasswordEmail,
  buildRoomAddedEmail,
  buildRoomReadyEmail,
} from '@/lib/server/email/owner-onboarding-emails'
import { LOCALES } from '@/lib/i18n/config'

const appUrl = 'https://snaprooms.app'

describe('event-creation emails are localized', () => {
  it('cover every site locale', () => {
    expect([...ONBOARDING_EMAIL_LOCALES].sort()).toEqual([...LOCALES].sort())
  })

  it.each(LOCALES)('%s: all three emails carry the event name, link and the html lang', (locale) => {
    const setup = buildSetupPasswordEmail({ locale, eventName: 'Giulia & Luca', setupUrl: `${appUrl}/dashboard/setup-password?token=x`, emailVerified: false, unverifiedPhotoLimit: 30, appUrl })
    expect(setup.text).toContain('Giulia & Luca')
    expect(setup.text).toContain('30')
    expect(setup.html).toContain('setup-password?token=x')
    expect(setup.html).toContain(`lang="${locale.split('-')[0]}"`)

    const verified = buildSetupPasswordEmail({ locale, eventName: 'X', setupUrl: appUrl, emailVerified: true, unverifiedPhotoLimit: 30, appUrl })
    expect(verified.text).not.toContain('30')

    const added = buildRoomAddedEmail({ locale, eventName: 'Giulia & Luca', dashboardUrl: `${appUrl}/dashboard`, appUrl })
    expect(added.subject).toContain('Giulia & Luca')
    expect(added.html).toContain(`${appUrl}/dashboard`)

    const ready = buildRoomReadyEmail({ locale, eventName: 'Giulia & Luca', eventUrl: `${appUrl}/event/abc`, appUrl })
    expect(ready.text).toContain('Giulia & Luca')
    expect(ready.html).toContain(`${appUrl}/event/abc`)
  })

  it('Italian copy is Italian, unknown locales fall back to English', () => {
    expect(buildSetupPasswordEmail({ locale: 'it', eventName: 'X', setupUrl: appUrl, emailVerified: true, appUrl }).subject).toBe('Imposta la password di SnapRooms')
    expect(buildRoomAddedEmail({ locale: 'xx', eventName: 'X', dashboardUrl: appUrl, appUrl }).subject).toBe('Your SnapRooms room "X"')
  })

  it('event-routes no longer hard-codes English email copy', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../lib/server/event-routes.js'), 'utf8')
    expect(src).not.toMatch(/Set your SnapRooms password|Room added to your dashboard|Your SnapRooms room is ready/)
    expect(src).not.toContain("locale: 'en'")
  })
})
