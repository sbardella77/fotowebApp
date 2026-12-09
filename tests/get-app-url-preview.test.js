import { describe, it, expect, afterEach, vi } from 'vitest'
import { getAppUrl } from '@/lib/server/event-routes'

afterEach(() => vi.unstubAllEnvs())

describe('getAppUrl', () => {
  it('production uses APP_URL even if a branch URL is present', () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.stubEnv('APP_URL', 'https://snaprooms.app/')
    vi.stubEnv('VERCEL_BRANCH_URL', 'fotoweb-app-git-main-x.vercel.app')
    expect(getAppUrl()).toBe('https://snaprooms.app')
  })

  it('preview links point at the current branch alias, not the shared APP_URL', () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('APP_URL', 'https://fotoweb-app-git-redesign-v4-old.vercel.app')
    vi.stubEnv('VERCEL_BRANCH_URL', 'fotoweb-app-git-feat-new-x.vercel.app')
    expect(getAppUrl()).toBe('https://fotoweb-app-git-feat-new-x.vercel.app')
  })

  it('preview without a branch URL falls back to APP_URL', () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.stubEnv('APP_URL', 'https://preview.example.com')
    vi.stubEnv('VERCEL_BRANCH_URL', '')
    expect(getAppUrl()).toBe('https://preview.example.com')
  })
})
