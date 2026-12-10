'use client'

import { Analytics } from '@vercel/analytics/next'

// Cookieless page-view counts (Vercel Web Analytics). Query strings and
// fragments are stripped before sending: some URLs carry one-time tokens
// (setup/reset password, management links) that must never leave the app.
export function stripUrlSecrets(event) {
  if (!event?.url) return event
  try {
    const url = new URL(event.url)
    url.search = ''
    url.hash = ''
    return { ...event, url: url.toString() }
  } catch {
    return { ...event, url: String(event.url).split(/[?#]/)[0] }
  }
}

export function VercelWebAnalytics() {
  return <Analytics beforeSend={stripUrlSecrets} />
}
