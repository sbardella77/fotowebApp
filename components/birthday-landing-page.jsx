'use client'

import Image from 'next/image'
import { useTranslations, useLocale } from '@/components/i18n-provider'
import { localizedPath } from '@/lib/i18n/config'
import {
  PartyPopper,
  QrCode,
  Smartphone,
  Download,
  Gift,
  Cake,
  Music,
  Lock,
  Heart,
  CheckCircle2,
} from 'lucide-react'
import { MarketingNav } from '@/components/marketing-nav'
import { MarketingFooter } from '@/components/marketing-footer'
import { EditorialHero, GuestBand, CompactCreateForm, EDITORIAL_LAYOUT } from '@/components/marketing/editorial'
import { TrustStrip } from '@/components/marketing/trust-strip'
import { HowItWorks } from '@/components/marketing/how-it-works'
import { SectionHeader } from '@/components/marketing/section-header'
import { LandingTrustSection } from '@/components/marketing/landing-trust-section'
import { LandingCrossLinkSection } from '@/components/marketing/landing-cross-link-section'
import { LandingFaqSection } from '@/components/marketing/landing-faq-section'
import { LandingFinalCtaSimple } from '@/components/marketing/landing-final-cta-simple'
import { useScrollReveal } from '@/lib/hooks/use-scroll-reveal'
import { imageAlt } from '@/lib/image-alt'
import { useCreateEventForm } from '@/lib/hooks/use-create-event-form'

const EDITORIAL_ANALYTICS_PROPS = { home_layout: EDITORIAL_LAYOUT }

const BIRTHDAY_PHOTOS = [
  { src: '/marketing-placeholder/birthday-candid-thumb.jpg', heart: true },
  { src: '/marketing-placeholder/birthday-cake-thumb.jpg' },
  { src: '/marketing-placeholder/birthday-friends-thumb.jpg', heart: true },
  { src: '/marketing-placeholder/birthday-dance-thumb.jpg' },
  { src: '/marketing-placeholder/birthday-laughter-thumb.jpg' },
  { src: '/marketing-placeholder/birthday-group-thumb.jpg' },
]

