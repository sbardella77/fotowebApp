'use client'

import { useEffect, useState } from 'react'
import {
  Check,
  Minus,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  HelpCircle,
  Briefcase,
  Heart,
  Calendar,
  Users,
  Clock,
  Camera,
  Building2,
  PartyPopper,
  Zap,
  QrCode,
  Tag,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MarketingNav } from '@/components/marketing-nav'
import { MarketingFooter } from '@/components/marketing-footer'
import { trackEvent, trackPageView } from '@/lib/analytics/track-client'
import { EVENT_LANDING_VIEW } from '@/lib/analytics/events'
import { useTranslations, useLocale, useCurrency } from '@/components/i18n-provider'
import { PRICE_AMOUNTS, formatAmount } from '@/lib/currency'
import { localizedPath } from '@/lib/i18n/config'
import { SectionHeader } from '@/components/marketing/section-header'
import { TrustStrip } from '@/components/marketing/trust-strip'
import { AuthAwarePricingCta } from '@/components/auth-aware-pricing-cta'
import { AuthAwareFinalCta } from '@/components/auth-aware-final-cta'
import { ArticleLink } from '@/components/marketing/article-link'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'

function useScrollReveal() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('revealed')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
    )
    document.querySelectorAll('.reveal').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])
}

const eventTiers = [
  {
    id: 'free',
    name: 'Free',
    badge: null,
    priceKey: 'free',
    interval: null,
    target: 'Trial users & small personal events',
    description: 'One room for a casual get-together. See how SnapRooms works before you upgrade.',
    cta: { label: 'Create free room', href: '/', variant: 'outline' },
    benefits: ['freeBenefit1', 'freeBenefit2', 'freeBenefit3', 'freeBenefit4'],
    storageKey: 'freeBenefit5',
    features: [
      { name: 'Active events', value: '1' },
      { name: 'Guest upload', value: true },
      { name: 'Video uploads', value: false },
      { name: 'QR / public event link', value: true },
      { name: 'SnapRooms branding', value: 'On downloads' },
      { name: 'Single photo download', value: true },
      { name: 'Full gallery ZIP download', value: false },
      { name: 'Private delivery', value: false },
      { name: 'Photographer upload link', value: false },
      { name: 'Analytics', value: false },
      { name: 'Professional workspace', value: false },
      { name: 'Storage duration', value: '90 days' },
    ],
  },
  {
    id: 'pro-event',
    name: 'Pro Event',
    badge: 'Most popular',
    priceKey: 'proEvent',
    interval: '/ event',
    target: 'Private hosts, birthdays, parties',
    description: 'Unlock unlimited photos, full gallery downloads, and a premium experience for one special event.',
    cta: { label: 'Upgrade this event', href: '/dashboard/login', variant: 'primary' },
    benefits: ['proEventBenefit1', 'proEventBenefit2', 'proEventBenefit3', 'videoUploadsBenefit'],
    storageKey: 'proEventBenefit4',
    features: [
      { name: 'Active events', value: '1 premium' },
      { name: 'Guest upload', value: true },
      { name: 'Video uploads', value: true },
      { name: 'QR / public event link', value: true },
      { name: 'SnapRooms branding', value: 'Removed' },
      { name: 'Single photo download', value: true },
      { name: 'Full gallery ZIP download', value: true },
      { name: 'Private delivery', value: false },
      { name: 'Photographer upload link', value: false },
      { name: 'Analytics', value: false },
      { name: 'Professional workspace', value: false },
      { name: 'Storage duration', value: '12 months' },
    ],
  },
  {
    id: 'wedding-pro',
    name: 'Wedding Pro',
    badge: null,
    priceKey: 'weddingPro',
    interval: '/ event',
    target: 'Couples & wedding hosts',
    description: 'Everything in Pro Event, with wedding-specific QR assets, longer access, and a premium experience designed for your big day.',
    cta: { label: 'Create your wedding room', href: '/dashboard/login', variant: 'outline' },
    benefits: ['weddingProBenefit1', 'weddingProBenefit2', 'weddingProBenefit3', 'weddingProBenefit4'],
    storageKey: 'weddingProBenefit5',
    features: [
      { name: 'Active events', value: '1 premium' },
      { name: 'Guest upload', value: true },
      { name: 'Video uploads', value: true },
      { name: 'QR / public event link', value: true },
      { name: 'SnapRooms branding', value: 'Removed' },
      { name: 'Single photo download', value: true },
      { name: 'Full gallery ZIP download', value: true },
      { name: 'Private delivery', value: true },
      { name: 'Photographer upload link', value: true },
      { name: 'Analytics', value: false },
      { name: 'Professional workspace', value: false },
      { name: 'Storage duration', value: '24 months' },
    ],
  },
]

