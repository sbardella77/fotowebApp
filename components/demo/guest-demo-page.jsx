'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, Clock3, ImagePlus, Images, Loader2, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslations } from '@/components/i18n-provider'
import { SnapRoomsLogo } from '@/components/marketing/logo'
import { localizedPath } from '@/lib/i18n/config'
import { trackEvent } from '@/lib/analytics/track-client'
import {
  EVENT_DEMO_CTA_CLICKED,
  EVENT_DEMO_UPLOAD_SIMULATED,
  EVENT_DEMO_VIEWED,
} from '@/lib/analytics/events'
import {
  DEMO_MAX_FILES,
  DEMO_PROCESS_MS,
  DEMO_SEND_MS,
  DEMO_STATUS,
  demoGalleryCounts,
  demoMediaKind,
  nextDemoStatus,
  selectDemoFiles,
} from '@/lib/demo-upload-sim'

const SAMPLE_PHOTOS = [
  '/marketing-placeholder/wedding-couple-thumb.jpg',
  '/marketing-placeholder/wedding-toast-thumb.jpg',
  '/marketing-placeholder/wedding-guests-thumb.jpg',
  '/marketing-placeholder/wedding-dancefloor-thumb.jpg',
  '/marketing-placeholder/wedding-detail-thumb.jpg',
  '/marketing-placeholder/wedding-group-thumb.jpg',
]

// A fixed date, formatted in UTC so server and client render the same text.
const DEMO_EVENT_DATE = new Date(Date.UTC(2026, 5, 13))

function formatEventDate(locale) {
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(DEMO_EVENT_DATE)
  } catch {
    return ''
  }
}

function StatusLine({ item, t }) {
  if (item.status === DEMO_STATUS.SENDING) {
    return (
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        {t.statusSending}
      </span>
    )
  }
  if (item.status === DEMO_STATUS.PROCESSING) {
    return (
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
        {t.statusProcessing}
      </span>
    )
  }
  return (
    <span className="flex items-center gap-1.5 text-success">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      {t.statusVisible}
    </span>
  )
}

/**
 * First frame of a local video as a JPEG data URL, drawn on a canvas. iOS
 * Safari does not paint a <video> frame until playback starts, so without
 * this the thumbnail stays grey. Everything happens in the browser; resolves
 * null when the frame cannot be read (unsupported codec, timeout).
 */
function captureVideoPoster(url, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const video = document.createElement('video')
    let done = false
    const finish = (value) => {
      if (done) return
      done = true
      clearTimeout(timer)
      video.pause()
      video.removeAttribute('src')
      video.load()
      resolve(value)
    }
    const timer = setTimeout(() => finish(null), timeoutMs)
    const draw = () => {
      if (done || video.readyState < 2 || !video.videoWidth) return
      try {
        const scale = Math.min(1, 320 / Math.max(video.videoWidth, video.videoHeight))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(video.videoWidth * scale)
        canvas.height = Math.round(video.videoHeight * scale)
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
        finish(canvas.toDataURL('image/jpeg', 0.75))
      } catch {
        finish(null)
      }
    }
    video.muted = true
    video.playsInline = true
    video.setAttribute('playsinline', '')
    video.preload = 'auto'
    video.addEventListener('loadedmetadata', () => {
      video.currentTime = Math.min(0.1, (video.duration || 1) / 2)
    })
    video.addEventListener('seeked', draw)
    video.addEventListener('loadeddata', draw)
    video.addEventListener('timeupdate', draw)
    video.addEventListener('error', () => finish(null))
    video.src = url
    video.load()
    // Muted inline playback is allowed on iOS and forces a frame to decode.
    video.play()?.catch?.(() => {})
  })
}