export function BirthdayLandingPage() {
  const t = useTranslations('birthday')
  const tLanding = useTranslations('landing')
  const locale = useLocale()

  useScrollReveal()

  const {
    eventName,
    setEventName,
    ownerEmail,
    setOwnerEmail,
    isCreating,
    createError,
    createEvent,
  } = useCreateEventForm({ variant: 'birthday', locale, analyticsProps: EDITORIAL_ANALYTICS_PROPS })

  return (
    <div className="editorial-page relative min-h-screen bg-background font-body text-foreground">
      <div className="noise-overlay" aria-hidden="true" />
      <MarketingNav ctaAction="scroll" />

      <EditorialHero
        id="main-content"
        eyebrow={t.heroEyebrow}
        title={
          <>
            {t.heroHeadline1}{' '}
            <span className="text-accent-dark">{t.heroHeadline2}</span>
          </>
        }
        subtitle={t.heroSubheadline}
        primaryLabel={t.ctaButton}
        locale={locale}
        analyticsSource="birthday_hero"
        phoneVariant="birthday"
        phonePhotos={BIRTHDAY_PHOTOS}
        mainPhoto={{ src: '/marketing-placeholder/birthday-friends.jpg', position: '50% 40%', }}
        sidePhotos={[
          { src: '/marketing-placeholder/birthday-cake.jpg' },
          { src: '/marketing-placeholder/birthday-dance.jpg' },
        ]}
      />

      <GuestBand />

      <section className="py-14 sm:py-20" aria-labelledby="create-heading">
        <div className="container px-4">
          <div id="create" className="scroll-mt-24">
            <CompactCreateForm
              headingId="create-heading"
              title={tLanding.createSectionTitle}
              description={tLanding.createSectionDesc}
              eventName={eventName}
              setEventName={setEventName}
              ownerEmail={ownerEmail}
              setOwnerEmail={setOwnerEmail}
              isCreating={isCreating}
              onCreate={createEvent}
              buttonLabel={t.ctaButton}
              namePlaceholder={t.eventPlaceholder}
              emailPlaceholder={t.emailPlaceholder}
              footer={
                <p className="mt-3 text-center text-sm text-muted-foreground">{t.finalMicrocopy}</p>
              }
            >
              {createError && (
                <div className="mt-3 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-left">
                  <p className="text-sm font-medium text-destructive">{createError.error || tLanding.genericError}</p>
                </div>
              )}
            </CompactCreateForm>
            <div className="mt-8 flex justify-center">
              <TrustStrip
                  items={[
                    { icon: CheckCircle2, text: t.trustFreeForever },
                    { icon: CheckCircle2, text: t.trustUnlimitedGuests },
                    { icon: CheckCircle2, text: t.trustNoAppNeeded },
                  ]}
                />
            </div>
          </div>
        </div>
      </section>

      {/* Problem */}
      <section className="border-t border-border bg-card py-16 sm:py-24">
        <div className="container px-4">
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 sm:items-center">
            <div className="reveal min-w-0">
              <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {t.problemTitle}
              </h2>
              <p className="mt-4 text-muted-foreground">
                {t.problemDesc1}
              </p>
              <p className="mt-3 text-muted-foreground">
                {t.problemDesc2}
              </p>
            </div>
            <div className="reveal min-w-0 overflow-hidden rounded-2xl border border-border shadow-elevated" style={{ transitionDelay: '100ms' }}>
              <div className="relative aspect-[4/3]">
                <Image
                  src="/marketing-placeholder/birthday-cake-card.jpg"
                  alt={imageAlt(tLanding, '/marketing-placeholder/birthday-cake-card.jpg')}
                  fill
                  sizes="(min-width: 640px) 50vw, 100vw"
                  className="object-cover"
                />
                <div
                  className="absolute inset-0"
                  aria-hidden="true"
                  style={{ background: 'linear-gradient(180deg, transparent 45%, hsl(0 0% 8% / 0.75) 100%)' }}
                />
                <div className="absolute inset-x-0 bottom-0 p-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
                    <Cake className="h-5 w-5 text-white" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 font-display text-lg font-semibold text-white">
                    {t.solutionTitle}
                  </h3>
                  <p className="mt-1.5 text-sm text-white/85">
                    {t.solutionDesc}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="relative py-16 sm:py-24">
        <div className="container px-4">
          <div className="reveal">
            <SectionHeader label={t.howItWorksLabel} title={t.howItWorksTitle} />
          </div>
          <div className="mx-auto mt-16 max-w-4xl">
            <HowItWorks t={t} />
          </div>
        </div>
      </section>

      {/* Why It Works for Birthdays */}
      <section className="relative border-t border-border bg-card py-16 sm:py-24">
        <div className="container px-4">
          <div className="reveal">
            <SectionHeader label={t.featuresLabel} title={t.featuresTitle} />
          </div>

          <div className="mx-auto mt-16 grid max-w-5xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Gift,
                title: t.feature1Title,
                desc: t.feature1Desc,
              },
              {
                icon: PartyPopper,
                title: t.feature2Title,
                desc: t.feature2Desc,
              },
              {
                icon: Music,
                title: t.feature3Title,
                desc: t.feature3Desc,
              },
              {
                icon: Smartphone,
                title: t.feature4Title,
                desc: t.feature4Desc,
              },
              {
                icon: Lock,
                title: t.feature5Title,
                desc: t.feature5Desc,
              },
              {
                icon: Download,
                title: t.feature6Title,
                desc: t.feature6Desc,
              },
            ].map((f, i) => (
              <div
                key={f.title}
                className="reveal rounded-2xl border border-border bg-surface p-6 shadow-elevated hover:-translate-y-px hover:border-border transition-all duration-200"
                style={{ transitionDelay: `${i * 60}ms` }}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary border border-border text-primary shadow-subtle">
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-base font-semibold text-foreground">
                  {f.title}
                </h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* QR Code Section */}
      <section className="relative overflow-hidden py-16 sm:py-24">
        <div className="container px-4">
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 sm:items-center">
            <div className="reveal min-w-0">
              <span className="font-mono text-[0.65rem] font-medium uppercase tracking-[0.1em] text-accent-dark">
                {t.qrBadge}
              </span>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {t.qrTitle}
              </h2>
              <p className="mt-4 text-muted-foreground">
                {t.qrDesc1}
              </p>
              <p className="mt-3 text-muted-foreground">
                {t.qrDesc2}
              </p>
            </div>
            <div className="reveal min-w-0" style={{ transitionDelay: '100ms' }}>
              <div className="relative mx-auto max-w-sm">
                <div className="absolute -inset-6 rounded-full bg-primary/10 blur-3xl" aria-hidden="true" />
                <div className="relative overflow-hidden rounded-2xl border border-border shadow-elevated">
                  <div className="relative aspect-square">
                    <Image src="/marketing-placeholder/birthday-candid-square.jpg" alt={imageAlt(tLanding, '/marketing-placeholder/birthday-candid-square.jpg')} fill sizes="384px" className="object-cover" />
                    <div
                      className="absolute inset-0"
                      aria-hidden="true"
                      style={{ background: 'linear-gradient(180deg, transparent 55%, hsl(0 0% 8% / 0.7) 100%)' }}
                    />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 p-5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white">
                      <QrCode className="h-8 w-8 text-foreground" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white">{t.qrCardLabel}</p>
                      <p className="font-mono text-[0.65rem] text-white/80">{t.qrCardSublabel}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust / Privacy */}
      <LandingTrustSection
        title={t.privacyTitle}
        desc={t.privacyDesc}
        items={[
          { title: t.privacyFeature1Title, desc: t.privacyFeature1Desc },
          { title: t.privacyFeature2Title, desc: t.privacyFeature2Desc },
          { title: t.privacyFeature3Title, desc: t.privacyFeature3Desc },
        ]}
      />

      {/* Cross-link — other ways to use SnapRooms */}
      <LandingCrossLinkSection
        label={t.crossLabel}
        title={t.crossTitle}
        items={[
          {
            href: localizedPath(locale, '/private-party-photo-sharing'),
            icon: PartyPopper,
            title: t.crossPrivatePartyQ,
            desc: t.crossPrivatePartyDesc,
            cta: t.crossPrivatePartyCta,
            photoSrc: '/marketing-placeholder/usecase-private-party-card.jpg',
          },
          {
            href: localizedPath(locale, '/wedding-photo-sharing'),
            icon: Heart,
            title: t.crossWeddingQ,
            desc: t.crossWeddingDesc,
            cta: t.crossWeddingCta,
            photoSrc: '/marketing-placeholder/wedding-couple-card.jpg',
          },
        ]}
      />

      {/* FAQ */}
      <LandingFaqSection
        title={t.faqTitle}
        questions={[
          { q: t.faq1Question, a: t.faq1Answer },
          { q: t.faq2Question, a: t.faq2Answer },
          { q: t.faq3Question, a: t.faq3Answer },
          { q: t.faq4Question, a: t.faq4Answer },
          { q: t.faq5Question, a: t.faq5Answer },
          { q: t.faq6Question, a: t.faq6Answer },
          { q: t.faq7Question, a: t.faq7Answer },
        ]}
      />

      {/* Final CTA */}
      <LandingFinalCtaSimple
        title={t.finalTitle}
        desc={t.finalDesc}
        primaryHref={localizedPath(locale, '/')}
        primaryLabel={t.finalCta}
        secondaryHref={localizedPath(locale, '/pricing')}
        secondaryLabel={t.viewPricing}
        helperText={t.finalMicrocopy}
      />

      <MarketingFooter />
    </div>
  )
}