const recurringTiers = [
  {
    id: 'professional',
    name: 'Professional',
    badge: null,
    priceKey: 'professionalMonthly',
    interval: '/ month',
    annualPriceKey: 'professionalAnnual',
    annualInterval: '/ year',
    annualBadgeKey: 'save48',
    target: 'Photographers, planners, venues',
    description: 'Run multiple events for multiple clients. Commercial use included. Built for professionals who rely on SnapRooms every week.',
    cta: { label: 'Start Professional', href: '/dashboard/login', variant: 'outline' },
    benefits: ['professionalBenefit1', 'professionalBenefit2', 'professionalBenefit3', 'professionalBenefit4', 'videoUploadsBenefit'],
    storageKey: 'professionalBenefit5',
    features: [
      { name: 'Active events', value: 'Multiple' },
      { name: 'Guest upload', value: true },
      { name: 'Video uploads', value: true },
      { name: 'QR / public event link', value: true },
      { name: 'SnapRooms branding', value: 'Removed' },
      { name: 'Single photo download', value: true },
      { name: 'Full gallery ZIP download', value: true },
      { name: 'Private delivery', value: true },
      { name: 'Photographer upload link', value: true },
      { name: 'Analytics', value: true },
      { name: 'Professional workspace', value: true },
      { name: 'Storage duration', value: 'While active' },
    ],
  },
  {
    id: 'business',
    name: 'Business',
    badge: 'Custom',
    price: 'Custom',
    interval: null,
    target: 'Agencies, corporate teams, enterprise',
    description: 'Tailored volume pricing, custom commercial terms, and dedicated support for larger event operations.',
    cta: { label: 'Contact sales', href: 'mailto:hello@snaprooms.app', variant: 'outline' },
    benefits: [],
    storageKey: null,
    features: [
      { name: 'Active events', value: 'Unlimited' },
      { name: 'Guest upload', value: true },
      { name: 'Video uploads', value: true },
      { name: 'QR / public event link', value: true },
      { name: 'SnapRooms branding', value: 'Removed' },
      { name: 'Single photo download', value: true },
      { name: 'Full gallery ZIP download', value: true },
      { name: 'Private delivery', value: true },
      { name: 'Photographer upload link', value: true },
      { name: 'Analytics', value: true },
      { name: 'Professional workspace', value: true },
      { name: 'Storage duration', value: 'Custom' },
    ],
  },
]

const allTiers = [...eventTiers, ...recurringTiers]

function getFaqs(t) {
  return [
    { q: t.pricingFaq1Question, a: t.pricingFaq1Answer },
    { q: t.pricingFaq2Question, a: t.pricingFaq2Answer },
    { q: t.pricingFaq3Question, a: t.pricingFaq3Answer },
    { q: t.pricingFaq4Question, a: t.pricingFaq4Answer },
    { q: t.pricingFaq5Question, a: t.pricingFaq5Answer },
    { q: t.pricingFaq11Question, a: t.pricingFaq11Answer },
    { q: t.pricingFaq6Question, a: t.pricingFaq6Answer },
    { q: t.pricingFaq10Question, a: t.pricingFaq10Answer },
    { q: t.pricingFaq7Question, a: t.pricingFaq7Answer },
    { q: t.pricingFaq8Question, a: t.pricingFaq8Answer },
    { q: t.pricingFaq9Question, a: t.pricingFaq9Answer },
  ]
}

function FeatureValue({ value }) {
  const t = useTranslations('pricing')
  if (value === true) {
    return <Check className="h-4 w-4 text-primary mx-auto" />
  }
  if (value === false) {
    return <Minus className="h-4 w-4 text-muted-foreground/40 mx-auto" />
  }
  return <span className="text-sm text-muted-foreground">{translateFeatureValue(t, value)}</span>
}

