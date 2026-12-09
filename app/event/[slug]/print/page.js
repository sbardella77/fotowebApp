'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { useParams } from 'next/navigation'
import { Download, Printer } from 'lucide-react'
import { useTranslations } from '@/components/i18n-provider'
import { withMediaCopy } from '@/lib/room-copy'
import { resolveEffectiveEventAccessState } from '@/lib/event-access'
import { markSetupStep } from '@/lib/owner-setup-checklist'
import {
  CARD_FORMATS,
  DEFAULT_CARD_FORMAT,
  cardPixelSize,
  qrCardFilename,
  resolveCardCopy,
  resolveCardFormat,
} from '@/lib/qr-card-kit'
import { renderQrCardPng } from '@/lib/qr-card-canvas'

// QR card kit: A4 poster, A5 sign, A6 table card, or four A6 cards on one
// A4 sheet — print it, or download a 300 dpi PNG for a print shop.
export default function PrintEventPage() {
  const params = useParams()
  const slug = params?.slug
  const roomCopy = useTranslations('room')
  const [event, setEvent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [format, setFormat] = useState(DEFAULT_CARD_FORMAT)
  const [pngBusy, setPngBusy] = useState(false)
  const [pngError, setPngError] = useState('')
  const exportQrRef = useRef(null)

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : ''
  const eventUrl = slug ? `${baseUrl}/event/${slug}` : ''

  useEffect(() => {
    if (!slug) return
    let cancelled = false
    ;(async () => {
      try {
        const response = await fetch(`/api/events/${slug}`, { cache: 'no-store' })
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error || 'not_found')
        if (!cancelled) setEvent(payload.event)
      } catch {
        if (!cancelled) setError('not_found')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [slug])

  const videosAllowed = Boolean(event) && !resolveEffectiveEventAccessState({
    billingTier: event.billingTier,
    originalDownloadUnlocked: event.originalDownloadUnlocked,
    ownerPlan: event.ownerPlan,
  }).isFree
  const t = useMemo(() => withMediaCopy(roomCopy, videosAllowed), [roomCopy, videosAllowed])
  const copy = resolveCardCopy(t, event?.eventType)
  const formatKey = resolveCardFormat(format)
  const spec = CARD_FORMATS[formatKey]

  const handlePrint = () => {
    markSetupStep(slug, 'qr')
    window.print()
  }

  const handleDownloadPng = async () => {
    const svg = exportQrRef.current?.querySelector('svg')
    if (!svg || !event) return
    setPngBusy(true)
    setPngError('')
    try {
      const { width, height } = cardPixelSize(formatKey)
      const blob = await renderQrCardPng({
        width,
        height,
        qrSvg: svg,
        text: {
          eventName: event.name,
          headline: copy.headline,
          instruction: copy.instruction,
          url: eventUrl.replace(/^https?:\/\//, ''),
          codeLabel: copy.codeLabel,
          code: event.slug,
          trustLine: copy.trustLine,
        },
      })
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = href
      link.download = qrCardFilename(event.name, formatKey)
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(href), 1000)
      markSetupStep(slug, 'qr')
    } catch {
      setPngError(t.downloadFailed || 'Download failed')
    } finally {
      setPngBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" role="status" aria-label={t.qrKitLoading} />
      </div>
    )
  }

  if (error || !event) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
        <div className="max-w-md text-center">
          <h1 className="mb-4 text-xl font-semibold text-gray-900">{t.qrKitNotFound}</h1>
          <a href="/" className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            {t.qrKitGoHome}
          </a>
        </div>
      </div>
    )
  }

  const card = <QrCard event={event} eventUrl={eventUrl} copy={copy} widthMm={spec.widthMm} />

  return (
    <div className="qr-kit min-h-screen bg-gray-50">
      {/* Controls — never printed */}
      <div className="border-b bg-white px-4 py-4 print:hidden">
        <div className="mx-auto max-w-4xl">
          <div className="flex items-center gap-2">
            <img src="/brand/snaprooms-qr-badge.svg" alt="" className="h-6 w-6" />
            <h1 className="font-semibold text-gray-900">{t.qrKitTitle}</h1>
          </div>
          <p className="mt-1 text-sm text-gray-600">{t.qrKitHint}</p>

          <fieldset className="mt-4">
            <legend className="sr-only">{t.qrKitFormat}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(CARD_FORMATS).map(([key, f]) => (
                <label
                  key={key}
                  className={`cursor-pointer rounded-lg border px-3 py-2 text-sm transition-colors ${
                    formatKey === key ? 'border-primary bg-primary/10 font-medium text-gray-900' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <input type="radio" name="qr-format" value={key} checked={formatKey === key} onChange={() => setFormat(key)} className="sr-only" />
                  {t[f.labelKey]}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={handlePrint} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              <Printer className="h-4 w-4" />
              {t.qrKitPrint}
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={pngBusy}
              className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {t.qrKitDownloadPng}
            </button>
          </div>
          {formatKey === 'a6x4' && <p className="mt-2 text-xs text-gray-500">{t.qrKitCutHint}</p>}
          {pngError && <p className="mt-2 text-xs text-red-600" role="alert">{pngError}</p>}
        </div>
      </div>

      {/* Preview = what gets printed */}
      <div className="overflow-x-auto p-4 sm:p-8 print:overflow-visible print:p-0">
        {formatKey === 'a6x4' ? (
          <div className="qr-sheet mx-auto grid grid-cols-2 bg-white shadow-lg print:shadow-none" style={{ width: '210mm', height: '297mm' }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="qr-cut overflow-hidden" style={{ width: `${spec.widthMm}mm`, height: `${spec.heightMm}mm` }}>
                {card}
              </div>
            ))}
          </div>
        ) : (
          <div className="qr-sheet mx-auto overflow-hidden bg-white shadow-lg print:shadow-none" style={{ width: `${spec.widthMm}mm`, height: `${spec.heightMm}mm` }}>
            {card}
          </div>
        )}
      </div>

      {/* Off-screen high-resolution QR used for the PNG export */}
      <div ref={exportQrRef} aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 0 }}>
        <QRCodeSVG value={eventUrl} size={1024} level="M" includeMargin bgColor="#ffffff" fgColor="#000000" />
      </div>

      <style jsx global>{`
        .qr-cut {
          outline: 1px dashed #c4c4c4;
          outline-offset: -0.5px;
        }
        @media print {
          @page {
            size: ${spec.page};
            margin: 0;
          }
          html,
          body {
            background: white !important;
          }
          .qr-kit {
            min-height: 0 !important;
            background: white !important;
          }
          .qr-sheet {
            margin: 0 !important;
            break-inside: avoid;
            page-break-inside: avoid;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </div>
  )
}

// One card, sized in em so it scales with the format (base = width / 40).
function QrCard({ event, eventUrl, copy, widthMm }) {
  const base = widthMm / 40
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center text-center text-gray-900"
      style={{ fontSize: `${base}mm`, padding: '2.6em', fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' }}
    >
      <div className="flex items-center" style={{ gap: '0.6em', marginBottom: '1.2em' }}>
        <img src="/brand/snaprooms-qr-badge.svg" alt="" style={{ width: '2.4em', height: '2.4em' }} />
        <span style={{ fontSize: '1.5em', fontWeight: 700 }}>SnapRooms</span>
      </div>
      <p style={{ fontSize: '2.55em', fontWeight: 700, lineHeight: 1.15, marginBottom: '0.25em', overflowWrap: 'anywhere' }}>{event.name}</p>
      <p style={{ fontSize: '1.75em', fontWeight: 600, lineHeight: 1.25, marginBottom: '1.1em' }}>{copy.headline}</p>
      <div style={{ border: '0.12em solid #e5e7eb', borderRadius: '1.2em', padding: '1em', marginBottom: '1.4em' }}>
        <QRCodeSVG value={eventUrl} level="M" includeMargin={false} bgColor="#ffffff" fgColor="#000000" style={{ width: '17em', height: '17em', display: 'block' }} />
      </div>
      <p style={{ fontSize: '1.65em', fontWeight: 500, lineHeight: 1.25 }}>{copy.instruction}</p>
      <p style={{ fontSize: '1.05em', color: '#6b7280', marginTop: '0.3em', marginBottom: '1.4em', overflowWrap: 'anywhere' }}>{eventUrl.replace(/^https?:\/\//, '')}</p>
      <p style={{ fontSize: '0.95em', color: '#9ca3af', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{copy.codeLabel}</p>
      <p style={{ fontSize: '2em', fontWeight: 700, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', marginBottom: '1.2em' }}>{event.slug}</p>
      <p style={{ fontSize: '1.2em', fontWeight: 500, color: '#6b7280', borderTop: '0.06em solid #e5e7eb', paddingTop: '0.8em', minWidth: '60%' }}>{copy.trustLine}</p>
    </div>
  )
}
