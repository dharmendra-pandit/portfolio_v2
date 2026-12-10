'use client'

import { useId, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'

const control =
  'w-full rounded-md border border-input bg-background px-3 text-[14px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 disabled:opacity-60'

interface BaseProps {
  label: string
  hint?: string
  className?: string
}

function Label({ id, label, hint }: { id: string; label: string; hint?: string }) {
  return (
    <span className="flex items-baseline justify-between gap-3">
      <label htmlFor={id} className="text-[13px] text-muted-foreground">
        {label}
      </label>
      {hint && <span className="text-xs text-muted-foreground/80">{hint}</span>}
    </span>
  )
}

export function TextField({
  label,
  hint,
  className,
  value,
  onChange,
  type = 'text',
  placeholder,
  inputMode,
}: BaseProps & {
  value: string
  onChange: (v: string) => void
  type?: 'text' | 'email' | 'url' | 'tel'
  placeholder?: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
}) {
  const id = useId()
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label id={id} label={label} hint={hint} />
      <input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        onChange={(e) => onChange(e.target.value)}
        className={cn(control, 'h-10')}
      />
    </div>
  )
}

export function AreaField({
  label,
  hint,
  className,
  value,
  onChange,
  rows = 3,
  placeholder,
}: BaseProps & { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  const id = useId()
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label id={id} label={label} hint={hint} />
      <textarea
        id={id}
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={cn(control, 'field-sizing-content min-h-20 py-2 leading-relaxed')}
      />
    </div>
  )
}

/** Comma-separated list. Keeps the raw text while typing, so trailing commas and spaces survive. */
export function ListField({
  label,
  hint = 'Separate with commas',
  className,
  value,
  onChange,
}: BaseProps & { value: string[]; onChange: (v: string[]) => void }) {
  const id = useId()
  const [raw, setRaw] = useState(value.join(', '))
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label id={id} label={label} hint={hint} />
      <textarea
        id={id}
        value={raw}
        rows={2}
        onChange={(e) => {
          setRaw(e.target.value)
          onChange(
            e.target.value
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          )
        }}
        onBlur={() => setRaw(value.join(', '))}
        className={cn(control, 'field-sizing-content min-h-16 py-2 leading-relaxed')}
      />
    </div>
  )
}

/** A month as 'YYYY-MM'. With `allowCurrent`, an empty value means "current" and is shown as a checkbox. */
export function MonthField({
  label,
  className,
  value,
  onChange,
  allowCurrent,
  currentLabel = 'Current',
}: BaseProps & {
  value: string | null
  onChange: (v: string | null) => void
  allowCurrent?: boolean
  currentLabel?: string
}) {
  const id = useId()
  const isCurrent = allowCurrent && value === null
  return (
    <div className={cn('space-y-1.5', className)}>
      <span className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] text-muted-foreground">
          {label}
        </label>
        {allowCurrent && (
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={isCurrent}
              onChange={(e) => onChange(e.target.checked ? null : '')}
              className="size-3.5 accent-[var(--brass)]"
            />
            {currentLabel}
          </label>
        )}
      </span>
      <input
        id={id}
        type="month"
        placeholder="YYYY-MM"
        value={value ?? ''}
        disabled={isCurrent}
        onChange={(e) => onChange(e.target.value)}
        className={cn(control, 'h-10 tabular-nums')}
      />
    </div>
  )
}

export function SelectField({
  label,
  className,
  value,
  onChange,
  options,
}: BaseProps & { value: string; onChange: (v: string) => void; options: string[] }) {
  const id = useId()
  const all = value && !options.includes(value) ? [value, ...options] : options
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label id={id} label={label} />
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={cn(control, 'h-10')}>
        <option value="">—</option>
        {all.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  )
}

/** One item in an editable list, with move and remove controls. */
export function ItemCard({
  title,
  index,
  count,
  onMove,
  onRemove,
  children,
}: {
  title: string
  index: number
  count: number
  onMove: (to: number) => void
  onRemove: () => void
  children: React.ReactNode
}) {
  const icon =
    'flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-30'
  return (
    <li className="rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
        <p className="truncate text-sm font-medium">{title}</p>
        <div className="flex shrink-0 items-center">
          <button type="button" className={icon} disabled={index === 0} onClick={() => onMove(index - 1)} aria-label={`Move ${title} up`}>
            <ArrowUp className="size-4" />
          </button>
          <button type="button" className={icon} disabled={index === count - 1} onClick={() => onMove(index + 1)} aria-label={`Move ${title} down`}>
            <ArrowDown className="size-4" />
          </button>
          <button type="button" className={cn(icon, 'hover:text-destructive')} onClick={onRemove} aria-label={`Remove ${title}`}>
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>
      <div className="grid gap-4 p-4 sm:grid-cols-2">{children}</div>
    </li>
  )
}

export function AddButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-input px-4 py-3 text-sm text-muted-foreground transition-colors hover:border-brass/60 hover:bg-brass/[0.05] hover:text-foreground"
    >
      <Plus className="size-4" />
      {children}
    </button>
  )
}

/** Immutable list helpers for the editors. */
export const listOps = <T,>(items: T[], set: (next: T[]) => void) => ({
  update: (i: number, patch: Partial<T>) => set(items.map((item, j) => (j === i ? { ...item, ...patch } : item))),
  remove: (i: number) => set(items.filter((_, j) => j !== i)),
  move: (from: number, to: number) => {
    const next = [...items]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    set(next)
  },
  add: (item: T) => set([...items, item]),
})