function translateTierName(t, tier) {
  switch (tier.id) {
    case 'free': return t.freeTierName
    case 'pro-event': return t.proEvent
    case 'wedding-pro': return t.weddingPro
    case 'professional': return t.professional
    case 'business': return t.business
    default: return tier.name
  }
}

function translateTierTarget(t, tier) {
  switch (tier.id) {
    case 'free': return t.freeTierAudience
    case 'pro-event': return t.proEventAudience
    case 'wedding-pro': return t.weddingProAudience
    case 'professional': return t.professionalAudience
    case 'business': return t.businessAudience
    default: return tier.target
  }
}

function translateTierDescription(t, tier) {
  switch (tier.id) {
    case 'free': return t.freeTierDesc
    case 'pro-event': return t.proEventDesc
    case 'wedding-pro': return t.weddingProDesc
    case 'professional': return t.professionalDesc
    case 'business': return t.businessDesc
    default: return tier.description
  }
}

function translateInterval(t, interval) {
  if (interval === '/ event') return t.perEvent
  if (interval === '/ month') return t.perMonth
  return interval
}

function translateFeatureName(t, name) {
  const map = {
    'Active events': t.activeRooms,
    'Guest upload': t.guestUploads,
    'Video uploads': t.videoUploads,
    'QR / public event link': t.qrPublicEventLink,
    'SnapRooms branding': t.snaproomsBranding,
    'Single photo download': t.singlePhotoDownload,
    'Full gallery ZIP download': t.fullGalleryDownloads,
    'Private delivery': t.privateDelivery,
    'Photographer upload link': t.photographerUploadLink,
    'Analytics': t.analytics,
    'Professional workspace': t.professionalWorkspace,
    'Storage duration': t.storageDuration,
    'Best for': t.bestFor,
  }
  return map[name] || name
}

// List prices come from lib/currency.js in the visitor's currency; Business
// has no list price.
function tierPrice(t, price, tier, annual = false) {
  if (annual && tier.annualPriceKey) return price(tier.annualPriceKey)
  if (tier.priceKey) return price(tier.priceKey)
  return tier.price === 'Custom' ? t.businessPrice : tier.price
}

// Codes only apply to Wedding Pro (the Stripe coupon is restricted to that
// product and checkout only accepts codes there), so only its card shows
// the discounted price.
function promoPrice(tier, promo, currency, locale) {
  if (!promo?.percentOff || tier.id !== 'wedding-pro') return null
  const amount = Math.round(PRICE_AMOUNTS[tier.priceKey] * (100 - promo.percentOff)) / 100
  return formatAmount(amount, currency, locale)
}

function translateFeatureValue(t, value) {
  if (value === 'Multiple') return t.multiple
  if (value === 'Dedicated') return t.dedicated
  if (value === '90 days') return t.ninetyDays
  if (value === '12 months') return t.twelveMonths
  if (value === '24 months') return t.twentyFourMonths
  if (value === 'While active') return t.whileSubscriptionActive
  if (value === 'On downloads') return t.brandingOnDownloads
  if (value === 'Removed') return t.brandingRemovedValue
  if (value === 'Custom') return t.businessPrice
  return value
}

