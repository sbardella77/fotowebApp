// Moved verbatim out of app/api/[[...path]]/route.js (shared by admin and
// owner photo moderation).
import { getPrismaClient } from '@/lib/server/prisma-client'
import { ensurePhotoDisplayDerivativeStatus } from '@/lib/server/photo-display-derivative-status'

/**
 * Best-effort display-v1 generation for one Photo (STEP 7.15e).
 *
 * Shared by every call site that needs it — new-photo upload completion AND
 * moderation transitions back to VISIBLE — so there is exactly one
 * source-fetch/try-catch/safe-log implementation, not one per caller.
 *
 * MUST be called only after the Photo row has already committed: this
 * function creates a real public Blob object keyed by `photo.id`, so calling
 * it for a Photo that does not durably exist would be pointless at best and
 * orphan a display object at worst. A failure here is cache materialization
 * failing, not the Photo write failing — it must never be allowed to turn a
 * successful upload or moderation decision into an HTTP failure, so it is
 * always caught here and never rethrown.
 *
 * @param {{id: string, url: string}} photo
 * @param {{operation: string, sourceBuffer?: Buffer}} context   log label only — never
 *   logged verbatim with anything sensitive. `sourceBuffer`, when given (STEP
 *   7.15g — the buffer already fetched+validated during upload completion),
 *   is reused as-is instead of a second fetch; omitted on every other call
 *   site (moderation, idempotent retries), which still fetch normally.
 * @returns {Promise<{created: boolean}>} `created:false` on a cache HIT or
 *   on any failure — TASK-02: the two are no longer conflated in the
 *   database. A cache HIT (derivative already existed) and a successful
 *   fresh transform both record `displayDerivativeStatus: READY`; a
 *   thrown error records `FAILED`. A failure to record either status (the
 *   photo row vanishing between commit and this call, a transient DB
 *   error) is itself swallowed — this function's job is cache/status
 *   materialization, never a reason to fail the caller's HTTP response.
 */
export async function ensurePhotoDisplayDerivative(photo, { operation, sourceBuffer }) {
  const prisma = await getPrismaClient()
  // TASK-03 (Phase 1A): the READY/FAILED recording logic now lives in
  // lib/server/photo-display-derivative-status.js, shared with the legacy
  // backfill mechanism. Behavior here is unchanged — same signature, same
  // fallback to getPhotoBuffer(photo.url) when sourceBuffer is omitted,
  // same swallow-and-log contract.
  return ensurePhotoDisplayDerivativeStatus({ prisma, photo, operation, sourceBuffer })
}
