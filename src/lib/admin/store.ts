// Where published content goes.
//
//   local   Writes src/data/portfolio.json (and the résumé PDF under public/) on this
//           machine. The default for `next dev`; the dev server picks the change up at once.
//   github  Commits the same files to the repository in a single commit. The default in
//           production: hosts such as Vercel redeploy on push, so the static site rebuilds
//           with the new content and stays fully static.

import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import bundled from '@/data/portfolio.json'
import { normalizeContent, type PortfolioContent } from '@/lib/portfolio/schema'

export const CONTENT_PATH = 'src/data/portfolio.json'

export type StoreMode = 'local' | 'github'

export interface StoreInfo {
  mode: StoreMode
  /** Human-readable destination, e.g. 'owner/repo @ main' or 'src/data/portfolio.json'. */
  target: string
  ready: boolean
  problem?: string
}

export interface SaveResult {
  mode: StoreMode
  files: string[]
  commitUrl?: string
}

const github = () => ({
  repo: process.env.ADMIN_GITHUB_REPO ?? '',
  branch: process.env.ADMIN_GITHUB_BRANCH || 'main',
  token: process.env.ADMIN_GITHUB_TOKEN || process.env.GITHUB_TOKEN || '',
})

export function storeMode(): StoreMode {
  const m = process.env.ADMIN_STORAGE
  if (m === 'local' || m === 'github') return m
  return process.env.NODE_ENV === 'production' ? 'github' : 'local'
}

export function storeInfo(): StoreInfo {
  if (storeMode() === 'local') return { mode: 'local', target: CONTENT_PATH, ready: true }
  const { repo, branch, token } = github()
  const problem = !/^[\w.-]+\/[\w.-]+$/.test(repo)
    ? 'Set ADMIN_GITHUB_REPO to "owner/repository" to publish from this deployment.'
    : !token
      ? 'Set ADMIN_GITHUB_TOKEN to a token that can write to the repository contents.'
      : undefined
  return { mode: 'github', target: repo ? `${repo} @ ${branch}` : 'GitHub (not configured)', ready: !problem, problem }
}

// ---------- GitHub REST helpers ----------

async function gh<T>(endpoint: string, init?: { method?: string; body?: unknown; raw?: boolean }): Promise<T> {
  const { repo, token } = github()
  const res = await fetch(`https://api.github.com/repos/${repo}${endpoint}`, {
    method: init?.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: init?.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`GitHub ${init?.method ?? 'GET'} ${endpoint} failed (${res.status}): ${detail.slice(0, 200)}`)
  }
  return (init?.raw ? res.text() : res.json()) as Promise<T>
}

/** One commit containing every file, so content and résumé never go live out of step. */
async function commitFiles(files: { path: string; bytes: Uint8Array }[], message: string) {
  const { branch } = github()
  const ref = await gh<{ object: { sha: string } }>(`/git/ref/heads/${encodeURIComponent(branch)}`)
  const parent = await gh<{ tree: { sha: string } }>(`/git/commits/${ref.object.sha}`)
  const tree = await Promise.all(
    files.map(async (f) => {
      const blob = await gh<{ sha: string }>('/git/blobs', {
        method: 'POST',
        body: { content: Buffer.from(f.bytes).toString('base64'), encoding: 'base64' },
      })
      return { path: f.path, mode: '100644', type: 'blob', sha: blob.sha }
    }),
  )
  const newTree = await gh<{ sha: string }>('/git/trees', { method: 'POST', body: { base_tree: parent.tree.sha, tree } })
  const commit = await gh<{ sha: string; html_url: string }>('/git/commits', {
    method: 'POST',
    body: { message, tree: newTree.sha, parents: [ref.object.sha] },
  })
  // Not forced: if someone pushed in the meantime this fails rather than overwriting their work.
  await gh(`/git/refs/heads/${encodeURIComponent(branch)}`, { method: 'PATCH', body: { sha: commit.sha, force: false } })
  return commit.html_url
}

// ---------- Public API ----------

/**
 * The latest published content: the file on disk (local), the file on the branch
 * (github, so an edit shows here before the redeploy finishes), or, failing those,
 * the copy bundled into this build.
 */
export async function readContent(): Promise<{ content: PortfolioContent; source: 'disk' | 'github' | 'build' }> {
  try {
    if (storeMode() === 'local') {
      const text = await readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), CONTENT_PATH), 'utf8')
      return { content: normalizeContent(JSON.parse(text)), source: 'disk' }
    }
    if (storeInfo().ready) {
      const { branch } = github()
      const text = await gh<string>(`/contents/${CONTENT_PATH}?ref=${encodeURIComponent(branch)}`, { raw: true })
      return { content: normalizeContent(JSON.parse(text)), source: 'github' }
    }
  } catch (err) {
    console.error('[admin] could not read live content, using the bundled copy', err)
  }
  return { content: normalizeContent(bundled), source: 'build' }
}

export async function saveContent(content: PortfolioContent, resume?: { path: string; bytes: Uint8Array }) {
  const json = new TextEncoder().encode(`${JSON.stringify(content, null, 2)}\n`)
  const files = [{ path: CONTENT_PATH, bytes: json }, ...(resume ? [resume] : [])]

  if (storeMode() === 'local') {
    for (const f of files) await writeFile(path.join(/*turbopackIgnore: true*/ process.cwd(), f.path), f.bytes)
    return { mode: 'local', files: files.map((f) => f.path) } satisfies SaveResult
  }

  const info = storeInfo()
  if (!info.ready) throw new Error(info.problem)
  const message = resume
    ? `content: update portfolio and résumé from the admin panel`
    : `content: update portfolio from the admin panel`
  const commitUrl = await commitFiles(files, message)
  return { mode: 'github', files: files.map((f) => f.path), commitUrl } satisfies SaveResult
}
