'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  CircleAlert,
  CircleCheck,
  CloudUpload,
  ExternalLink,
  FileText,
  GitCommitHorizontal,
  HardDrive,
  LoaderCircle,
  LogOut,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { ctaClasses } from '@/components/ui/cta'
import { cn } from '@/lib/utils'
import type { StoreInfo } from '@/lib/admin/store'
import type { ParseResult } from '@/lib/resume'
import { SECTION_KEYS, SECTION_LABELS, validateContent, type PortfolioContent, type SectionKey } from '@/lib/portfolio/schema'
import { logout } from '../actions'
import { AboutEditor, CertificationsEditor, ProfileEditor, ServicesEditor, SkillsEditor, TimelineEditor } from './editors'

type Parse =
  | { status: 'idle' }
  | { status: 'parsing'; file: File }
  | { status: 'done'; file: File; result: ParseResult }
  | { status: 'error'; file?: File; error: string }

type Publish =
  | { status: 'idle' }
  | { status: 'publishing' }
  | { status: 'done'; mode: 'local' | 'github'; commitUrl?: string; withResume: boolean }
  | { status: 'error'; error: string; errors?: string[] }

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Ids the editor made up for new items are dropped, so the server derives readable ones. */
function forPublish(c: PortfolioContent): PortfolioContent {
  const clean = <T extends { id: string }>(items: T[]) => items.map((x) => (x.id.startsWith('new-') ? { ...x, id: '' } : x))
  return {
    ...c,
    services: clean(c.services),
    skillCategories: clean(c.skillCategories),
    experience: clean(c.experience),
    education: clean(c.education),
  }
}

async function readJson(res: Response) {
  const body = await res.json().catch(() => ({}))
  if (res.status === 401) throw Object.assign(new Error(body.error ?? 'Your session has expired.'), { expired: true })
  return body
}

