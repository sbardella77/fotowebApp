import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * Preview-only Sentry smoke test (Next 16 / Turbopack verification).
 * GET /api/debug/sentry-check throws on purpose so the error should reach
 * Sentry through instrumentation.js → onRequestError, tagged
 * environment=preview. Always 404 outside Vercel preview deployments, so it
 * can never be triggered in production.
 */
export async function GET() {
  if (process.env.VERCEL_ENV !== 'preview') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  throw new Error(`Sentry smoke test (preview) ${new Date().toISOString()}`)
}
