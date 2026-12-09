'use client'

import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { trackEvent } from '@/lib/analytics/track-client'
import { EVENT_SETUP_CHECKLIST_ACTION_CLICKED, EVENT_SETUP_CHECKLIST_DISMISSED } from '@/lib/analytics/events'
import {
  SETUP_PROGRESS_EVENT,
  markSetupStep,
  readSetupFlags,
  resolveSetupChecklist,
} from '@/lib/owner-setup-checklist'

const STEP_COPY = {
  created: { label: 'setupStepCreated' },
  testPhoto: { label: 'setupStepTestPhoto', hint: 'setupStepTestPhotoHint', action: 'setupStepTestPhotoAction' },
  qr: { label: 'setupStepQr', hint: 'setupStepQrHint', action: 'setupStepQrAction' },
  share: { label: 'setupStepShare', hint: 'setupStepShareHint', action: 'setupStepShareAction' },
}

export function EventSetupChecklist({ event, totalPhotoCount, isExpired, onShare, onQR, t }) {
  const slug = event?.slug
  const [flags, setFlags] = useState({})

  useEffect(() => {
    setFlags(readSetupFlags(slug))
    const onProgress = (e) => {
      if (e?.detail?.slug === slug) setFlags(readSetupFlags(slug))
    }
    window.addEventListener(SETUP_PROGRESS_EVENT, onProgress)
    return () => window.removeEventListener(SETUP_PROGRESS_EVENT, onProgress)
  }, [slug])

  if (!slug || isExpired || flags.dismissed) return null
  const checklist = resolveSetupChecklist({ photoCount: totalPhotoCount, flags })
  if (checklist.allDone) return null

  const runAction = (step) => {
    trackEvent(EVENT_SETUP_CHECKLIST_ACTION_CLICKED, { room_slug: slug, step })
    if (step === 'qr') onQR(event)
    if (step === 'share') {
      markSetupStep(slug, 'share')
      onShare(event)
    }
  }

  const dismiss = () => {
    trackEvent(EVENT_SETUP_CHECKLIST_DISMISSED, { room_slug: slug, completed: checklist.completed })
    markSetupStep(slug, 'dismissed')
  }

  const progressLabel = (t.setupChecklistProgress || '{done}/{total}')
    .replace('{done}', String(checklist.completed))
    .replace('{total}', String(checklist.total))

  return (
    <section className="mb-5 rounded-xl border border-border bg-surface p-4" aria-labelledby={`setup-${slug}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id={`setup-${slug}`} className="text-sm font-semibold text-foreground">{t.setupChecklistTitle}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{progressLabel}</p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t.setupChecklistDismiss}
          title={t.setupChecklistDismiss}
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-dark"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-border" aria-hidden="true">
        <div className="h-full rounded-full bg-success transition-all duration-300" style={{ width: `${(checklist.completed / checklist.total) * 100}%` }} />
      </div>

      <ol className="mt-4 space-y-3">
        {checklist.steps.map((step, index) => {
          const copy = STEP_COPY[step.id]
          const isNext = step.id === checklist.nextStep
          return (
            <li key={step.id} className="flex items-start gap-3">
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  step.done ? 'bg-success text-white' : isNext ? 'bg-primary text-primary-foreground' : 'border border-border text-muted-foreground'
                }`}
                aria-hidden="true"
              >
                {step.done ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-sm ${step.done ? 'text-muted-foreground line-through' : 'font-medium text-foreground'}`}>
                  {t[copy.label]}
                  {step.done && <span className="sr-only"> ✓</span>}
                </p>
                {!step.done && copy.hint && <p className="mt-0.5 text-xs text-muted-foreground">{t[copy.hint]}</p>}
              </div>
              {!step.done && copy.action && (
                step.id === 'testPhoto' ? (
                  <a
                    href={`/event/${slug}`}
                    onClick={() => trackEvent(EVENT_SETUP_CHECKLIST_ACTION_CLICKED, { room_slug: slug, step: step.id })}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${isNext ? 'cta-primary' : 'border border-border bg-secondary text-foreground hover:bg-elevated'}`}
                  >
                    {t[copy.action]}
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => runAction(step.id)}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${isNext ? 'cta-primary' : 'border border-border bg-secondary text-foreground hover:bg-elevated'}`}
                  >
                    {t[copy.action]}
                  </button>
                )
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