export function Dashboard({
  initial,
  source,
  store,
  aiEnabled,
}: {
  initial: PortfolioContent
  source: 'disk' | 'github' | 'build'
  store: StoreInfo
  aiEnabled: boolean
}) {
  const [published, setPublished] = useState(initial)
  const [draft, setDraft] = useState(initial)
  const [version, setVersion] = useState(0) // re-mounts the editors when the draft is replaced wholesale
  const [active, setActive] = useState<SectionKey>('profile')
  const [parse, setParse] = useState<Parse>({ status: 'idle' })
  const [publish, setPublish] = useState<Publish>({ status: 'idle' })
  const [replaceResume, setReplaceResume] = useState(true)
  const [expired, setExpired] = useState(false)

  const changed = useMemo(() => SECTION_KEYS.filter((k) => !same(draft[k], published[k])), [draft, published])
  const problems = useMemo(() => validateContent(draft), [draft])
  const file = parse.status === 'done' ? parse.file : null
  const dirty = changed.length > 0 || (file !== null && replaceResume && publish.status !== 'done')

  // Warn before leaving with unpublished edits.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const replaceDraft = (next: PortfolioContent) => {
    setDraft(next)
    setVersion((v) => v + 1)
  }

  const setSection = <K extends SectionKey>(key: K) => (value: PortfolioContent[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (publish.status !== 'publishing') setPublish({ status: 'idle' })
  }

  async function upload(f: File) {
    setParse({ status: 'parsing', file: f })
    setPublish({ status: 'idle' })
    try {
      const body = new FormData()
      body.append('resume', f)
      const res = await fetch('/api/admin/parse', { method: 'POST', body })
      const data = await readJson(res)
      if (!res.ok) throw new Error(data.error ?? 'The résumé could not be read.')
      const result = data as ParseResult
      replaceDraft(result.draft)
      setParse({ status: 'done', file: f, result })
      setReplaceResume(true)
      setActive(result.found[0] ?? 'profile')
    } catch (err) {
      if ((err as { expired?: boolean }).expired) setExpired(true)
      setParse({ status: 'error', file: f, error: err instanceof Error ? err.message : 'Upload failed.' })
    }
  }

  async function publishDraft() {
    setPublish({ status: 'publishing' })
    try {
      const body = new FormData()
      body.append('content', JSON.stringify(forPublish(draft)))
      const withResume = Boolean(file && replaceResume)
      if (file && replaceResume) body.append('resume', file)
      const res = await fetch('/api/admin/publish', { method: 'POST', body })
      const data = await readJson(res)
      if (!res.ok) {
        setPublish({ status: 'error', error: data.error ?? 'Publishing failed.', errors: data.errors })
        return
      }
      setPublished(data.content)
      replaceDraft(data.content)
      setPublish({ status: 'done', mode: data.mode, commitUrl: data.commitUrl, withResume })
    } catch (err) {
      if ((err as { expired?: boolean }).expired) setExpired(true)
      setPublish({ status: 'error', error: err instanceof Error ? err.message : 'Publishing failed.' })
    }
  }

  const editor = {
    profile: <ProfileEditor value={draft.profile} onChange={setSection('profile')} />,
    about: <AboutEditor value={draft.about} onChange={setSection('about')} />,
    experience: <TimelineEditor kind="experience" value={draft.experience} onChange={setSection('experience')} />,
    education: <TimelineEditor kind="education" value={draft.education} onChange={setSection('education')} />,
    skillCategories: <SkillsEditor value={draft.skillCategories} onChange={setSection('skillCategories')} />,
    certifications: <CertificationsEditor value={draft.certifications} onChange={setSection('certifications')} />,
    services: <ServicesEditor value={draft.services} onChange={setSection('services')} />,
  }[active]

  const fromResume = parse.status === 'done' ? parse.result.found : []

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-md border border-brass/45 font-serif text-sm text-brass">
              {published.profile.name
                .split(' ')
                .map((w) => w[0])
                .join('')
                .slice(0, 2)}
            </span>
            <div className="leading-tight">
              <p className="text-sm font-medium">Portfolio admin</p>
              <p className="text-xs text-muted-foreground">{published.profile.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 text-sm">
            <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              View site <ExternalLink className="size-3.5" />
            </a>
            <form action={logout}>
              <button className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <LogOut className="size-3.5" /> Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-40 pt-10 sm:px-8">
        {expired && (
          <Banner tone="error">
            Your session has expired. <a href="/admin/login" className="link font-medium">Sign in again</a>; your edits on
            this page are lost when you leave it.
          </Banner>
        )}

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[1.875rem] font-medium leading-tight tracking-[-0.015em]">Update from résumé</h1>
            <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-muted-foreground">
              Upload your résumé and every section of the portfolio is filled in from it. Review the result below, edit
              anything, then publish.
            </p>
          </div>
          <dl className="flex flex-wrap gap-2 text-xs">
            <Chip icon={store.mode === 'github' ? GitCommitHorizontal : HardDrive} label={store.mode === 'github' ? 'Publishes to' : 'Saves to'}>
              {store.target}
            </Chip>
            <Chip icon={Sparkles} label="Reading">
              {aiEnabled ? 'AI (DeepSeek) + rules' : 'Rules only'}
            </Chip>
          </dl>
        </div>

        {!store.ready && <Banner tone="error">{store.problem} Until then, the panel can read résumés but not publish.</Banner>}
        {source === 'build' && store.mode === 'github' && store.ready && (
          <Banner tone="warn">The live content could not be fetched from GitHub, so this shows the copy in the current build.</Banner>
        )}

        <Dropzone parse={parse} onFile={upload} />

        {parse.status === 'done' && <ParseSummary result={parse.result} file={parse.file} />}

        <div className="mt-12 grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav aria-label="Sections" className="lg:sticky lg:top-24 lg:self-start">
            <ul className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
              {SECTION_KEYS.map((key) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => setActive(key)}
                    aria-current={active === key ? 'page' : undefined}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm transition-colors',
                      active === key ? 'bg-card font-medium text-foreground shadow-[inset_2px_0_0_var(--brass)]' : 'text-muted-foreground hover:bg-card/60 hover:text-foreground',
                    )}
                  >
                    {SECTION_LABELS[key]}
                    {changed.includes(key) && <span className="size-1.5 rounded-full bg-brass" aria-label="changed" />}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <section aria-labelledby="editor-title" className="min-w-0">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <h2 id="editor-title" className="text-xl font-medium">
                  {SECTION_LABELS[active]}
                </h2>
                {fromResume.includes(active) ? (
                  <span className="rounded-full bg-brass/12 px-2 py-0.5 text-xs font-medium text-brass">From résumé</span>
                ) : parse.status === 'done' ? (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Not in résumé · kept</span>
                ) : null}
              </div>
              {changed.includes(active) && (
                <button
                  type="button"
                  onClick={() => replaceDraft({ ...draft, [active]: published[active] })}
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <RotateCcw className="size-3.5" /> Revert to published
                </button>
              )}
            </div>
            {/* Keyed so list fields re-read their text when the draft is replaced (upload, revert, discard). */}
            <div key={`${active}-${version}`}>{editor}</div>
          </section>
        </div>
      </main>

      <PublishBar
        changed={changed}
        problems={problems}
        publish={publish}
        file={file}
        replaceResume={replaceResume}
        setReplaceResume={setReplaceResume}
        canPublish={store.ready && !expired}
        storeMode={store.mode}
        onDiscard={() => {
          replaceDraft(published)
          setParse({ status: 'idle' })
        }}
        onPublish={publishDraft}
      />
    </>
  )
}

