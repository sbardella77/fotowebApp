/**
 * Per-request diagnostic logging, OFF by default.
 *
 * Hot paths (room poll, paginated photos, single-photo downloads, the fast
 * branch of withTiming) used to console.log on every request: one line per
 * guest every few seconds, all billed and retained by Vercel log storage
 * while carrying no signal. Set DEBUG_REQUEST_LOGS=1 on a deployment to turn
 * them back on while investigating. Errors, slow-request warnings, audit
 * lines and cron summaries keep using console.* directly and are unaffected.
 */
export function isRequestDebugLoggingEnabled() {
  return process.env.DEBUG_REQUEST_LOGS === '1'
}

export function debugLog(...args) {
  if (isRequestDebugLoggingEnabled()) console.log(...args)
}
