'use server'

import { redirect } from 'next/navigation'
import {
  adminConfigured,
  checkPassword,
  clientIp,
  createSession,
  destroySession,
  recordFailure,
  tooManyFailures,
} from '@/lib/admin/session'

export type LoginState = { error: string } | undefined

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!adminConfigured()) {
    return { error: 'The admin panel is locked: set ADMIN_PASSWORD (12 or more characters) on the server, then restart it.' }
  }
  const ip = await clientIp()
  if (tooManyFailures(ip)) return { error: 'Too many failed attempts. Wait 15 minutes and try again.' }

  const password = formData.get('password')
  if (typeof password !== 'string' || !checkPassword(password)) {
    recordFailure(ip)
    return { error: 'That password is not correct.' }
  }
  await createSession()
  redirect('/admin')
}

export async function logout() {
  await destroySession()
  redirect('/admin/login')
}
