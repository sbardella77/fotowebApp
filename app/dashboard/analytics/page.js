'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  BarChart3,
  AlertCircle,
  Camera,
  ImagePlus,
  FolderOpen,
  BarChart4,
  QrCode,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslations } from '@/components/i18n-provider'
import { safeFetchJson } from '@/lib/dashboard-data-helpers'
import {
  classifyOwnerApiFailure,
  createOwnerSessionExpiryGate,
  OWNER_SESSION_EXPIRED_QUERY_PARAM,
} from '@/lib/client/owner-session-expiry'

function KpiCard({ icon: Icon, label, value, sub }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5 shadow-subtle">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-4 w-4" />
        <span className="text-xs font-medium uppercase tracking-wider">{label}</span>
      </div>
      <p className="mt-2 font-display text-2xl font-bold text-foreground">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  )
}

function EmptyState({ title, description }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-secondary py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-accent-dark">
        <AlertCircle className="h-6 w-6" />
      </div>
      <p className="mt-3 text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 max-w-xs text-xs font-light text-muted-foreground">{description}</p>
    </div>
  )
}

export default function AnalyticsPage() {
  const router = useRouter()
  const t = useTranslations('dashboard')
  const [auth, setAuth] = useState({ loading: true, ok: false })
  const [overview, setOverview] = useState(null)
  const [overviewLoading, setOverviewLoading] = useState(true)

  // Analytics owns its own session-expiry gate — it does not share
  // page.js's dashboard-level gate/authState/message. One stable instance
  // per mounted Analytics page, same lazy-useRef pattern as the dashboard.
  const sessionExpiryGateRef = useRef(null)
  if (!sessionExpiryGateRef.current) {
    sessionExpiryGateRef.current = createOwnerSessionExpiryGate()
  }

  // Verification primitive only — never itself routed through the gate.
  const checkOwnerSessionStillValid = useCallback(async () => {
    const response = await fetch('/api/owner/session', { cache: 'no-store' })
    const { payload } = await safeFetchJson(response, { fallback: { authenticated: false } })
    return Boolean(payload.authenticated)
  }, [])

  // Mid-session expiry inside Analytics has no inline login form to fall
  // back to (unlike the main dashboard) — send the owner back to /dashboard
  // with a one-shot marker so the existing localized dashboard.sessionExpired
  // message is shown there. useRouter()'s router identity is stable across
  // renders, so this callback (and everything that depends on it) stays
  // referentially stable too.
  const handleOwnerSessionExpired = useCallback(() => {
    router.replace(`/dashboard?${OWNER_SESSION_EXPIRED_QUERY_PARAM}=1`, { scroll: false })
  }, [router])

  const consumeOwnerSessionFailure = useCallback(async (status) => {
    if (classifyOwnerApiFailure(status) !== 'SESSION_EXPIRED') return false
    await sessionExpiryGateRef.current.handleCandidate401(checkOwnerSessionStillValid, handleOwnerSessionExpired)
    return true
  }, [checkOwnerSessionStillValid, handleOwnerSessionExpired])

  // Initial auth gate: unauthenticated access to /dashboard/analytics stays
  // a plain redirect to /dashboard, with NO sessionExpired marker — this is
  // "never had a session" (or a page load before any Owner action), not a
  // genuine mid-session expiry, and must stay distinct from it.
  useEffect(() => {
    fetch('/api/owner/session', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.authenticated) setAuth({ loading: false, ok: true })
        else router.push('/dashboard')
      })
      .catch(() => router.push('/dashboard'))
  }, [router])

  // Gated on auth.ok — never fires while the initial session check is still
  // loading, and never fires at all if that check comes back unauthenticated
  // (the effect above is already redirecting away in that case). This is
  // what prevents a direct unauthenticated visit from ever producing an
  // Owner 401 here that could be mistaken for a mid-session expiry.
  useEffect(() => {
    if (!auth.ok) return
    const run = async () => {
      setOverviewLoading(true)
      try {
        const response = await fetch('/api/owner/analytics/overview', { cache: 'no-store' })
        if (await consumeOwnerSessionFailure(response.status)) return
        const d = response.ok ? await response.json() : null
        setOverview(d)
      } catch {
        setOverview(null)
      } finally {
        setOverviewLoading(false)
      }
    }
    run()
  }, [auth.ok, consumeOwnerSessionFailure])

  if (auth.loading || overviewLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background font-body text-foreground">
      {/* Top bar */}
      <header className="border-b border-border bg-background/70 backdrop-blur-xl">
        <div className="container flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" className="h-9 w-9 p-0 text-muted-foreground hover:text-foreground" onClick={() => router.push('/dashboard')}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-accent-dark" />
              <h1 className="font-display text-base font-bold tracking-tight text-foreground">
                {t.eventInsightsTitle || 'Event Insights'}
              </h1>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-5xl px-4 py-8">
        <p className="text-sm font-light text-muted-foreground">
          {t.eventInsightsSubtitle || 'Track how your events are growing.'}
        </p>

        {/* Customers see their own event insights. The upsell-prompt
            metrics are internal and are not shown in the customer dashboard. */}
        <LiteAnalyticsContent overview={overview} t={t} router={router} />
      </main>
    </div>
  )
}

function LiteAnalyticsContent({ overview, t, router }) {
  const eventsCount = overview?.eventsCount || 0
  const totalPhotos = overview?.totalPhotos || 0
  // older API responses lack the field: fall back to the total
  const activeEventsCount = overview?.activeEventsCount ?? eventsCount
  const avgPhotos = eventsCount > 0 ? Math.round(totalPhotos / eventsCount) : 0

  if (eventsCount === 0) {
    return (
      <div className="mt-8">
        <EmptyState
          title={t.eventInsightsTitle || 'Event Insights'}
          description={t.createFirstEventInsights || 'Create your first event to start seeing insights.'}
        />
        <div className="mt-6 flex justify-center">
          <Button size="sm" className="cta-primary" onClick={() => router.push('/dashboard')}>
            {t.createRoom || 'Create event'}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mt-8 space-y-8">
      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={Camera} label={t.totalEvents || 'Total events'} value={eventsCount.toLocaleString()} />
        <KpiCard icon={ImagePlus} label={t.totalPhotosReceived || 'Photos received'} value={totalPhotos.toLocaleString()} />
        <KpiCard icon={FolderOpen} label={t.activeEvents || 'Active events'} value={activeEventsCount.toLocaleString()} />
        <KpiCard icon={BarChart4} label={t.avgPhotosPerEvent || 'Avg photos per event'} value={avgPhotos.toLocaleString()} />
      </div>

      {totalPhotos < 10 && (
        <div className="rounded-xl border border-border bg-surface p-5 shadow-subtle">
          <div className="flex items-start gap-3">
            <QrCode className="h-5 w-5 text-accent-dark shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-foreground">{t.shareQrForMorePhotos || 'Share your QR code to collect more guest photos.'}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t.shareToStart || 'Share the event link so guests can start adding photos.'}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

