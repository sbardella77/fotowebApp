'use client'

import Image from 'next/image'
import { ArrowRight, Link2, MessageCircle, QrCode, Share2 } from 'lucide-react'

/*
 * "Create → Share → Collect" for the homepage, each step with a small
 * product-style screen drawn from the real UI vocabulary (form, QR card,
 * gallery grid). Illustrative: swap for real product screenshots once we
 * have an event with real, consented photos.
 */

const QR_CELLS = [
  '1111111011101111111',
  '1000001010001000001',
  '1011101001101011101',
  '1011101110001011101',
  '1011101010101011101',
  '1000001001001000001',
  '1111111010101111111',
  '0000000011100000000',
  '1101011100111010110',
  '0110100011010101001',
  '1011011101101101110',
  '0000000010110010100',
  '1111111001011101011',
  '1000001011100100110',
  '1011101000111011101',
  '1011101101001010010',
  '1000001010110110111',
  '1111111011001011001',
]

function QrGlyph({ className = '' }) {
  return (
    <svg viewBox="0 0 19 18" className={className} aria-hidden="true" shapeRendering="crispEdges">
      {QR_CELLS.flatMap((row, y) =>
        row.split('').map((c, x) => (c === '1' ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" /> : null))
      )}
    </svg>
  )
}

function ScreenFrame({ children }) {
  return (
    <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-background p-4 shadow-subtle">
      {children}
    </div>
  )
}

function CreateScreen({ t }) {
  return (
    <ScreenFrame>
      <div className="flex h-full flex-col justify-center gap-2.5 rounded-xl bg-card p-4 shadow-subtle">
        <span className="text-[11px] font-semibold text-foreground">{t.formLabelName}</span>
        <div className="flex h-9 items-center rounded-lg border border-input bg-background px-3 text-sm text-foreground">
          {t.mockupEventParty}
          <span className="ml-0.5 h-4 w-px animate-pulse bg-foreground motion-reduce:animate-none" aria-hidden="true" />
        </div>
        <div className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[hsl(var(--olive))] text-xs font-semibold text-[hsl(var(--ivory-soft))]">
          {t.finalCta}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </div>
      </div>
    </ScreenFrame>
  )
}

function ShareScreen({ t }) {
  return (
    <ScreenFrame>
      <div className="flex h-full items-center justify-center gap-4">
        <div className="flex flex-col items-center gap-2 rounded-xl bg-card p-3 shadow-subtle">
          <QrGlyph className="h-20 w-20 text-foreground" />
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t.mockupScanToUpload}</span>
        </div>
        <div className="flex flex-col gap-2">
          {[QrCode, MessageCircle, Link2, Share2].map((Icon, i) => (
            <span key={i} className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-accent-dark">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
          ))}
        </div>
      </div>
    </ScreenFrame>
  )
}

function CollectScreen({ t, photos }) {
  return (
    <ScreenFrame>
      <div className="grid h-full grid-cols-3 grid-rows-2 gap-1.5">
        {photos.slice(0, 6).map((src, i) => (
          <div key={src} className="relative overflow-hidden rounded-lg bg-secondary">
            <Image src={src} alt="" fill sizes="110px" className="object-cover" />
            {i === 0 && (
              <span className="absolute left-1.5 top-1.5 rounded-full bg-card/90 px-2 py-0.5 text-[10px] font-semibold text-foreground">
                {t.mockupPhotoCount}
              </span>
            )}
          </div>
        ))}
      </div>
    </ScreenFrame>
  )
}

export function HomeSteps({ t, photos }) {
  const steps = [
    { num: '1', title: t.step1Title, desc: t.step1Desc, screen: <CreateScreen t={t} /> },
    { num: '2', title: t.step2Title, desc: t.step2Desc, screen: <ShareScreen t={t} /> },
    { num: '3', title: t.step3Title, desc: t.step3Desc, screen: <CollectScreen t={t} photos={photos} /> },
  ]
  return (
    <ol className="grid gap-8 sm:grid-cols-3 sm:gap-6">
      {steps.map((step, i) => (
        <li key={step.num} className="reveal flex flex-col" style={{ transitionDelay: `${i * 100}ms` }}>
          {step.screen}
          <div className="mt-5 flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--lime))] text-sm font-bold text-foreground" aria-hidden="true">
              {step.num}
            </span>
            <div>
              <h3 className="text-lg font-semibold text-foreground">{step.title}</h3>
              <p className="mt-1 text-base leading-relaxed text-muted-foreground">{step.desc}</p>
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}
