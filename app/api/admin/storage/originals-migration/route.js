import { runOriginalsMigration } from '@/lib/server/admin-routes'

// Admin-only, step-by-step migration of existing originals to the private
// Blob store. See lib/server/originals-migration.js.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function POST(request) {
  return runOriginalsMigration(request)
}
