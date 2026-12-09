// Owner setup checklist shown in the dashboard overview:
// Create → try a photo → get the QR → share the link.
//
// "Created" and "test photo" are derived from the event itself. QR and share
// have no server-side trace, so they are remembered per browser in
// localStorage: a convenience only — losing it just shows the step again.

export const SETUP_STEPS = ['created', 'testPhoto', 'qr', 'share']
export const SETUP_PROGRESS_EVENT = 'snaprooms:setup-progress'

const STORAGE_PREFIX = 'snaprooms:setup:'

function storageKey(slug) {
  return `${STORAGE_PREFIX}${slug}`
}

export function readSetupFlags(slug, storage = safeStorage()) {
  if (!slug || !storage) return {}
  try {
    const raw = storage.getItem(storageKey(slug))
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function writeSetupFlag(slug, flag, storage = safeStorage()) {
  if (!slug || !storage) return
  try {
    const next = { ...readSetupFlags(slug, storage), [flag]: true }
    storage.setItem(storageKey(slug), JSON.stringify(next))
  } catch {
    // storage blocked or full: the step simply stays unchecked
  }
}

/** Remember a step and notify mounted checklists (same tab). */
export function markSetupStep(slug, step) {
  if (!slug) return
  writeSetupFlag(slug, step)
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(SETUP_PROGRESS_EVENT, { detail: { slug, step } }))
    } catch {
      // CustomEvent unavailable: next render picks the flag up anyway
    }
  }
}

export function resolveSetupChecklist({ photoCount, flags = {} }) {
  const done = {
    created: true,
    testPhoto: Number(photoCount) > 0,
    qr: flags.qr === true,
    share: flags.share === true,
  }
  const steps = SETUP_STEPS.map((id) => ({ id, done: done[id] }))
  const completed = steps.filter((s) => s.done).length
  return {
    steps,
    completed,
    total: steps.length,
    allDone: completed === steps.length,
    nextStep: steps.find((s) => !s.done)?.id || null,
  }
}

function safeStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}
