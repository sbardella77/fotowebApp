'use client'

/*
 * Editorial building blocks shared by the homepage and every vertical landing:
 * photo-first hero, olive "guests" band and the compact create form.
 * Pages wrap them in `.editorial-page` (Fraunces h1/h2, no monospace) and
 * keep their own `id="main-content"` / `id="create"` anchors.
 */

import Image from 'next/image'
import { ArrowRight, PlayCircle, QrCode, Smartphone, UserX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslations } from '@/components/i18n-provider'
import { localizedPath } from '@/lib/i18n/config'
import { trackEvent } from '@/lib/analytics/track-client'
import { EVENT_DEMO_LINK_CLICKED } from '@/lib/analytics/events'
import { PhoneMockup } from '@/components/marketing/phone-mockup'
import { imageAlt } from '@/lib/image-alt'

/** Analytics dimension for the editorial layout, so demo clicks and event
 *  creations can be compared across designs in PostHog. */
export const EDITORIAL_LAYOUT = 'editorial_v2'

export const EDITORIAL_INPUT_CLASS =
  'h-12 rounded-xl border-input bg-card text-base font-body text-foreground placeholder:text-[hsl(var(--text-disabled))] shadow-subtle'

/** "Create" anchors: scroll to the form and put the cursor in its first field. */
export function focusCreateForm(event) {
  const input = typeof document !== 'undefined' ? document.getElementById('event-name') : null
  if (!input) return
  event.preventDefault()
  document.getElementById('create')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  input.focus({ preventScroll: true })
}

export function trackDemoClick({ source, location, locale }) {
  trackEvent(EVENT_DEMO_LINK_CLICKED, { source, locale, location, home_layout: EDITORIAL_LAYOUT })
}

/**
 * Photo-first hero. On mobile: title, actions, then photos; on desktop the
 * photos sit on the right with the guest gallery on a phone in front.
 *
 * @param {object} props
 * @param {string} props.id                section id (pages pass "main-content")
 * @param {React.ReactNode} props.title    h1 content
 * @param {string} [props.eyebrow]         small label above the title
 * @param {string} props.subtitle
 * @param {string} props.primaryLabel      label of the "#create" action
 * @param {string} props.locale
 * @param {string} props.analyticsSource   e.g. 'wedding_hero'
 * @param {{src:string, alt:string, position?:string}} props.mainPhoto
 * @param {Array<{src:string, alt:string, position?:string}>} props.sidePhotos  two photos
 * @param {string} [props.phoneVariant]
 * @param {Array} [props.phonePhotos]
 * @param {React.ReactNode} [props.children]  extra content under the actions
 */
