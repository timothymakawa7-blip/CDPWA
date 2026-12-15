import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const dummyHash = '00000000000000000000000000000000:' + '0'.repeat(128)

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  return salt + ':' + (await derive(password, salt, 64) as Buffer).toString('hex')
}

export async function matchesPassword(password: string, hash = dummyHash) {
  const [salt, key] = hash.split(':')
  const candidate = await derive(password, salt, 64) as Buffer
  return timingSafeEqual(candidate, Buffer.from(key, 'hex'))
}
