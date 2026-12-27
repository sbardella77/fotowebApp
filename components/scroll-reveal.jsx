'use client'

import { usePathname } from 'next/navigation'
import { useScrollReveal } from '@/lib/hooks/use-scroll-reveal'

/** Mounts the scroll-reveal animations for every localized marketing page,
 *  re-running after each client-side navigation. */
export function ScrollReveal() {
  const pathname = usePathname()
  useScrollReveal({ rootMarginPx: 48, key: pathname })
  return null
}
