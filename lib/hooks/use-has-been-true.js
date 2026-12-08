'use client'

import { useState, useEffect } from 'react'

/**
 * Latches to true the first time `value` is true and stays true.
 * Used to mount lazily-loaded dialogs (next/dynamic) only once they have
 * been opened at least once: their code is not downloaded for visitors who
 * never open them, and after the first open they stay mounted so close
 * animations keep working.
 */
export function useHasBeenTrue(value) {
  const [latched, setLatched] = useState(Boolean(value))
  useEffect(() => {
    if (value && !latched) setLatched(true)
  }, [value, latched])
  return latched || Boolean(value)
}

/**
 * Warms a lazily-loaded module once the browser is idle, so the first open
 * is instant without putting its code on the critical path.
 */
export function usePreloadWhenIdle(load) {
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const run = () => { load().catch(() => {}) }
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(run, { timeout: 5000 })
      return () => window.cancelIdleCallback?.(id)
    }
    const t = window.setTimeout(run, 3000)
    return () => window.clearTimeout(t)
  }, [load])
}
