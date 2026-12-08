import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { debugLog, isRequestDebugLoggingEnabled } from '@/lib/server/debug-log'
import { withTiming } from '@/lib/server/timing'

const original = process.env.DEBUG_REQUEST_LOGS
afterEach(() => {
  vi.restoreAllMocks()
  if (original === undefined) delete process.env.DEBUG_REQUEST_LOGS; else process.env.DEBUG_REQUEST_LOGS = original
})

describe('per-request debug logging', () => {
  it('is silent by default and on with DEBUG_REQUEST_LOGS=1', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {})
    delete process.env.DEBUG_REQUEST_LOGS
    debugLog('x')
    expect(spy).not.toHaveBeenCalled()
    process.env.DEBUG_REQUEST_LOGS = '1'
    expect(isRequestDebugLoggingEnabled()).toBe(true)
    debugLog('y')
    expect(spy).toHaveBeenCalledWith('y')
  })

  it('withTiming: fast requests are silent, slow ones still warn', async () => {
    delete process.env.DEBUG_REQUEST_LOGS
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await withTiming('fast', async () => 'ok')()
    expect(log).not.toHaveBeenCalled()
    vi.spyOn(Date, 'now').mockReturnValueOnce(0).mockReturnValueOnce(3000)
    await withTiming('slow', async () => 'ok')()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[timing-slow] route=slow'))
  })

  it.each([
    'lib/server/prisma-gallery-repository.js',
    'lib/server/event-routes.js',
    'app/api/download/photo/route.js',
  ])('%s has no unconditional per-request console.log left on the hot path', (file) => {
    const src = readFileSync(resolve(import.meta.dirname, '..', file), 'utf8')
    expect(src).not.toMatch(/console\.log\(`\[repo:getEventBySlug|console\.log\(`\[repo:getEventPhotosPaginated|console\.log\(`\[api\/events\/\$\{slug\}\] (200|404)|console\.log\(`\$\{logPrefix\} event=\$\{event\.slug\} photo=/)
  })
})
