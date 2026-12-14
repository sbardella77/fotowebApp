import { describe, it, expect, vi } from 'vitest'
import { scrypt } from 'crypto'
import { promisify } from 'util'
import {
  CURRENT_SCRYPT_PARAMS,
  createPasswordHash,
  verifyPassword,
  passwordHashNeedsUpgrade,
  upgradePasswordHashIfNeeded,
} from '@/lib/server/owner-password'

const legacyHash = async (password, salt) => (await promisify(scrypt)(password, salt, 64)).toString('hex')

describe('owner password hashing (scrypt, OWASP cost)', () => {
  it('new hashes use N=131072, r=8, p=1 and say so', async () => {
    expect(CURRENT_SCRYPT_PARAMS).toEqual({ N: 131072, r: 8, p: 1 })
    const { salt, hash } = await createPasswordHash('Correct-Horse-9!')
    expect(salt).toMatch(/^[0-9a-f]{32}$/)
    expect(hash).toMatch(/^scrypt\$N=131072,r=8,p=1\$[0-9a-f]{128}$/)
    expect(await verifyPassword('Correct-Horse-9!', salt, hash)).toBe(true)
    expect(await verifyPassword('wrong-password-9!', salt, hash)).toBe(false)
    expect(passwordHashNeedsUpgrade(hash)).toBe(false)
  })

  it('old unprefixed hashes (Node defaults N=16384) still verify and are flagged for upgrade', async () => {
    const salt = 'a'.repeat(32)
    const old = await legacyHash('Old-Password-1!', salt)
    expect(await verifyPassword('Old-Password-1!', salt, old)).toBe(true)
    expect(await verifyPassword('nope', salt, old)).toBe(false)
    expect(passwordHashNeedsUpgrade(old)).toBe(true)
  })

  it('rejects malformed or absurd-cost stored hashes instead of computing them', async () => {
    expect(await verifyPassword('x', 'salt', 'scrypt$N=abc$ff')).toBe(false)
    expect(await verifyPassword('x', 'salt', 'scrypt$N=4194304,r=8,p=1$ff')).toBe(false)
    expect(await verifyPassword('x', '', 'ff')).toBe(false)
  })

  it('upgrades an old hash on login without touching sessionVersion', async () => {
    const salt = 'b'.repeat(32)
    const owner = { id: 'o1', passwordHash: await legacyHash('Old-Password-1!', salt), passwordSalt: salt }
    const prisma = { owner: { update: vi.fn().mockResolvedValue({}) } }
    expect(await upgradePasswordHashIfNeeded(prisma, owner, 'Old-Password-1!')).toBe(true)
    const { data } = prisma.owner.update.mock.calls[0][0]
    expect(Object.keys(data).sort()).toEqual(['passwordHash', 'passwordSalt'])
    expect(await verifyPassword('Old-Password-1!', data.passwordSalt, data.passwordHash)).toBe(true)
    expect(data.passwordHash.startsWith('scrypt$N=131072')).toBe(true)
  })

  it('does nothing for current hashes and never throws on DB errors', async () => {
    const current = await createPasswordHash('Correct-Horse-9!')
    const prisma = { owner: { update: vi.fn().mockRejectedValue(new Error('db down')) } }
    expect(await upgradePasswordHashIfNeeded(prisma, { id: 'o', passwordHash: current.hash }, 'x')).toBe(false)
    expect(prisma.owner.update).not.toHaveBeenCalled()
    const old = { id: 'o', passwordHash: await legacyHash('p', 'c'.repeat(32)) }
    expect(await upgradePasswordHashIfNeeded(prisma, old, 'p')).toBe(false)
  })

  it('both login paths call the upgrade after a successful password check', async () => {
    const { readFileSync } = await import('fs')
    const { resolve } = await import('path')
    const src = readFileSync(resolve(import.meta.dirname, '../lib/server/owner-routes.js'), 'utf8')
    expect(src.match(/await upgradePasswordHashIfNeeded\(/g)?.length).toBe(2)
  })
})