// ---------- Pieces ----------

function Chip({ icon: Icon, label, children }: { icon: typeof Sparkles; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5">
      <Icon className="size-3.5 text-muted-foreground" aria-hidden />
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium text-foreground">{children}</dd>
    </div>
  )
}

function Banner({ tone, children }: { tone: 'error' | 'warn' | 'ok'; children: React.ReactNode }) {
  const Icon = tone === 'ok' ? CircleCheck : CircleAlert
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'mt-6 flex items-start gap-3 rounded-lg border px-4 py-3 text-sm leading-relaxed',
        tone === 'error' && 'border-destructive/40 bg-destructive/[0.06] text-foreground',
        tone === 'warn' && 'border-brass/40 bg-brass/[0.06] text-foreground',
        tone === 'ok' && 'border-brand/40 bg-brand/[0.06] text-foreground',
      )}
    >
      <Icon className={cn('mt-0.5 size-4 shrink-0', tone === 'error' ? 'text-destructive' : tone === 'warn' ? 'text-brass' : 'text-brand')} />
      <div>{children}</div>
    </div>
  )
}

const STEPS = ['Reading the PDF', 'Finding sections and contact details', 'Structuring every section', 'Checking dates and links']

/** Mounted only while a résumé is being read, so it starts from the first step each time. */
function ParsingSteps({ fileName }: { fileName: string }) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 2200)
    return () => clearInterval(id)
  }, [])
  return (
    <>
      <LoaderCircle className="relative size-8 animate-spin text-brass" aria-hidden />
      <p className="relative font-medium" aria-live="polite">
        {STEPS[step]}…
      </p>
      <p className="relative text-sm text-muted-foreground">{fileName}</p>
    </>
  )
}

function Dropzone({ parse, onFile }: { parse: Parse; onFile: (f: File) => void }) {
  const [over, setOver] = useState(false)
  const busy = parse.status === 'parsing'

  const take = (files: FileList | null) => {
    const f = files?.[0]
    if (f && !busy) onFile(f)
  }

  return (
    <div className="mt-8">
      <label
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          take(e.dataTransfer.files)
        }}
        className={cn(
          'group relative flex cursor-pointer flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border border-dashed px-6 py-12 text-center transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40',
          over ? 'border-brass bg-brass/[0.07]' : 'border-input bg-card/60 hover:border-brass/60 hover:bg-card',
          busy && 'pointer-events-none',
        )}
      >
        <div aria-hidden className="bg-blueprint pointer-events-none absolute inset-0 opacity-50" />
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            take(e.target.files)
            e.target.value = ''
          }}
        />
        {busy ? (
          <ParsingSteps fileName={parse.file.name} />
        ) : (
          <>
            <span className="relative flex size-12 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-[color,border-color,transform] duration-500 group-hover:-translate-y-0.5 group-hover:border-brass/50 group-hover:text-brass">
              <CloudUpload className="size-5" strokeWidth={1.5} aria-hidden />
            </span>
            <p className="relative font-medium">
              {parse.status === 'done' ? 'Upload a different résumé' : 'Drop your résumé here, or choose a file'}
            </p>
            <p className="relative text-sm text-muted-foreground">PDF, up to 4 MB. Nothing goes live until you press Publish.</p>
          </>
        )}
      </label>
      {parse.status === 'error' && <Banner tone="error">{parse.error}</Banner>}
    </div>
  )
}

