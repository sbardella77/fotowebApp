'use client'

import { Button } from '@/components/ui/button'

/**
 * The "two buttons, no form" final CTA shared by corporate, birthday,
 * private-party, photographers and planners. Wedding keeps its own
 * form-based final CTA (it collects the event name/email inline) and is
 * not wired to this one.
 *
 * `helperText` is optional — corporate/birthday/private-party render a
 * mono microcopy line underneath, photographers/planners don't.
 */
export function LandingFinalCtaSimple({
  title,
  desc,
  primaryHref,
  primaryLabel,
  secondaryHref,
  secondaryLabel,
  helperText,
  sectionClassName = 'relative pb-16 sm:pb-24',
}) {
  // Editorial layout: always an olive band with an ivory card, like the
  // homepage final CTA. `sectionClassName` is kept for API compatibility but
  // no longer sets the section background or spacing.
  void sectionClassName
  return (
    <section className="band-olive py-20 sm:py-28">
      <div className="container px-4">
        <div className="reveal mx-auto max-w-2xl rounded-[1.5rem] bg-card p-6 text-center text-foreground shadow-elevated sm:p-10">
          <h2 className="text-3xl tracking-[-0.02em] text-foreground sm:text-4xl text-balance">
            {title}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            {desc}
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" className="h-12 rounded-full px-7 font-semibold cta-primary" asChild>
              <a href={primaryHref}>{primaryLabel}</a>
            </Button>
            <Button size="lg" variant="outline" className="h-12 rounded-full border-[hsl(var(--olive)/0.4)] bg-card px-7 font-semibold text-foreground hover:bg-[hsl(var(--olive-soft))]" asChild>
              <a href={secondaryHref}>{secondaryLabel}</a>
            </Button>
          </div>
          {helperText && (
            <p className="mt-4 text-sm text-muted-foreground">
              {helperText}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