function DemoThumb({ item }) {
  const [broken, setBroken] = useState(false)
  if (broken) {
    return <div className="flex h-full w-full items-center justify-center bg-secondary"><Images className="h-5 w-5 text-muted-foreground" aria-hidden="true" /></div>
  }
  if (item.kind === 'video') {
    return (
      <>
        {item.poster ? (
          // eslint-disable-next-line @next/next/no-img-element -- frame captured locally from the picked video
          <img src={item.poster} alt="" className="h-full w-full object-cover" />
        ) : (
          // "#t=0.1" asks browsers that support it to paint the first frame.
          <video src={`${item.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" onError={() => setBroken(true)} />
        )}
        <span className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60">
          <Play className="h-3 w-3 fill-white text-white" aria-hidden="true" />
        </span>
      </>
    )
  }
  // eslint-disable-next-line @next/next/no-img-element -- object URL of a local file
  return <img src={item.url} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
}

/**
 * Guest demo: the room a guest sees after scanning the QR, with sample
 * photos and a simulated upload queue. Files the visitor picks are shown
 * from object URLs and never leave the device (see lib/demo-upload-sim.js).
 */
export function GuestDemoPage({ locale }) {
  const t = useTranslations('demo')
  const tLanding = useTranslations('landing')
  const [guestName, setGuestName] = useState('')
  const [items, setItems] = useState([])
  const [overLimit, setOverLimit] = useState(false)
  const inputRef = useRef(null)
  const galleryRef = useRef(null)
  const objectUrls = useRef([])
  const timers = useRef([])
  const nextId = useRef(0)

  useEffect(() => {
    trackEvent(EVENT_DEMO_VIEWED, { locale })
  }, [locale])

  useEffect(() => {
    const urls = objectUrls.current
    const pending = timers.current
    return () => {
      pending.forEach(clearTimeout)
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  const advance = useCallback((id) => {
    setItems((prev) => prev.map((item) => {
      if (item.id !== id) return item
      const status = nextDemoStatus(item)
      if (status === DEMO_STATUS.PROCESSING) {
        timers.current.push(setTimeout(() => advance(id), DEMO_PROCESS_MS))
      }
      return { ...item, status }
    }))
  }, [])

  const onFilesPicked = (event) => {
    const { accepted, overLimit: tooMany } = selectDemoFiles(event.target.files)
    event.target.value = ''
    setOverLimit(tooMany)
    if (accepted.length === 0) return
    const author = guestName.trim() || t.byYou
    const batch = accepted.map((file) => {
      const url = URL.createObjectURL(file)
      objectUrls.current.push(url)
      nextId.current += 1
      return { id: nextId.current, kind: demoMediaKind(file), url, author, status: DEMO_STATUS.SENDING }
    })
    setItems((prev) => [...batch, ...prev])
    batch.filter((item) => item.kind === 'video').forEach((item) => {
      captureVideoPoster(item.url).then((poster) => {
        if (!poster) return
        setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, poster } : entry)))
      })
    })
    batch.forEach((item, index) => {
      timers.current.push(setTimeout(() => advance(item.id), DEMO_SEND_MS + index * 300))
    })
    trackEvent(EVENT_DEMO_UPLOAD_SIMULATED, {
      locale,
      count: batch.length,
      videos: batch.filter((item) => item.kind === 'video').length,
      with_name: Boolean(guestName.trim()),
    })
  }

  const ctaClick = (location) => () => trackEvent(EVENT_DEMO_CTA_CLICKED, { locale, location })
  const counts = demoGalleryCounts(items, SAMPLE_PHOTOS.length)
  const hasVisibleUpload = items.some((item) => item.status === DEMO_STATUS.VISIBLE)
  const createHref = `${localizedPath(locale, '/')}#create`
  const eventDate = formatEventDate(locale)

  return (
    <div className="editorial-page min-h-screen bg-background font-body text-foreground">
      {/* Demo bar: the only place that is not part of the real guest room. */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3 px-4 py-3">
          <SnapRoomsLogo size="sm" href={localizedPath(locale, '/')} />
          <a
            href={createHref}
            onClick={ctaClick('demo_header')}
            className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-secondary"
          >
            {t.bannerCta}
          </a>
        </div>
        <p className="mx-auto max-w-md px-4 pb-3 text-xs text-muted-foreground">
          <span className="mr-1.5 rounded-full bg-[hsl(var(--accent))] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[hsl(0_0%_12%)]">
            {t.badge}
          </span>
          {t.banner}
        </p>
      </header>

      <main id="main-content" className="mx-auto max-w-md px-4 pb-16 pt-4">
        {/* Compact cover: the add button stays above the fold at 375 px. */}
        <section className="rounded-2xl border border-border bg-[#F7F4EC] px-5 py-5 text-[#21241E] dark:bg-card dark:text-foreground">
          <h1 className="font-serif text-3xl font-bold leading-tight tracking-tight">{tLanding.mockupEventWedding}</h1>
          {eventDate && <p className="mt-1 text-sm opacity-70">{eventDate}</p>}
          <p className="mt-3 text-base">{t.subtitle}</p>
        </section>

        <div className="mt-4 flex flex-col gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={onFilesPicked}
          />
          <Button
            size="lg"
            className="h-14 w-full gap-2 rounded-xl text-base font-semibold cta-primary"
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
            {t.addPhotos}
          </Button>
          <Button
            variant="ghost"
            className="h-12 w-full rounded-xl text-sm font-semibold"
            onClick={() => galleryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            {t.viewGallery}
          </Button>
        </div>

        <div className="mt-4">
          <label htmlFor="demo-guest-name" className="text-sm font-medium text-foreground">{t.nameLabel}</label>
          <Input
            id="demo-guest-name"
            value={guestName}
            onChange={(event) => setGuestName(event.target.value)}
            placeholder={t.namePlaceholder}
            autoComplete="off"
            maxLength={40}
            className="mt-1.5 h-12 rounded-xl border-border bg-card text-base"
          />
        </div>

        {overLimit && (
          <p className="mt-3 text-sm text-muted-foreground" role="status">
            {t.fileLimit.replace('{max}', String(DEMO_MAX_FILES))}
          </p>
        )}

        {items.length > 0 && (
          <section className="mt-6 rounded-2xl border border-border bg-card p-4" aria-labelledby="demo-queue-title">
            <h2 id="demo-queue-title" className="text-sm font-semibold">{t.queueTitle}</h2>
            <ul className="mt-3 space-y-2" aria-live="polite">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 text-sm">
                  <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-secondary">
                    <DemoThumb item={item} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{item.author}</p>
                    <StatusLine item={item} t={t} />
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">{t.localOnlyNote}</p>
          </section>
        )}

        {hasVisibleUpload && (
          <section className="mt-6 rounded-2xl border border-border bg-secondary p-5">
            <h2 className="font-display text-xl font-bold tracking-tight">{t.doneTitle}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t.doneBody}</p>
            <Button size="lg" className="mt-4 h-12 w-full gap-2 rounded-xl font-semibold cta-primary" asChild>
              <a href={createHref} onClick={ctaClick('demo_done')}>
                {t.doneCta}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
            <a
              href={localizedPath(locale, '/pricing')}
              onClick={ctaClick('demo_done_pricing')}
              className="mt-3 block text-center text-sm font-semibold underline underline-offset-2"
            >
              {t.doneSecondary}
            </a>
          </section>
        )}

        <section ref={galleryRef} className="mt-8 scroll-mt-4" aria-labelledby="demo-gallery-title">
          <h2 id="demo-gallery-title" className="font-mono text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {t.galleryTitle}
          </h2>
          <div className="mt-3 grid grid-cols-3 gap-1">
            {items.filter((item) => item.status === DEMO_STATUS.VISIBLE || item.status === DEMO_STATUS.PROCESSING).map((item) => (
              <div key={item.id} className="relative aspect-square overflow-hidden rounded-lg bg-secondary">
                <DemoThumb item={item} />
                {item.status === DEMO_STATUS.PROCESSING && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/45 px-1 text-center text-[11px] font-semibold text-white">
                    {t.statusProcessing}
                  </div>
                )}
              </div>
            ))}
            {SAMPLE_PHOTOS.map((src) => (
              <div key={src} className="relative aspect-square overflow-hidden rounded-lg bg-secondary">
                {/* eslint-disable-next-line @next/next/no-img-element -- small static sample thumbs */}
                <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-xl bg-secondary px-4 py-3 text-sm">
            <p className="font-semibold">{t.publishedCount.replace('{count}', String(counts.published))}</p>
            {counts.processing > 0 && (
              <p className="text-xs text-muted-foreground">{t.processingCount.replace('{count}', String(counts.processing))}</p>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
