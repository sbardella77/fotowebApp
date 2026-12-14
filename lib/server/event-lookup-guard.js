import { checkRateLimit, isRateLimited, hashIdentifier } from './rate-limiter'

/**
 * Anti-enumeration for public galleries. Guests at one venue share an IP
 * and browse a real room a lot, so successful lookups are never counted;
 * only lookups of slugs that do not exist are. After MAX_MISSES misses in
 * WINDOW_MS an IP gets no answer at all (not even for real rooms) until
 * the window ends, so slugs cannot be guessed in bulk.
 */
export const EVENT_LOOKUP_MISS_LIMIT = { max: 30, window: 10 * 60 * 1000 }

const missKey = (ip) => `event-lookup:miss:ip:${hashIdentifier(ip)}`

export async function isEventLookupBlocked(ip) {
  if (!ip || ip === 'unknown') return false
  return isRateLimited(missKey(ip), EVENT_LOOKUP_MISS_LIMIT.max)
}

export async function recordEventLookupMiss(ip) {
  if (!ip || ip === 'unknown') return
  await checkRateLimit(missKey(ip), EVENT_LOOKUP_MISS_LIMIT.max, EVENT_LOOKUP_MISS_LIMIT.window)
}

/** Same IP rule as getClientIp(), for server components (next/headers). */
export function clientIpFromHeaders(headerList) {
  const first = (v) => (v ? v.split(',')[0].trim() : '')
  return first(headerList.get('x-vercel-forwarded-for')) || first(headerList.get('x-forwarded-for')) || first(headerList.get('x-real-ip')) || 'unknown'
}
