'use client'

import { useLayoutEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { GA4_ENABLED } from '@/lib/analytics/ga4-config'
import { forgetGa4Consent, syncGa4 } from '@/lib/analytics/ga4-client'
import { CONSENT_CHANGE_EVENT, isConsentAccepted } from '@/lib/consent/cookie'

function refreshConsent() {
  if (isConsentAccepted()) syncGa4()
  else forgetGa4Consent()
}

export function Ga4Provider() {
  const pathname = usePathname()
  const search = useSearchParams()

  useLayoutEffect(() => {
    if (!GA4_ENABLED) return
    syncGa4()
  }, [pathname, search])

  useLayoutEffect(() => {
    if (!GA4_ENABLED) return
    let channel
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CONSENT_CHANGE_EVENT)
      channel.onmessage = refreshConsent
    }
    function onLocalChange() {
      refreshConsent()
      channel?.postMessage('changed')
    }
    window.addEventListener(CONSENT_CHANGE_EVENT, onLocalChange)
    window.addEventListener('focus', refreshConsent)
    window.addEventListener('hashchange', refreshConsent)
    document.addEventListener('visibilitychange', refreshConsent)
    return () => {
      channel?.close()
      window.removeEventListener(CONSENT_CHANGE_EVENT, onLocalChange)
      window.removeEventListener('focus', refreshConsent)
      window.removeEventListener('hashchange', refreshConsent)
      document.removeEventListener('visibilitychange', refreshConsent)
    }
  }, [])

  return null
}
