// Admin sign-in: one password (ADMIN_PASSWORD), one signed, HttpOnly cookie.
// The cookie holds only an expiry time and an HMAC of it, so there is nothing to
// store server-side, and changing the password signs every session out.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { cookies, headers } from 'next/headers'

export const SESSION_COOKIE = 'portfolio_admin'
const SESSION_SECONDS = 8 * 60 * 60

const password = () => process.env.ADMIN_PASSWORD ?? ''

/** The panel stays locked until a password of at least 12 characters is configured. */
export const adminConfigured = () => password().length >= 12

const signingKey = () =>
  createHash('sha256').update(`portfolio-admin\0${process.env.ADMIN_SESSION_SECRET ?? ''}\0${password()}`).digest()

const sign = (expires: number) => createHmac('sha256', signingKey()).update(`admin.${expires}`).digest('base64url')

const sameBytes = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b)

export function checkPassword(input: string) {
  if (!adminConfigured()) return false
  const digest = (s: string) => createHash('sha256').update(s).digest()
  return sameBytes(digest(input), digest(password()))
}

export function verifyToken(token: string | undefined) {
  if (!token || !adminConfigured()) return false
  const [expires, mac = ''] = token.split('.')
  const exp = Number(expires)
  if (!Number.isSafeInteger(exp) || exp * 1000 < Date.now()) return false
  return sameBytes(Buffer.from(sign(exp)), Buffer.from(mac))
}

export async function createSession() {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS
  const store = await cookies()
  store.set(SESSION_COOKIE, `${expires}.${sign(expires)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_SECONDS,
  })
}

export async function destroySession() {
  ;(await cookies()).delete(SESSION_COOKIE)
}

export async function isAdmin() {
  return verifyToken((await cookies()).get(SESSION_COOKIE)?.value)
}

/**
 * Guard for admin route handlers: a valid session, and a same-origin request
 * (defence in depth on top of the SameSite=Strict cookie). Returns a response to
 * send back when the request is refused, or null when it may proceed.
 */
export async function refuseUnlessAdmin(request: Request): Promise<Response | null> {
  const origin = request.headers.get('origin')
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  if (origin && host && new URL(origin).host !== host) {
    return Response.json({ error: 'Cross-site request refused.' }, { status: 403 })
  }
  if (!(await isAdmin())) return Response.json({ error: 'Your session has expired. Sign in again.' }, { status: 401 })
  return null
}

// ---------- Brute-force protection for the sign-in form (best effort, per instance) ----------

const WINDOW_MS = 15 * 60 * 1000
const MAX_FAILURES = 5
const failures = new Map<string, number[]>()

export async function clientIp() {
  const h = await headers()
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'local'
}

export function tooManyFailures(ip: string) {
  const recent = (failures.get(ip) ?? []).filter((t) => Date.now() - t < WINDOW_MS)
  failures.set(ip, recent)
  return recent.length >= MAX_FAILURES
}

export function recordFailure(ip: string) {
  failures.set(ip, [...(failures.get(ip) ?? []), Date.now()])
  if (failures.size > 1000) failures.delete(failures.keys().next().value!)
}