function ParseSummary({ result, file }: { result: ParseResult; file: File }) {
  return (
    <div className="mt-6 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <FileText className="size-4 text-brass" aria-hidden />
          {file.name}
        </span>
        <span className="text-muted-foreground">
          {result.pages} page{result.pages === 1 ? '' : 's'} · {result.characters.toLocaleString()} characters
        </span>
        <span className="text-muted-foreground">Read with {result.method === 'ai' ? 'AI (DeepSeek), checked against rules' : 'the rule-based reader'}</span>
      </div>
      <p className="mt-4 text-[13px] text-muted-foreground">Filled in from the résumé</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {SECTION_KEYS.map((k) => (
          <li
            key={k}
            className={cn(
              'rounded-full border px-3 py-1 text-[13px]',
              result.found.includes(k) ? 'border-brass/40 bg-brass/10 text-foreground' : 'border-border text-muted-foreground line-through decoration-muted-foreground/50',
            )}
          >
            {SECTION_LABELS[k]}
          </li>
        ))}
      </ul>
      {result.warnings.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
            {result.warnings.length} note{result.warnings.length === 1 ? '' : 's'}
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

function PublishBar({
  changed,
  problems,
  publish,
  file,
  replaceResume,
  setReplaceResume,
  canPublish,
  storeMode,
  onDiscard,
  onPublish,
}: {
  changed: SectionKey[]
  problems: string[]
  publish: Publish
  file: File | null
  replaceResume: boolean
  setReplaceResume: (v: boolean) => void
  canPublish: boolean
  storeMode: 'local' | 'github'
  onDiscard: () => void
  onPublish: () => void
}) {
  const pendingResume = Boolean(file && replaceResume)
  const nothingToDo = changed.length === 0 && !pendingResume
  const busy = publish.status === 'publishing'

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/92 backdrop-blur">
      <div className="mx-auto max-w-6xl px-5 py-3 sm:px-8">
        {publish.status === 'error' && (
          <div role="alert" className="mb-3 text-sm">
            <p className="flex items-center gap-2 font-medium text-destructive">
              <CircleAlert className="size-4" /> {publish.error}
            </p>
            {publish.errors && (
              <ul className="mt-1 list-disc pl-11 text-muted-foreground">
                {publish.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {publish.status === 'done' && nothingToDo && (
          <p role="status" className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <CircleCheck className="size-4 text-brand" />
            {publish.mode === 'github' ? (
              <>
                Committed{publish.withResume ? ' with the new résumé PDF' : ''}. The site updates when the redeploy finishes, usually within two minutes.
                {publish.commitUrl && (
                  <a href={publish.commitUrl} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1 font-medium">
                    View commit <ExternalLink className="size-3" />
                  </a>
                )}
              </>
            ) : (
              <>Saved{publish.withResume ? ' with the new résumé PDF' : ''}. The development server has picked up the change.</>
            )}
          </p>
        )}
        {problems.length > 0 && !nothingToDo && publish.status !== 'error' && (
          <details className="mb-3 text-sm">
            <summary className="cursor-pointer text-destructive">
              {problems.length} thing{problems.length === 1 ? '' : 's'} to fix before publishing
            </summary>
            <ul className="mt-1 list-disc pl-5 text-muted-foreground">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </details>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <span className="text-muted-foreground">
              {changed.length === 0 ? 'No unpublished changes' : `${changed.length} section${changed.length === 1 ? '' : 's'} changed: ${changed.map((k) => SECTION_LABELS[k]).join(', ')}`}
            </span>
            {file && (
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={replaceResume} onChange={(e) => setReplaceResume(e.target.checked)} className="size-4 accent-[var(--brass)]" />
                Use this PDF as the downloadable résumé
              </label>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onDiscard} disabled={nothingToDo || busy} className={ctaClasses('outline', 'h-10')}>
              Discard
            </button>
            <button
              type="button"
              onClick={onPublish}
              disabled={nothingToDo || busy || problems.length > 0 || !canPublish}
              className={ctaClasses('solid', 'h-10')}
            >
              {busy ? <LoaderCircle className="animate-spin" /> : storeMode === 'github' ? <GitCommitHorizontal /> : <HardDrive />}
              {busy ? 'Publishing…' : 'Publish'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
