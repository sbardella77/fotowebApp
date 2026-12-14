import { randomBytes, scrypt, timingSafeEqual } from 'crypto'
import { promisify } from 'util'

const scryptAsync = promisify(scrypt)

export { validatePassword, generateStrongPassword } from '@/lib/password-utils'

/**
 * Password hashing: scrypt, 16-byte random salt per user, 64-byte key.
 *
 * Current cost = OWASP Password Storage Cheat Sheet minimum for scrypt
 * (N=2^17, r=8, p=1). New hashes carry their parameters:
 *   "scrypt$N=131072,r=8,p=1$<hex>"
 * Hashes without a prefix are the original format, made with Node's
 * defaults (N=16384, r=8, p=1); they still verify and are re-hashed with
 * the current cost at the owner's next successful login.
 */
export const CURRENT_SCRYPT_PARAMS = Object.freeze({ N: 131072, r: 8, p: 1 })
const LEGACY_SCRYPT_PARAMS = Object.freeze({ N: 16384, r: 8, p: 1 })
const PREFIX = 'scrypt$'

// scrypt needs 128 * N * r bytes; Node's default cap (32 MB) is too low
// for N=2^17 (128 MB), so allow twice that.
const maxmemFor = ({ N, r }) => 2 * 128 * N * r

async function derive(password, salt, params) {
  const key = await scryptAsync(password, salt, 64, { ...params, maxmem: maxmemFor(params) })
  return key.toString('hex')
}

function parseStoredHash(stored) {
  if (typeof stored !== 'string') return null
  if (!stored.startsWith(PREFIX)) return { params: LEGACY_SCRYPT_PARAMS, hex: stored }
  const [, paramText, hex] = stored.split('$')
  const params = Object.fromEntries((paramText || '').split(',').map((kv) => kv.split('=')).map(([k, v]) => [k, Number(v)]))
  if (!Number.isInteger(params.N) || !Number.isInteger(params.r) || !Number.isInteger(params.p) || !hex) return null
  // Refuse absurd costs from a tampered row instead of exhausting memory.
  if (params.N > 1 << 20 || params.r > 32 || params.p > 16) return null
  return { params: { N: params.N, r: params.r, p: params.p }, hex }
}

function formatHash(params, hex) {
  return `${PREFIX}N=${params.N},r=${params.r},p=${params.p}$${hex}`
}

/** Hash with the current cost. Returns the self-describing stored string. */
export async function hashPassword(password, salt) {
  return formatHash(CURRENT_SCRYPT_PARAMS, await derive(password, salt, CURRENT_SCRYPT_PARAMS))
}

export async function createPasswordHash(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = await hashPassword(password, salt)
  return { salt, hash }
}

export async function verifyPassword(password, salt, hash) {
  if (!salt || !hash) return false
  const parsed = parseStoredHash(hash)
  if (!parsed) return false
  const candidate = Buffer.from(await derive(password, salt, parsed.params))
  const expected = Buffer.from(parsed.hex)
  if (candidate.length !== expected.length) return false
  return timingSafeEqual(candidate, expected)
}

/** True when the stored hash was made with a lower cost than today's. */
export function passwordHashNeedsUpgrade(hash) {
  const parsed = parseStoredHash(hash)
  if (!parsed) return false
  const { N, r, p } = parsed.params
  return N < CURRENT_SCRYPT_PARAMS.N || r < CURRENT_SCRYPT_PARAMS.r || p < CURRENT_SCRYPT_PARAMS.p
}

/**
 * After a successful login: re-hash an old-cost password with the current
 * cost (new salt). Best effort — a failure never blocks the login. Does
 * not touch sessionVersion, so the owner stays signed in everywhere.
 */
export async function upgradePasswordHashIfNeeded(prisma, owner, password) {
  if (!prisma || !owner?.id || !passwordHashNeedsUpgrade(owner.passwordHash)) return false
  try {
    const { salt, hash } = await createPasswordHash(password)
    await prisma.owner.update({ where: { id: owner.id }, data: { passwordSalt: salt, passwordHash: hash } })
    return true
  } catch (error) {
    console.warn('[owner-password] hash upgrade skipped:', error?.code || error?.name || 'error')
    return false
  }
}
