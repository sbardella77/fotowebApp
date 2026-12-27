'use client'

import { useEffect } from 'react'
import Image from 'next/image'
import {
  Camera,
  Heart,
  PartyPopper,
  Building2,
  Wine,
  CheckCircle2,
  ArrowRight,
  Users,
  Zap,
  PlayCircle,
  QrCode,
  Smartphone,
  UserX,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslations } from '@/components/i18n-provider'
import { localizedPath } from '@/lib/i18n/config'
import { MarketingNav } from '@/components/marketing/nav'
import { MarketingFooter } from '@/components/marketing/footer'
import { trackEvent } from '@/lib/analytics/track-client'
import { trackUpsellImpression, trackUpsellClick } from '@/lib/analytics/upsell'
import { EVENT_DEMO_LINK_CLICKED, EVENT_PRICING_LINK_CLICKED } from '@/lib/analytics/events'
import { PhoneMockup } from '@/components/marketing/phone-mockup'
import { TrustStrip } from '@/components/marketing/trust-strip'
import { HomeSteps } from '@/components/marketing/home-steps'
import { UseCasePreview } from '@/components/marketing/use-case-preview'
import { ProblemSection } from '@/components/marketing/problem-section'
import { SectionHeader } from '@/components/marketing/section-header'
import { LandingFaqSection } from '@/components/marketing/landing-faq-section'
import { useScrollReveal } from '@/lib/hooks/use-scroll-reveal'

/** Analytics dimension for the homepage design, so demo clicks and event
 *  creations can be compared across layouts in PostHog. */
export const HOME_LAYOUT = 'editorial_v2'

/* Every occasion, not only weddings: one large candid party photo, two
   smaller ones (wedding, corporate) and the gallery on a phone. */
const HERO_PHOTO = '/marketing-placeholder/party-conversation.jpg'
const HERO_PHOTO_WEDDING = '/marketing-placeholder/wedding-dancefloor.jpg'
const HERO_PHOTO_CORPORATE = '/marketing-placeholder/corporate-celebration.jpg'

const PARTY_GALLERY = [
  { src: '/marketing-placeholder/party-toast-thumb.jpg', alt: '', heart: true },
  { src: '/marketing-placeholder/party-dinner-thumb.jpg', alt: '' },
  { src: '/marketing-placeholder/party-group-thumb.jpg', alt: '', heart: true },
  { src: '/marketing-placeholder/party-conversation-thumb.jpg', alt: '' },
  { src: '/marketing-placeholder/party-celebration-thumb.jpg', alt: '' },
  { src: '/marketing-placeholder/party-family-thumb.jpg', alt: '', heart: true },
]

const STEP_GALLERY = [
  '/marketing-placeholder/birthday-friends-thumb.jpg',
  '/marketing-placeholder/party-toast-thumb.jpg',
  '/marketing-placeholder/wedding-dancefloor-thumb.jpg',
  '/marketing-placeholder/corporate-celebration-thumb.jpg',
  '/marketing-placeholder/party-dinner-thumb.jpg',
  '/marketing-placeholder/party-group-thumb.jpg',
]

/** Hero "create" anchor: scroll to the form and put the cursor in it. */
function focusCreateForm(event) {
  const input = typeof document !== 'undefined' ? document.getElementById('event-name') : null
  if (!input) return
  event.preventDefault()
  document.getElementById('create')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  input.focus({ preventScroll: true })
}

/* ── A/B Test Configuration ────────────────────────────────────────────── */
const CTA_VARIANT = 'default' // 'default' | 'action' | 'personal' | 'short'

function getCtaCopy(t, variant) {
  const copies = {
    default: { hero: t.ctaButton, final: t.finalCta },
    action: { hero: 'Create your free event — start now', final: 'Start your free event' },
    personal: { hero: 'Create my free event', final: 'Create my event now' },
    short: { hero: 'Create event', final: 'Create event' },
  }
  return copies[variant] || copies.default
}

const INPUT_CLASS =
  'h-12 rounded-xl border-input bg-card text-base font-body text-foreground placeholder:text-[hsl(var(--text-disabled))] shadow-subtle'

