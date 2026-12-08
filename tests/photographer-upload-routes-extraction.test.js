import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { resolve } from 'path'

const root = resolve(import.meta.dirname, '..')
const read = (rel) => readFileSync(resolve(root, rel), 'utf8')

const ROUTES = {
  'app/api/photographer-upload/[token]/route.js': ['GET'],
  'app/api/photographer-upload/[token]/init/route.js': ['POST'],
  'app/api/photographer-upload/[token]/blob/route.js': ['POST'],
  'app/api/photographer-upload/[token]/complete/route.js': ['POST'],
  'app/api/photographer-upload/[token]/assets/route.js': ['GET'],
}

describe('/api/photographer-upload/* is served by dedicated route files', () => {
  it.each(Object.entries(ROUTES))('%s exports %j and passes the token', (file, methods) => {
    expect(existsSync(resolve(root, file))).toBe(true)
    const src = read(file)
    expect(src).toContain("from '@/lib/server/photographer-upload-routes'")
    expect(src).toContain('params.token')
    for (const m of methods) expect(src).toMatch(new RegExp(`export async function ${m}\\(`))
  })

  it('every handler authenticates through the link token first', () => {
    const src = read('lib/server/photographer-upload-routes.js')
    for (const fn of ['getPhotographerUploadEvent', 'initPhotographerUpload', 'issuePhotographerBlobToken', 'completePhotographerUpload', 'listPhotographerAssets']) {
      const start = src.indexOf(`const ${fn} = `)
      expect(start, fn).toBeGreaterThan(-1)
      expect(src.slice(start, start + 1500), fn).toContain('getPhotographerLinkFromToken(')
    }
  })

  it('the catch-all is reduced to the /api root and the JSON 404', () => {
    const src = read('app/api/[[...path]]/route.js')
    expect(src).not.toMatch(/segments\[0\] === '(admin|owner|photographer-upload)'/)
    expect(src.split('\n').length).toBeLessThan(200)
  })
})
