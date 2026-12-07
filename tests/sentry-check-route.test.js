import { describe, it, expect, afterEach } from 'vitest'
import { GET } from '@/app/api/debug/sentry-check/route'

const original = process.env.VERCEL_ENV
afterEach(() => { if (original === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = original })

describe('/api/debug/sentry-check', () => {
  it.each([undefined, 'production', 'development'])('is a 404 when VERCEL_ENV=%s', async (env) => {
    if (env === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = env
    const response = await GET()
    expect(response.status).toBe(404)
  })

  it('throws (so Sentry captures it) only on preview deployments', async () => {
    process.env.VERCEL_ENV = 'preview'
    await expect(GET()).rejects.toThrow('Sentry smoke test (preview)')
  })
})