export function EditorialHero({
  id,
  title,
  eyebrow,
  subtitle,
  primaryLabel,
  locale,
  analyticsSource,
  mainPhoto,
  sidePhotos = [],
  phoneVariant = 'wedding',
  phonePhotos,
  children,
}) {
  const t = useTranslations('landing')
  return (
    <section id={id} className="relative overflow-hidden pt-24 pb-14 sm:pt-28 lg:pt-32 lg:pb-20" aria-label="Hero">
      <div className="container relative px-4">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-14">
          <div className="max-w-xl">
            {eyebrow && (
              <p className="animate-fade-up mb-4 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                <span className="h-1.5 w-6 rounded-full bg-[hsl(var(--lime))]" aria-hidden="true" />
                {eyebrow}
              </p>
            )}
            <h1 className="animate-fade-up text-[2.375rem] leading-[1.04] text-foreground sm:text-[3.25rem] lg:text-[4rem] text-balance">
              {title}
            </h1>

            <p className="animate-fade-up delay-100 mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground sm:text-xl">
              {subtitle}
            </p>

            <div className="animate-fade-up delay-200 mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button
                asChild
                size="lg"
                className="h-14 gap-2 rounded-full px-7 text-base font-body font-semibold cta-primary tracking-tight"
              >
                <a href="#create" onClick={focusCreateForm}>
                  {primaryLabel}
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </a>
              </Button>
              {/* Demo: same weight as the primary action, no email needed. */}
              <a
                href={localizedPath(locale, '/demo')}
                className="inline-flex h-14 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[hsl(var(--olive)/0.4)] bg-card px-7 text-base font-semibold text-foreground transition-colors hover:border-[hsl(var(--olive))] hover:bg-[hsl(var(--olive-soft))]"
                onClick={() => trackDemoClick({ source: analyticsSource, location: `${analyticsSource}_secondary_cta`, locale })}
              >
                <PlayCircle className="h-5 w-5 text-accent-dark" aria-hidden="true" />
                {t.heroTryAsGuest}
              </a>
            </div>
            <p className="mt-2.5 text-sm text-muted-foreground">{t.heroTryAsGuestNote}</p>
            {children}
          </div>

          <div className="relative pb-6 lg:pb-0">
            <div className="grid grid-cols-[1fr_0.42fr] gap-3 sm:gap-4">
              <div className="hero-photo-in relative row-span-2 aspect-[4/5] overflow-hidden rounded-[1.5rem] bg-secondary shadow-elevated sm:aspect-[5/6]">
                <Image
                  src={mainPhoto.src}
                  alt={mainPhoto.alt || imageAlt(t, mainPhoto.src)}
                  fill
                  priority
                  sizes="(min-width: 1400px) 480px, (min-width: 1024px) 36vw, 66vw"
                  className="object-cover"
                  style={{ objectPosition: mainPhoto.position || '50% 50%' }}
                />
              </div>
              {sidePhotos.slice(0, 2).map((photo, i) => (
                <div
                  key={photo.src}
                  className="hero-photo-in relative overflow-hidden rounded-[1.25rem] bg-secondary shadow-card"
                  style={{ animationDelay: `${150 + i * 120}ms` }}
                >
                  <Image
                    src={photo.src}
                    alt={photo.alt || imageAlt(t, photo.src)}
                    fill
                    sizes="(min-width: 1024px) 200px, 30vw"
                    className="object-cover"
                    style={{ objectPosition: photo.position || '50% 50%' }}
                  />
                </div>
              ))}
            </div>

            {/* The product, in the foreground: the guest gallery on a phone. */}
            <div
              className="hero-phone-in pointer-events-none absolute bottom-0 left-2 aspect-[280/422] w-[150px] [--phone-scale:0.536] sm:left-4 sm:w-[190px] sm:[--phone-scale:0.679] lg:-bottom-8 lg:-left-12 lg:w-[220px] lg:[--phone-scale:0.786] xl:w-[240px] xl:[--phone-scale:0.857]"
              aria-hidden="true"
            >
              <div className="absolute left-0 top-0 w-[280px] origin-top-left" style={{ transform: 'scale(var(--phone-scale))' }}>
                <PhoneMockup variant={phoneVariant} {...(phonePhotos ? { photos: phonePhotos } : {})} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** Olive band: QR code, no app, no account for guests. */
export function GuestBand() {
  const t = useTranslations('landing')
  return (
    <section className="band-olive py-10 sm:py-12" aria-labelledby="guest-band-heading">
      <div className="container px-4">
        <div className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:items-center">
          <h2 id="guest-band-heading" className="text-2xl text-[hsl(var(--ivory-soft))] text-balance sm:text-3xl">
            {t.bandTitle}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {[
              { icon: QrCode, text: t.bandQr },
              { icon: Smartphone, text: t.bandNoApp },
              { icon: UserX, text: t.bandNoAccount },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-base font-medium text-[hsl(var(--ivory-soft))]">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--lime))] text-[hsl(var(--ink))]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

/**
 * Compact create form with visible labels. The caller wraps it in the
 * element that carries `id="create"` and renders errors via `children`.
 */
export function CompactCreateForm({
  title,
  description,
  eventName,
  setEventName,
  ownerEmail,
  setOwnerEmail,
  isCreating,
  onCreate,
  buttonLabel,
  namePlaceholder,
  emailPlaceholder,
  idPrefix = '',
  headingId,
  footer,
  children,
}) {
  const t = useTranslations('landing')
  const nameId = `${idPrefix}event-name`
  const emailId = `${idPrefix}owner-email`
  const submitOnEnter = (e) => {
    if (e.key === 'Enter' && !isCreating) onCreate()
  }
  return (
    <div className="mx-auto max-w-2xl">
      {title && (
        <h2 id={headingId} className="text-center text-3xl text-foreground sm:text-4xl text-balance">
          {title}
        </h2>
      )}
      {description && (
        <p className="mx-auto mt-3 max-w-lg text-center text-base leading-relaxed text-muted-foreground">{description}</p>
      )}

      <div className={`${title || description ? 'mt-8' : ''} rounded-[1.5rem] border border-border bg-card p-5 text-left shadow-card sm:p-6`}>
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="flex-1">
            <label htmlFor={nameId} className="mb-1.5 block text-sm font-semibold text-foreground">{t.formLabelName}</label>
            <Input
              id={nameId}
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              onKeyDown={submitOnEnter}
              placeholder={namePlaceholder || t.homeEventNamePlaceholder}
              className={EDITORIAL_INPUT_CLASS}
              aria-required="true"
            />
          </div>
          <div className="flex-1">
            <label htmlFor={emailId} className="mb-1.5 block text-sm font-semibold text-foreground">{t.formLabelEmail}</label>
            <Input
              id={emailId}
              type="email"
              autoComplete="email"
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              onKeyDown={submitOnEnter}
              placeholder={emailPlaceholder || t.emailPlaceholder}
              className={EDITORIAL_INPUT_CLASS}
              aria-required="true"
            />
          </div>
        </div>
        <Button
          size="lg"
          className="mt-4 h-14 w-full gap-2 rounded-xl px-8 text-base font-body font-semibold whitespace-nowrap cta-primary tracking-tight sm:h-12"
          onClick={onCreate}
          disabled={isCreating}
          aria-label={isCreating ? 'Creating event...' : buttonLabel}
        >
          {isCreating ? (
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
          ) : (
            <>
              {buttonLabel}
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </>
          )}
        </Button>
        {footer}
      </div>

      {/* Error messages with aria-live */}
      <div aria-live="polite" aria-atomic="true">{children}</div>
    </div>
  )
}