export function LandingPage({
  locale,
  onCreateEvent,
  eventName,
  setEventName,
  ownerEmail,
  setOwnerEmail,
  isCreating,
  createError = null,
  onClearCreateError,
}) {
  const t = useTranslations('landing')
  const tNav = useTranslations('nav')
  const cta = getCtaCopy(t, CTA_VARIANT)
  useScrollReveal({ rootMarginPx: 48 })

  useEffect(() => {
    if (createError?.limit === 'room_count') {
      trackUpsellImpression({
        upsellType: 'room_limit',
        source: 'landing_room_limit',
        location: 'landing',
        ctaPlan: 'professional',
      })
    }
  }, [createError?.limit])

  const trackDemo = (source, location) => () => {
    trackEvent(EVENT_DEMO_LINK_CLICKED, { source, locale, location, home_layout: HOME_LAYOUT })
  }

  return (
    <div className="home-editorial relative min-h-screen bg-background font-body text-foreground">
      <MarketingNav ctaAction="scroll" />

      {/* 1 · Hero — promise, images, two actions. On mobile the copy and both
          actions come first, then the photos. */}
      <section id="main-content" className="relative overflow-hidden pt-24 pb-14 sm:pt-28 lg:pt-32 lg:pb-20" aria-label="Hero">
        <div className="container relative px-4">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-14">
            <div className="max-w-xl">
              <h1 className="animate-fade-up text-[2.375rem] leading-[1.04] text-foreground sm:text-[3.25rem] lg:text-[4rem] text-balance">
                <span className="block">{t.heroTitleLine1}</span>
                <span className="block">{t.heroTitleLine2}</span>
                <span className="block italic text-accent-dark">
                  <span className="lime-mark">{t.heroTitleLine3}</span>
                </span>
              </h1>

              <p className="animate-fade-up delay-100 mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground sm:text-xl">
                {t.heroSubtitle}
              </p>

              <div className="animate-fade-up delay-200 mt-8 flex flex-col gap-3 sm:flex-row">
                <Button
                  asChild
                  size="lg"
                  className="h-14 gap-2 rounded-full px-7 text-base font-body font-semibold cta-primary tracking-tight"
                >
                  <a href="#create" onClick={focusCreateForm}>
                    {t.finalCta}
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </a>
                </Button>
                {/* Demo: same weight as the primary action, no email needed. */}
                <a
                  href={localizedPath(locale, '/demo')}
                  className="inline-flex h-14 items-center justify-center gap-2 rounded-full border border-[hsl(var(--olive)/0.4)] bg-card px-7 text-base font-semibold text-foreground transition-colors hover:border-[hsl(var(--olive))] hover:bg-[hsl(var(--olive-soft))]"
                  onClick={trackDemo('landing_hero', 'landing_hero_secondary_cta')}
                >
                  <PlayCircle className="h-5 w-5 text-accent-dark" aria-hidden="true" />
                  {t.heroTryAsGuest}
                </a>
              </div>
              <p className="mt-2.5 text-sm text-muted-foreground">{t.heroTryAsGuestNote}</p>
            </div>

            {/* Images: large party photo, wedding + corporate, phone in front. */}
            <div className="relative pb-6 lg:pb-0">
              <div className="grid grid-cols-[1fr_0.42fr] gap-3 sm:gap-4">
                <div className="relative row-span-2 aspect-[4/5] overflow-hidden rounded-[1.5rem] bg-secondary shadow-elevated sm:aspect-[5/6]">
                  <Image
                    src={HERO_PHOTO}
                    alt={t.heroPhotoAlt}
                    fill
                    priority
                    sizes="(min-width: 1400px) 480px, (min-width: 1024px) 36vw, 66vw"
                    className="object-cover object-[45%_50%]"
                  />
                </div>
                <div className="relative overflow-hidden rounded-[1.25rem] bg-secondary shadow-card">
                  <Image src={HERO_PHOTO_WEDDING} alt={t.heroPhotoWeddingAlt} fill sizes="(min-width: 1024px) 200px, 30vw" className="object-cover object-[60%_50%]" />
                </div>
                <div className="relative overflow-hidden rounded-[1.25rem] bg-secondary shadow-card">
                  <Image src={HERO_PHOTO_CORPORATE} alt={t.heroPhotoCorporateAlt} fill sizes="(min-width: 1024px) 200px, 30vw" className="object-cover object-[50%_40%]" />
                </div>
              </div>

              {/* The product, in the foreground: the guest gallery on a phone. */}
              <div
                className="pointer-events-none absolute bottom-0 left-2 aspect-[280/422] w-[150px] [--phone-scale:0.536] sm:left-4 sm:w-[190px] sm:[--phone-scale:0.679] lg:-bottom-8 lg:-left-12 lg:w-[220px] lg:[--phone-scale:0.786] xl:w-[240px] xl:[--phone-scale:0.857]"
                aria-hidden="true"
              >
                <div className="absolute left-0 top-0 w-[280px] origin-top-left" style={{ transform: 'scale(var(--phone-scale))' }}>
                  <PhoneMockup variant="party" photos={PARTY_GALLERY} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2 · Olive band — QR code, no app, no account for guests. */}
      <section className="band-olive py-10 sm:py-12" aria-labelledby="band-heading">
        <div className="container px-4">
          <div className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:items-center">
            <h2 id="band-heading" className="text-2xl text-[hsl(var(--ivory-soft))] text-balance sm:text-3xl">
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

      {/* 3 · Create — compact form with visible labels. */}
      <section className="py-14 sm:py-20" aria-labelledby="create-heading">
        <div className="container px-4">
          <div id="create" className="mx-auto max-w-2xl scroll-mt-24">
            <h2 id="create-heading" className="text-center text-3xl text-foreground sm:text-4xl text-balance">
              {t.createSectionTitle}
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-center text-base leading-relaxed text-muted-foreground">
              {t.createSectionDesc}
            </p>

            <div className="mt-8 rounded-[1.5rem] border border-border bg-card p-5 sm:p-6 shadow-card">
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="flex-1">
                  <label htmlFor="event-name" className="mb-1.5 block text-sm font-semibold text-foreground">{t.formLabelName}</label>
                  <Input
                    id="event-name"
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder={t.homeEventNamePlaceholder}
                    className={INPUT_CLASS}
                    aria-required="true"
                  />
                </div>
                <div className="flex-1">
                  <label htmlFor="owner-email" className="mb-1.5 block text-sm font-semibold text-foreground">{t.formLabelEmail}</label>
                  <Input
                    id="owner-email"
                    type="email"
                    autoComplete="email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder={t.emailPlaceholder}
                    className={INPUT_CLASS}
                    aria-required="true"
                  />
                </div>
              </div>
              <Button
                size="lg"
                className="mt-4 h-14 sm:h-12 w-full gap-2 rounded-xl px-8 text-base font-body font-semibold whitespace-nowrap cta-primary tracking-tight"
                onClick={onCreateEvent}
                disabled={isCreating}
                aria-label={isCreating ? 'Creating event...' : cta.hero}
              >
                {isCreating ? (
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
                ) : (
                  <>
                    {cta.hero}
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </>
                )}
              </Button>
              <p className="mt-3 text-center text-sm text-muted-foreground">
                {t.microcopy1}{' '}&middot;{' '}
                <a href="/dashboard/login" className="font-medium text-foreground underline underline-offset-2 hover:text-accent-dark transition-colors">
                  {t.signInLink}
                </a>
              </p>
            </div>

            {/* Error messages with aria-live */}
            <div aria-live="polite" aria-atomic="true">
              {createError?.limit === 'room_count' && (
                <div className="mx-auto mt-4 max-w-lg rounded-xl border border-border bg-card p-5 text-left shadow-card">
                  <p className="text-sm font-semibold text-foreground">{t.errorLimitTitle}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{t.errorLimitDesc}</p>
                  <div className="mt-4 flex gap-2">
                    <Button size="sm" className="cta-primary" asChild>
                      <a
                        href="/dashboard/login"
                        onClick={() => {
                          trackUpsellClick({ upsellType: 'room_limit', source: 'landing_room_limit', location: 'landing', ctaPlan: 'professional' })
                        }}
                      >
                        {t.startProfessional}
                      </a>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-border bg-secondary text-foreground hover:bg-[hsl(var(--bg-elevated))]"
                      asChild
                    >
                      <a
                        href={localizedPath(locale, '/pricing')}
                        onClick={() => {
                          trackUpsellClick({ upsellType: 'room_limit', source: 'landing_room_limit', location: 'landing', ctaPlan: 'professional' })
                        }}
                      >
                        {t.viewPricing}
                      </a>
                    </Button>
                  </div>
                </div>
              )}

              {createError && createError.limit !== 'room_count' && (
                <div className="mx-auto mt-4 max-w-lg rounded-xl border border-destructive/20 bg-destructive/10 p-5 text-left">
                  <p className="text-sm font-medium text-destructive">{createError.error || t.genericError}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4 · How it works — create, share, collect. */}
      <section id="how-it-works" className="border-t border-border bg-card py-16 sm:py-24" aria-labelledby="how-it-works-heading">
        <div className="container px-4">
          <SectionHeader label={t.hiwLabel} title={t.hiwTitle} description={t.hiwDesc} />
          <div className="mx-auto mt-12 sm:mt-14 max-w-5xl">
            <HomeSteps t={t} photos={STEP_GALLERY} />
          </div>
        </div>
      </section>

      {/* 5 · Every occasion — large photo tiles. */}
      <section className="border-t border-border py-16 sm:py-24" aria-labelledby="use-cases-heading">
        <div className="container px-4">
          <SectionHeader label={t.useCasesLabel} title={t.useCasesTitle} description={t.useCasesDesc} />
          <div className="mx-auto mt-12 sm:mt-14 max-w-6xl">
            <UseCasePreview
              size="large"
              items={[
                {
                  href: localizedPath(locale, '/wedding-photo-sharing'),
                  icon: Heart,
                  title: t.weddings,
                  desc: t.weddingsDesc,
                  photoSrc: '/marketing-placeholder/wedding-couple-card.jpg',
                },
                {
                  href: localizedPath(locale, '/birthday-photo-sharing'),
                  icon: PartyPopper,
                  title: t.birthdays,
                  desc: t.birthdaysDesc,
                  photoSrc: '/marketing-placeholder/usecase-birthday-card.jpg',
                },
                {
                  href: localizedPath(locale, '/private-party-photo-sharing'),
                  icon: Wine,
                  title: t.privateParty,
                  desc: t.privatePartyDesc,
                  photoSrc: '/marketing-placeholder/usecase-private-party-card.jpg',
                },
                {
                  href: localizedPath(locale, '/corporate-event-photo-sharing'),
                  icon: Building2,
                  title: t.corporate,
                  desc: t.corporateDesc,
                  photoSrc: '/marketing-placeholder/usecase-corporate-card.jpg',
                },
                {
                  href: localizedPath(locale, '/for-wedding-photographers'),
                  icon: Camera,
                  title: tNav.forPhotographers,
                  desc: t.photographersCardDesc,
                  photoSrc: '/marketing-placeholder/usecase-photographer-card.jpg',
                },
                {
                  href: localizedPath(locale, '/for-event-planners'),
                  icon: Users,
                  title: tNav.forPlanners,
                  desc: t.plannersCardDesc,
                  photoSrc: '/marketing-placeholder/usecase-planner-card.jpg',
                },
              ]}
            />
          </div>
        </div>
      </section>

      {/* 6a · Pricing — what Free covers and what paid costs. */}
      <section className="border-t border-border bg-card py-16 sm:py-20" aria-labelledby="pricing-teaser-heading">
        <div className="container px-4">
          <div className="reveal mx-auto flex max-w-4xl flex-col gap-6 rounded-[1.5rem] border border-border bg-background p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <h2 id="pricing-teaser-heading" className="text-2xl text-foreground sm:text-3xl text-balance">
                {t.pricingTeaserTitle}
              </h2>
              <p className="mt-3 text-base font-medium text-foreground">{t.heroPlanBar}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t.heroPlanBarNote}</p>
            </div>
            <Button asChild size="lg" variant="outline" className="h-12 shrink-0 rounded-full border-[hsl(var(--olive)/0.4)] bg-card px-6 text-base font-semibold text-foreground hover:bg-[hsl(var(--olive-soft))]">
              <a
                href={localizedPath(locale, '/pricing')}
                onClick={() => {
                  trackEvent(EVENT_PRICING_LINK_CLICKED, { source: 'landing_pricing_teaser', locale, location: 'landing_pricing_teaser', home_layout: HOME_LAYOUT })
                }}
              >
                {t.heroPlanBarLink}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
          </div>
        </div>
      </section>

      {/* 6b · Benefits — the problem SnapRooms solves. */}
      <section className="border-t border-border py-16 sm:py-24" aria-labelledby="problem-heading">
        <div className="container px-4">
          <SectionHeader label={t.problemLabel} title={t.problemTitle} description={t.problemDesc} />
          <div className="mx-auto mt-12 sm:mt-14 max-w-4xl">
            <ProblemSection
              t={t}
              photos={[
                { src: '/marketing-placeholder/wedding-toast-thumb.jpg' },
                { src: '/marketing-placeholder/party-dinner-thumb.jpg' },
                { src: '/marketing-placeholder/corporate-candid-thumb.jpg' },
                { src: '/marketing-placeholder/birthday-friends-thumb.jpg' },
              ]}
            />
          </div>
          <div className="mt-10">
            <TrustStrip
              items={[
                { icon: CheckCircle2, text: t.freeForever },
                { icon: Users, text: t.unlimitedGuests },
                { icon: Zap, text: t.instantGallery },
              ]}
            />
          </div>
        </div>
      </section>

      {/* 6c · FAQ */}
      <LandingFaqSection
        title={t.faqTitle}
        sectionClassName="relative border-t border-border bg-card py-20 sm:py-28"
        questions={[
          { q: t.faq1Question, a: t.faq1Answer },
          { q: t.faq2Question, a: t.faq2Answer },
          { q: t.faq3Question, a: t.faq3Answer },
          // Upload window, retention and expiry kept as separate answers.
          { q: t.faq5Question, a: t.faq5Answer },
          { q: t.faq10Question, a: t.faq10Answer },
          { q: t.faq11Question, a: t.faq11Answer },
          { q: t.faq4Question, a: t.faq4Answer },
          { q: t.faq6Question, a: t.faq6Answer },
          { q: t.faq7Question, a: t.faq7Answer },
          { q: t.faq8Question, a: t.faq8Answer },
          { q: t.faq9Question, a: t.faq9Answer },
        ]}
      />

      {/* 6d · Final CTA — olive section, ivory card. */}
      <section className="band-olive py-20 sm:py-28" aria-label="Get started">
        <div className="container px-4">
          <div className="reveal mx-auto max-w-2xl rounded-[1.5rem] bg-card p-6 text-center text-foreground shadow-elevated sm:p-10">
            <h2 className="text-3xl tracking-[-0.02em] text-foreground sm:text-4xl lg:text-5xl text-balance">
              {t.finalTitle}
            </h2>
            <p className="mt-5 text-base sm:text-lg text-muted-foreground leading-relaxed">
              {t.finalDesc}
            </p>

            <div className="mt-8 mx-auto flex w-full max-w-lg flex-col gap-3 text-left">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="flex-1">
                  <label htmlFor="final-event-name" className="mb-1.5 block text-sm font-semibold text-foreground">{t.formLabelName}</label>
                  <Input
                    id="final-event-name"
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder={t.homeEventNamePlaceholder}
                    className={INPUT_CLASS}
                    aria-required="true"
                  />
                </div>
                <div className="flex-1">
                  <label htmlFor="final-owner-email" className="mb-1.5 block text-sm font-semibold text-foreground">{t.formLabelEmail}</label>
                  <Input
                    id="final-owner-email"
                    type="email"
                    autoComplete="email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder={t.finalEmailPlaceholder}
                    className={INPUT_CLASS}
                    aria-required="true"
                  />
                </div>
              </div>
              <Button
                size="lg"
                className="h-12 w-full gap-2 rounded-xl px-8 text-base font-body font-semibold whitespace-nowrap cta-primary tracking-tight"
                onClick={onCreateEvent}
                disabled={isCreating}
                aria-label={isCreating ? 'Creating event...' : cta.final}
              >
                {isCreating ? (
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
                ) : (
                  <>
                    {cta.final}
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </>
                )}
              </Button>
              <a
                href={localizedPath(locale, '/demo')}
                className="inline-flex min-h-11 items-center justify-center gap-2 text-sm font-semibold text-accent-dark underline-offset-4 hover:underline"
                onClick={trackDemo('landing_final', 'landing_final_cta')}
              >
                <PlayCircle className="h-4 w-4" aria-hidden="true" />
                {t.heroTryAsGuest}
              </a>
            </div>

            <p className="mt-4 text-sm text-muted-foreground">
              {t.finalMicrocopy}
            </p>
          </div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  )
}

export default LandingPage
