'use client'

import { useActionState, useState } from 'react'
import { Eye, EyeOff, LoaderCircle, Lock } from 'lucide-react'
import { ctaClasses } from '@/components/ui/cta'
import { login } from '../actions'

export function LoginForm({ configured }: { configured: boolean }) {
  const [state, action, pending] = useActionState(login, undefined)
  const [visible, setVisible] = useState(false)

  if (!configured) {
    return (
      <p className="mt-6 rounded-lg border border-border bg-surface p-4 text-sm leading-relaxed text-muted-foreground">
        The admin panel is locked. Set <code className="font-mono text-foreground">ADMIN_PASSWORD</code> (12 or more
        characters) in the server environment, then restart the server.
      </p>
    )
  }

  return (
    <form action={action} className="mt-6 space-y-5">
      <div>
        <label htmlFor="password" className="text-[13px] text-muted-foreground">
          Password
        </label>
        <div className="relative mt-1.5">
          <input
            id="password"
            name="password"
            type={visible ? 'text' : 'password'}
            autoComplete="current-password"
            required
            autoFocus
            aria-invalid={Boolean(state?.error)}
            aria-describedby={state?.error ? 'login-error' : undefined}
            className="h-11 w-full rounded-md border border-input bg-background px-3 pr-11 text-[15px] outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive"
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2"
          >
            {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {state?.error && (
          <p id="login-error" role="alert" className="mt-2 text-sm text-destructive">
            {state.error}
          </p>
        )}
      </div>
      <button type="submit" disabled={pending} className={ctaClasses('solid', 'w-full')}>
        {pending ? <LoaderCircle className="animate-spin" /> : <Lock />}
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}
