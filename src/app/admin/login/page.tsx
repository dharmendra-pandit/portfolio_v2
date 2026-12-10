import { redirect } from 'next/navigation'
import { adminConfigured, isAdmin } from '@/lib/admin/session'
import { LoginForm } from './login-form'

export default async function LoginPage() {
  if (await isAdmin()) redirect('/admin')

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center px-5 py-16">
      <div aria-hidden className="bg-blueprint pointer-events-none absolute inset-0 -z-10 opacity-70" />
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-7 shadow-[0_30px_60px_-40px_rgba(13,34,51,0.45)]">
        <p className="text-[13px] text-muted-foreground">Portfolio</p>
        <h1 className="mt-1 text-2xl font-medium tracking-[-0.01em]">Admin sign-in</h1>
        <span aria-hidden className="mt-4 block h-[2px] w-10 rounded-full bg-brass" />
        <LoginForm configured={adminConfigured()} />
      </div>
    </main>
  )
}
