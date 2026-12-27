'use client'

import { useEffect } from 'react'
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
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslations } from '@/components/i18n-provider'
import { localizedPath } from '@/lib/i18n/config'
import { MarketingNav } from '@/components/marketing/nav'
import { MarketingFooter } from '@/components/marketing/footer'
import { trackEvent } from '@/lib/analytics/track-client'
import { trackUpsellImpression, trackUpsellClick } from '@/lib/analytics/upsell'
import { EVENT_PRICING_LINK_CLICKED } from '@/lib/analytics/events'
import { EditorialHero, GuestBand, CompactCreateForm, EDITORIAL_LAYOUT, trackDemoClick } from '@/components/marketing/editorial'
import { TrustStrip } from '@/components/marketing/trust-strip'
import { HomeSteps } from '@/components/marketing/home-steps'
import { UseCasePreview } from '@/components/marketing/use-case-preview'
import { ProblemSection } from '@/components/marketing/problem-section'
import { SectionHeader } from '@/components/marketing/section-header'
import { LandingFaqSection } from '@/components/marketing/landing-faq-section'
import { useScrollReveal } from '@/lib/hooks/use-scroll-reveal'

/** Analytics dimension for the homepage design (shared editorial layout). */
export const HOME_LAYOUT = EDITORIAL_LAYOUT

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

  return (
    <div className="editorial-page relative min-h-screen bg-background font-body text-foreground">
      <MarketingNav ctaAction="scroll" />

      {/* 1 · Hero — promise, images, two actions. */}
      <EditorialHero
        id="main-content"
        locale={locale}
        analyticsSource="landing_hero"
        title={
          <>
            <span className="block">{t.heroTitleLine1}</span>
            <span className="block">{t.heroTitleLine2}</span>
            <span className="block italic text-accent-dark">
              <span className="lime-mark">{t.heroTitleLine3}</span>
            </span>
          </>
        }
        subtitle={t.heroSubtitle}
        primaryLabel={t.finalCta}
        mainPhoto={{ src: HERO_PHOTO, alt: t.heroPhotoAlt, position: '45% 50%' }}
        sidePhotos={[
          { src: HERO_PHOTO_WEDDING, alt: t.heroPhotoWeddingAlt, position: '60% 50%' },
          { src: HERO_PHOTO_CORPORATE, alt: t.heroPhotoCorporateAlt, position: '50% 40%' },
        ]}
        phoneVariant="party"
        phonePhotos={PARTY_GALLERY}
      />

      {/* 2 · Olive band — QR code, no app, no account for guests. */}
      <GuestBand />

      {/* 3 · Create — compact form with visible labels. */}
      <section className="py-14 sm:py-20" aria-labelledby="create-heading">
        <div className="container px-4">
          <div id="create" className="scroll-mt-24">
            <CompactCreateForm
              headingId="create-heading"
              title={t.createSectionTitle}
              description={t.createSectionDesc}
              eventName={eventName}
              setEventName={setEventName}
              ownerEmail={ownerEmail}
              setOwnerEmail={setOwnerEmail}
              isCreating={isCreating}
              onCreate={onCreateEvent}
              buttonLabel={cta.hero}
              footer={
                <p className="mt-3 text-center text-sm text-muted-foreground">
                  {t.microcopy1}{' '}&middot;{' '}
                  <a href="/dashboard/login" className="font-medium text-foreground underline underline-offset-2 hover:text-accent-dark transition-colors">
                    {t.signInLink}
                  </a>
                </p>
              }
            >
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
            </CompactCreateForm>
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

            <div className="mt-8">
              <CompactCreateForm
                idPrefix="final-"
                eventName={eventName}
                setEventName={setEventName}
                ownerEmail={ownerEmail}
                setOwnerEmail={setOwnerEmail}
                isCreating={isCreating}
                onCreate={onCreateEvent}
                buttonLabel={cta.final}
                emailPlaceholder={t.finalEmailPlaceholder}
                footer={
                  <a
                    href={localizedPath(locale, '/demo')}
                    className="mt-2 flex min-h-11 items-center justify-center gap-2 text-sm font-semibold text-accent-dark underline-offset-4 hover:underline"
                    onClick={() => trackDemoClick({ source: 'landing_final', location: 'landing_final_cta', locale })}
                  >
                    <PlayCircle className="h-4 w-4" aria-hidden="true" />
                    {t.heroTryAsGuest}
                  </a>
                }
              />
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
