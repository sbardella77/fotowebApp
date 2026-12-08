import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { resolve } from 'path'

const root = resolve(import.meta.dirname, '..')
const read = (rel) => readFileSync(resolve(root, rel), 'utf8')

describe('/api/admin/* is served by dedicated route files, not the catch-all', () => {
  const ROUTES = {
    'app/api/admin/config/route.js': ['GET'],
    'app/api/admin/session/route.js': ['GET'],
    'app/api/admin/setup/route.js': ['POST'],
    'app/api/admin/login/route.js': ['POST'],
    'app/api/admin/logout/route.js': ['POST'],
    'app/api/admin/events/route.js': ['GET', 'POST'],
    'app/api/admin/events/[slug]/route.js': ['GET'],
    'app/api/admin/photos/[photoId]/route.js': ['PATCH', 'DELETE'],
    'app/api/admin/metrics/traffic/route.js': ['GET'],
    'app/api/admin/metrics/business/route.js': ['GET'],
  }

  it.each(Object.entries(ROUTES))('%s exports %j and delegates to lib/server/admin-routes', (file, methods) => {
    expect(existsSync(resolve(root, file))).toBe(true)
    const src = read(file)
    expect(src).toContain("from '@/lib/server/admin-routes'")
    for (const m of methods) expect(src).toMatch(new RegExp(`export async function ${m}\\(`))
  })

  it('the catch-all no longer dispatches or defines admin handlers', () => {
    const src = read('app/api/[[...path]]/route.js')
    expect(src).not.toMatch(/segments\[0\] === 'admin'/)
    expect(src).not.toMatch(/const (loginAdmin|setupAdmin|requireAdmin|moderatePhoto|deletePhoto) =/)
  })

  it('admin writes keep CSRF + admin session; logins keep same-origin + rate limit', () => {
    const src = read('lib/server/admin-routes.js')
    for (const fn of ['createAdminEvent', 'moderatePhoto', 'deletePhoto']) {
      const body = new RegExp(`const ${fn} = async[\\s\\S]*?\\n}\\n`).exec(src)[0]
      expect(body).toContain('requireAdminWithCsrf(request)')
    }
    for (const fn of ['setupAdmin', 'loginAdmin']) {
      const body = new RegExp(`const ${fn} = async[\\s\\S]*?\\n}\\n`).exec(src)[0]
      expect(body).toContain('verifySameOriginRequest(request)')
      expect(body).toContain('checkRateLimit(')
    }
  })
})
