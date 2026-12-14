'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { csrfFetch } from '@/lib/client/csrf-fetch'

// Admin panel for the one-off migration of existing originals to the private
// Blob store. Each button runs one server step (see
// lib/server/originals-migration.js); every step is idempotent.

const STEPS = [
  { action: 'inventory', label: '1 · Inventory', help: 'Read-only counts of originals in the public and private stores.' },
  { action: 'copy', label: '2 · Copy to private', help: 'Copies public originals to the private store and repoints the database rows. Public copies are kept.', loop: true },
  { action: 'delete-public', label: '3 · Delete public copies', help: 'Deletes a public copy only when the private copy exists with the same size.', loop: true, destructive: true },
  { action: 'orphans', label: '4 · Find orphans', help: 'Read-only list of public originals that no row references (older than 24 h).' },
  { action: 'delete-orphans', label: '5 · Delete orphans', help: 'Deletes the orphans found in step 4.', destructive: true, confirm: true },
]

export default function StorageMigrationPanel() {
  const [busy, setBusy] = useState('')
  const [log, setLog] = useState([])

  const append = (entry) => setLog((current) => [entry, ...current].slice(0, 30))

  const call = async (action, extra = {}) => {
    const response = await csrfFetch('/api/admin/storage/originals-migration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, limit: 20, ...extra }),
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`)
    return payload.result
  }

  const run = async (step) => {
    if (step.destructive && typeof window !== 'undefined' && !window.confirm(`${step.label}: this deletes files. Continue?`)) return
    setBusy(step.action)
    try {
      if (step.loop) {
        let cursor
        // Runs batches until nothing is left (copy) or the cursor ends (delete-public).
        for (let round = 1; round <= 200; round += 1) {
          const result = await call(step.action, cursor ? { cursor } : {})
          append({ step: step.label, round, result: { ...result, results: result.results?.filter((r) => !r.ok) } })
          if (step.action === 'copy' && (result.remaining === 0 || result.processed === 0 || result.failed === result.processed)) break
          if (step.action === 'delete-public') {
            if (!result.nextCursor) break
            cursor = result.nextCursor
          }
        }
      } else {
        const result = await call(step.action, step.confirm ? { confirm: 'DELETE' } : {})
        append({ step: step.label, result })
      }
    } catch (error) {
      append({ step: step.label, error: error.message })
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-6 rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6">
      <div>
        <h2 className="font-display text-base font-bold tracking-tight text-foreground">Private originals migration</h2>
        <p className="mt-1 text-sm font-light text-muted-foreground">Run the steps in order. Failed items are listed and can be retried by running the step again.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {STEPS.map((step) => (
          <div key={step.action} className="rounded-xl border border-border bg-raised p-4">
            <Button
              disabled={Boolean(busy)}
              variant={step.destructive ? 'destructive' : 'default'}
              className="w-full rounded-full"
              onClick={() => run(step)}
            >
              {busy === step.action ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {step.label}
            </Button>
            <p className="mt-2 text-xs font-light text-muted-foreground">{step.help}</p>
          </div>
        ))}
      </div>
      <div className="space-y-2">
        {log.map((entry, index) => (
          <pre key={index} className="max-h-64 overflow-auto rounded-xl border border-border bg-background p-3 text-xs text-foreground">
            {JSON.stringify(entry, null, 2)}
          </pre>
        ))}
      </div>
    </div>
  )
}