function TierCard({ tier, index, delayOffset = 0, isHighlighted = false, billingInterval = null, promo = null }) {
  const t = useTranslations('pricing')
  const { price, currency } = useCurrency()
  const locale = useLocale()
  const [isAnnual, setIsAnnual] = useState(tier.id === 'professional' && billingInterval === 'annual')

  const displayName = translateTierName(t, tier)
  const displayTarget = translateTierTarget(t, tier)
  const displayDescription = translateTierDescription(t, tier)
  const isProfessional = tier.id === 'professional'
  const displayPrice = tierPrice(t, price, tier, isProfessional && isAnnual)
  const discountedPrice = promoPrice(tier, promo, currency, locale)
  const displayInterval = isProfessional && isAnnual ? t.perYear : translateInterval(t, tier.interval)
  const displayBadge = isProfessional && isAnnual
    ? t[tier.annualBadgeKey]
    : tier.badge === 'Most popular'
      ? t.mostPopular
      : tier.badge === 'Custom'
        ? t.businessPrice
        : tier.badge

  const isPopular = tier.badge === 'Most popular'

  return (
    <div
      data-tier-id={tier.id}
      className={`reveal relative flex flex-col rounded-2xl border bg-surface p-6 sm:p-8 ${
        isHighlighted
          ? 'ring-2 ring-primary border-primary/40'
          : isPopular
            ? 'border-primary/30'
            : 'border-border'
      }`}
      style={{ transitionDelay: `${(index + delayOffset) * 60}ms` }}
    >
      {displayBadge && (
        <div className="absolute -top-3 left-5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
              isPopular || isAnnual
                ? 'bg-primary text-black'
                : 'border border-border bg-surface text-muted-foreground'
            }`}
          >
            {(isPopular || isAnnual) && <Sparkles className="h-3 w-3" />}
            {displayBadge}
          </span>
        </div>
      )}

      <div className="mt-2">
        <span className="font-mono text-[0.65rem] font-medium uppercase tracking-[0.1em] text-muted-foreground">
          {displayTarget}
        </span>
        <h3 className="mt-2 font-display text-lg font-bold text-foreground">{displayName}</h3>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        {discountedPrice ? (
          <>
            <span className="font-display text-xl font-semibold text-muted-foreground line-through" data-testid="promo-original-price">{displayPrice}</span>
            <span className="font-display text-3xl font-bold text-foreground" data-testid="promo-discounted-price">{discountedPrice}</span>
          </>
        ) : (
          <span className="font-display text-3xl font-bold text-foreground">{displayPrice}</span>
        )}
        {displayInterval && <span className="text-sm text-muted-foreground">{displayInterval}</span>}
      </div>

      {discountedPrice && (
        <span className="mt-2 inline-flex items-center gap-1.5 self-start rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-black" data-testid="promo-card-badge">
          <Tag className="h-3.5 w-3.5" aria-hidden="true" />
          {t.promoCardBadge.replace('{percent}', String(promo.percentOff)).replace('{code}', promo.code)}
        </span>
      )}

      {tier.secondaryPrice && !isAnnual && (
        <p className="mt-1 text-xs text-muted-foreground">
          {t.or} <span className="text-foreground">{tier.secondaryPrice}</span> ({t.save17})
        </p>
      )}

      {isProfessional && (
        <div className="mt-3 inline-flex self-start rounded-full border border-border bg-surface p-1">
          <button
            type="button"
            onClick={() => setIsAnnual(false)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              !isAnnual ? 'bg-primary text-black' : 'text-muted-foreground hover:text-foreground'
            }`}
            aria-pressed={!isAnnual}
          >
            {t.monthly}
          </button>
          <button
            type="button"
            onClick={() => setIsAnnual(true)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              isAnnual ? 'bg-primary text-black' : 'text-muted-foreground hover:text-foreground'
            }`}
            aria-pressed={isAnnual}
          >
            {t.yearly}
          </button>
        </div>
      )}

      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{displayDescription}</p>

      <div className="mt-5">
        <AuthAwarePricingCta
          intent={tier.id}
          variant={tier.cta.variant === 'primary' ? 'primary' : 'outline'}
          size="default"
          className="w-full"
          showHelper
          billingInterval={isProfessional && isAnnual ? 'annual' : 'monthly'}
        />
      </div>

      {tier.benefits.length > 0 && (
        <ul className="mt-6 space-y-2.5">
          {tier.benefits.map((b) => (
            <li key={b} className="flex items-start gap-2.5 text-sm">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span className="text-muted-foreground">{t[b]}</span>
            </li>
          ))}
        </ul>
      )}

      {tier.storageKey && (
        <div className={tier.benefits.length > 0 ? 'mt-5' : 'mt-auto pt-5'}>
          <div className="flex items-center gap-2 border-t border-border pt-4 text-sm text-muted-foreground">
            <Clock className="h-4 w-4 shrink-0 text-primary" />
            <span>{t[tier.storageKey]}</span>
          </div>
        </div>
      )}

      <Accordion type="single" collapsible className={tier.storageKey ? 'mt-2' : 'mt-auto pt-5'}>
        <AccordionItem value="features" className="border-0">
          <AccordionTrigger className="justify-start gap-1.5 py-0 text-xs font-semibold text-accent-dark hover:no-underline [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:text-accent-dark">
            {t.viewAllFeatures}
          </AccordionTrigger>
          <AccordionContent className="pb-0">
            <ul className="mt-3 space-y-2 border-t border-border pt-3">
              {tier.features.map((f) => (
                <li key={f.name} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-muted-foreground">{translateFeatureName(t, f.name)}</span>
                  {f.value === true ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                  ) : f.value === false ? (
                    <Minus className="h-3.5 w-3.5 shrink-0 text-muted-foreground/40" />
                  ) : (
                    <span className="text-right text-muted-foreground">{translateFeatureValue(t, f.value)}</span>
                  )}
                </li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}

export function PricingPage({ fromDashboard, highlightPlan, eventSlug, billingInterval = null, promo = null }) {
  const t = useTranslations('pricing')
  const { price, currency } = useCurrency()
  const tCommon = useTranslations('common')
  const tLanding = useTranslations('landing')
  const tMeta = useTranslations('meta')
  const locale = useLocale()

  useScrollReveal()

  const faqs = getFaqs(t)

  useEffect(() => {
    trackPageView('landing', { variant: 'pricing' })
    trackEvent(EVENT_LANDING_VIEW, { variant: 'pricing' })
  }, [])

  const isProfessionalHighlight = recurringTiers.some((tier) => tier.id === highlightPlan)
  const defaultSegment = isProfessionalHighlight ? 'professional' : 'event'

  // Bring the highlighted tier card into view if a plan is specified via
  // query params (e.g. returning from the dashboard or an upgrade prompt).
  // The correct tab is already selected via defaultSegment above, so this
  // only needs to scroll within it.
  useEffect(() => {
    if (!highlightPlan) return
    const card = document.querySelector(`[data-tier-id="${highlightPlan}"]`)
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [highlightPlan])

  return (
    <div className="editorial-page relative min-h-screen bg-background font-body text-foreground">
      <div className="noise-overlay" aria-hidden="true" />
      <MarketingNav ctaAction="link" />

      {fromDashboard && (
        <div id="main-content" className="container px-4 pt-6">
          <Button variant="outline" size="sm" asChild className="border-border bg-surface text-foreground hover:bg-elevated focus-visible:ring-2 focus-visible:ring-accent-dark">
            <a href="/dashboard">
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
              {tMeta.backToDashboard}
            </a>
          </Button>
        </div>
      )}

      {/* Hero */}
      <section className="relative overflow-hidden pt-24 pb-16 sm:pt-32 sm:pb-24">
        <div className="absolute inset-0 bg-grid opacity-[0.06]" aria-hidden="true" />
        <div
          className="absolute inset-0"
          style={{ background: 'radial-gradient(ellipse at 50% 0%, hsl(var(--primary) / 0.06) 0%, transparent 55%)' }}
          aria-hidden="true"
        />

        <div className="container relative px-4">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-block font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {t.title}
            </span>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-[-0.03em] text-foreground sm:text-4xl">
              {t.heroTitle1}{' '}
              <span className="text-accent-dark">{t.heroTitle2}</span>
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {t.heroSubtitle}
            </p>
            {promo && (
              <div
                role="status"
                data-testid="promo-banner"
                className="mx-auto mt-6 flex max-w-xl items-start gap-3 rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3 text-left"
              >
                <Tag className="mt-0.5 h-4 w-4 shrink-0 text-accent-dark" aria-hidden="true" />
                <p className="text-sm text-foreground">
                  <span className="font-semibold">{t.promoBannerTitle.replace('{percent}', String(promo.percentOff))}</span>{' '}
                  <span className="text-muted-foreground">{t.promoBannerBody.replace('{code}', promo.code)}</span>
                </p>
              </div>
            )}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1">
                <Calendar className="h-3.5 w-3.5 text-primary" />
                {t.forOneEvent}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1">
                <Briefcase className="h-3.5 w-3.5 text-primary" />
                {t.forManyEvents}
              </span>
            </div>
            <div className="mt-8">
              <TrustStrip
                items={[
                  { icon: Sparkles, text: tLanding.instantGallery },
                  { icon: Users, text: tLanding.unlimitedGuests },
                  { icon: Heart, text: tLanding.freeForever },
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Segmented plan picker */}
      <section className="relative pb-16 sm:pb-24">
        <div className="container px-4">
          <div className="mx-auto max-w-5xl">
            <Tabs defaultValue={defaultSegment}>
              <div className="reveal flex flex-col items-center text-center">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {t.pricingSegmentQuestion}
                </span>
                <TabsList className="mt-4 h-auto max-w-full rounded-full border border-border bg-surface p-1">
                  <TabsTrigger
                    value="event"
                    className="rounded-full px-3 py-2 text-sm font-medium data-[state=active]:bg-primary data-[state=active]:text-black data-[state=active]:shadow-none sm:px-4"
                  >
                    <Calendar className="mr-1.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {t.pricingSegmentEvent}
                  </TabsTrigger>
                  <TabsTrigger
                    value="professional"
                    className="rounded-full px-3 py-2 text-sm font-medium data-[state=active]:bg-primary data-[state=active]:text-black data-[state=active]:shadow-none sm:px-4"
                  >
                    <Briefcase className="mr-1.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="sm:hidden">{t.professional}</span>
                    <span className="hidden sm:inline">{t.pricingSegmentProfessional}</span>
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent
                value="event"
                forceMount
                data-pricing-section="event"
                className="mt-10 data-[state=inactive]:hidden"
              >
                <div className="reveal flex items-center gap-3 mb-8">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary border border-border text-primary">
                    <Calendar className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-semibold text-foreground">{t.payPerEvent}</h2>
                    <p className="text-xs text-muted-foreground">{t.payPerEventSubtitle}</p>
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {eventTiers.map((tier, i) => (
                    <TierCard key={tier.id} tier={tier} index={i} isHighlighted={tier.id === highlightPlan} promo={promo} />
                  ))}
                </div>
              </TabsContent>

              <TabsContent
                value="professional"
                forceMount
                data-pricing-section="recurring"
                className="mt-10 data-[state=inactive]:hidden"
              >
                <div className="reveal flex items-center gap-3 mb-8">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary border border-border text-primary">
                    <Briefcase className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-semibold text-foreground">{t.payMonthly}</h2>
                    <p className="text-xs text-muted-foreground">{t.payMonthlySubtitle}</p>
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {recurringTiers.map((tier, i) => (
                    <TierCard
                      key={tier.id}
                      tier={tier}
                      index={i}
                      delayOffset={eventTiers.length}
                      isHighlighted={tier.id === highlightPlan}
                      billingInterval={tier.id === 'professional' ? billingInterval : null}
                    />
                  ))}
                  {/* Spacer for alignment on desktop */}
                  <div className="hidden lg:block" />
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </section>

      {/* Which plan is right for you? */}
      <section className="relative border-t border-border bg-surface py-16 sm:py-24">
        <div className="container px-4">
          <div className="mx-auto max-w-3xl reveal text-center">
            <SectionHeader
              title={t.whichPlanTitle}
              description={t.whichPlanSubtitle}
            />
          </div>

          <div className="mx-auto mt-10 grid max-w-4xl gap-4 sm:grid-cols-2">
            {[
              { title: t.useCaseSmallPartyTitle, plan: t.useCaseSmallPartyPlan, copy: t.useCaseSmallPartyCopy, icon: PartyPopper, href: localizedPath(locale, '/birthday-photo-sharing') },
              { title: t.useCaseWeddingTitle, plan: t.useCaseWeddingPlan, copy: t.useCaseWeddingCopy, icon: Heart, href: localizedPath(locale, '/wedding-photo-sharing') },
              { title: t.useCasePhotographerTitle, plan: t.useCasePhotographerPlan, copy: t.useCasePhotographerCopy, icon: Camera, href: localizedPath(locale, '/for-wedding-photographers') },
              { title: t.useCaseCorporateTitle, plan: t.useCaseCorporatePlan, copy: t.useCaseCorporateCopy, icon: Building2, href: localizedPath(locale, '/corporate-event-photo-sharing') },
            ].map((item, i) => (
              <a
                key={i}
                href={item.href}
                className="reveal group rounded-xl border border-border bg-surface p-5 transition-all duration-200 hover:-translate-y-px hover:border-[hsl(var(--border-visible))] hover:shadow-elevated sm:p-6"
                style={{ transitionDelay: `${i * 60}ms` }}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary border border-border text-primary">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-semibold text-foreground">{item.title}</h3>
                    <p className="text-xs font-medium text-accent-dark">{item.plan}</p>
                  </div>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">{item.copy}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-foreground">
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Comparison Table */}
      <section className="relative border-t border-border py-16 sm:py-24">
        <div className="container px-4">
          <div className="mx-auto max-w-3xl reveal">
            <SectionHeader
              title={t.comparePlans}
              description={t.compareDesc}
            />
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block mx-auto mt-12 max-w-5xl reveal overflow-x-auto">
            <div className="min-w-[800px] overflow-hidden rounded-xl border border-border bg-surface">
              <div className="grid grid-cols-[1.75fr_1fr_1fr_1fr_1fr_1fr] gap-4 border-b border-border bg-surface px-5 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <span>{t.feature}</span>
                <span className="text-center">{t.free}</span>
                <span className="text-center text-foreground font-semibold">{t.proEvent}</span>
                <span className="text-center">{t.weddingPro}</span>
                <span className="text-center">{t.professional}</span>
                <span className="text-center">{t.business}</span>
              </div>
              {allTiers[0].features.map((f) => (
                <div
                  key={f.name}
                  className="grid grid-cols-[1.75fr_1fr_1fr_1fr_1fr_1fr] gap-4 px-5 py-3 text-sm border-b border-border last:border-0 even:bg-surface"
                >
                  <span className="text-muted-foreground">{translateFeatureName(t, f.name)}</span>
                  {allTiers.map((tier) => {
                    const feature = tier.features.find((tf) => tf.name === f.name)
                    return (
                      <div key={tier.id} className="text-center">
                        <FeatureValue value={feature?.value} />
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Mobile Comparison — compact accordion, one collapsed item per plan */}
          <div className="md:hidden mx-auto mt-10 max-w-md">
            <Accordion type="single" collapsible defaultValue={highlightPlan || undefined} className="space-y-3">
              {allTiers.map((tier) => (
                <AccordionItem
                  key={tier.id}
                  value={tier.id}
                  className={`reveal rounded-xl border bg-surface px-5 ${
                    tier.id === highlightPlan ? 'ring-2 ring-primary border-primary/40' : 'border-border'
                  }`}
                >
                  <AccordionTrigger className="py-4 hover:no-underline">
                    <span className="flex flex-1 items-center justify-between pr-3">
                      <span className="font-display text-base font-bold text-foreground">{translateTierName(t, tier)}</span>
                      <span className="text-right">
                        {promoPrice(tier, promo, currency, locale) ? (
                          <>
                            <span className="mr-1.5 text-sm text-muted-foreground line-through">{tierPrice(t, price, tier)}</span>
                            <span className="font-display text-lg font-bold text-foreground">{promoPrice(tier, promo, currency, locale)}</span>
                          </>
                        ) : (
                          <span className="font-display text-lg font-bold text-foreground">{tierPrice(t, price, tier)}</span>
                        )}
                        {tier.interval && (
                          <span className="block text-xs font-normal text-muted-foreground">{translateInterval(t, tier.interval)}</span>
                        )}
                      </span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <ul className="space-y-2.5 border-t border-border pt-4">
                      {tier.features.map((f) => (
                        <li key={f.name} className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">{translateFeatureName(t, f.name)}</span>
                          {f.value === true ? (
                            <Check className="h-4 w-4 text-primary" />
                          ) : f.value === false ? (
                            <Minus className="h-4 w-4 text-muted-foreground/40" />
                          ) : (
                            <span className="text-sm text-muted-foreground">{translateFeatureValue(t, f.value)}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </div>
      </section>

      {/* Soft Social Proof */}
      <section className="relative border-t border-border bg-surface py-16 sm:py-24">
        <div className="container px-4">
          <div className="mx-auto max-w-5xl reveal">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: Zap, text: t.softProofLine1 },
                { icon: Users, text: t.softProofLine2 },
                { icon: QrCode, text: t.softProofLine3 },
                { icon: Briefcase, text: t.softProofLine4 },
              ].map((item, i) => (
                <div
                  key={i}
                  className="reveal flex flex-col items-center text-center rounded-xl border border-border bg-surface p-5"
                  style={{ transitionDelay: `${i * 60}ms` }}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Guest Access Clarification */}
      <section className="relative py-16 sm:py-24">
        <div className="container px-4">
          <div className="mx-auto max-w-3xl reveal rounded-2xl border border-primary/20 bg-primary/5 p-8 sm:p-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 border border-primary/20 text-primary mx-auto">
              <Users className="h-6 w-6" />
            </div>
            <h2 className="mt-5 font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {t.guestsAlwaysFree}
            </h2>
            <p className="mt-3 text-muted-foreground">
              {t.noHiddenFees} {t.noSurprises} {t.onlyPriceYouPay}
            </p>
          </div>
        </div>
      </section>

      {/* Professional CTA Band */}
      <section className="relative border-t border-border bg-surface py-16 sm:py-24">
        <div className="container px-4">
          <div className="mx-auto max-w-3xl reveal surface-elevated rounded-2xl p-8 sm:p-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 border border-primary/20 text-primary mx-auto">
              <Briefcase className="h-6 w-6" />
            </div>
            <h2 className="mt-5 font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {t.runningProfessionally}
            </h2>
            <p className="mt-3 text-muted-foreground">
              {t.proCtaDesc}
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button asChild className="cta-primary">
                <a href={localizedPath(locale, '/for-wedding-photographers')}>
                  {t.forPhotographers}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </a>
              </Button>
              <Button variant="outline" className="border-border bg-transparent hover:bg-surface" asChild>
                <a href={localizedPath(locale, '/for-event-planners')}>{t.forPlanners}</a>
              </Button>
              <Button variant="outline" className="border-border bg-transparent hover:bg-surface" asChild>
                <a href={localizedPath(locale, '/commercial-license')}>{t.commercialLicense}</a>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="relative border-t border-border py-16 sm:py-24">
        <div className="container px-4">
          <div className="mx-auto max-w-3xl">
            <div className="text-center reveal">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface border border-border text-primary mx-auto">
                <HelpCircle className="h-6 w-6" />
              </div>
              <h2 className="mt-5 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {t.faqTitle}
              </h2>
            </div>

            <div className="mt-10 space-y-4">
              {faqs.map((faq, i) => (
                <div
                  key={i}
                  className="reveal rounded-xl border border-border bg-surface p-5 sm:p-6"
                  style={{ transitionDelay: `${i * 60}ms` }}
                >
                  <h3 className="font-display text-sm font-semibold text-foreground">{faq.q}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{faq.a}</p>
                </div>
              ))}
            </div>
            <ArticleLink locale={locale} topic="wedshoots-comparison" className="mt-8" />
          </div>
        </div>
      </section>

      {/* Vault Future Note */}
      <section className="relative pb-8 sm:pb-12">
        <div className="container px-4">
          <div className="mx-auto max-w-3xl reveal rounded-xl border border-dashed border-border bg-surface p-5 text-center">
            <p className="text-sm text-muted-foreground">{t.vaultFutureNote}</p>
          </div>
        </div>
      </section>

      {/* Extra Event Note */}
      <section className="relative pb-8 sm:pb-12">
        <div className="container px-4">
          <div className="mx-auto max-w-3xl reveal rounded-xl border border-dashed border-border bg-surface p-5 text-center">
            <p className="text-sm text-muted-foreground">{t.pricingExtraEventNote}</p>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative pb-16 sm:pb-24">
        <div className="container px-4">
          <div className="mx-auto max-w-2xl reveal surface-elevated rounded-2xl p-8 sm:p-10 text-center">
            <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t.readyToCollect}
            </h2>
            <p className="mt-3 text-muted-foreground">
              {t.createFirstRoomCta}
            </p>
            <AuthAwareFinalCta />
          </div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  )
}
