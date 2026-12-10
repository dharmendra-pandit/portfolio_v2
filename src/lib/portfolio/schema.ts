// Shape of the editable portfolio content (src/data/portfolio.json), plus the
// normalisation and validation every write goes through. Pure TypeScript with no
// Node or browser APIs, so the site, the résumé parser and the admin editor share it.

export const LINK_KEYS = ['github', 'linkedin', 'x', 'leetcode', 'kaggle', 'dockerhub'] as const
export type LinkKey = (typeof LINK_KEYS)[number]
export type Links = Record<LinkKey, string>

export interface Profile {
  name: string
  role: string
  headline: string
  focus: string
  location: string
  email: string
  phone: string
  /** Public path of the downloadable résumé, e.g. '/resume.pdf'. */
  resume: string
  links: Links
  availability: string
  cgpa: number | null
}

export interface Service {
  id: string
  title: string
  desc: string
}

export interface SkillCategory {
  id: string
  title: string
  skills: string[]
}

/** Dates are 'YYYY-MM'; `end: null` means the entry is current. */
export interface TimelineEntry {
  id: string
  start: string
  end: string | null
  title: string
  /** Short form of the title, used where space is tight (education). */
  short?: string
  org: string
  monogram: string
  type: string
  mode: string | null
  place: string
  description: string
  skills: string[]
}

export interface Certification {
  title: string
  issuer: string
  date: string
}

export interface PortfolioContent {
  profile: Profile
  about: string[]
  services: Service[]
  skillCategories: SkillCategory[]
  experience: TimelineEntry[]
  education: TimelineEntry[]
  certifications: Certification[]
}

export const SECTION_KEYS = [
  'profile',
  'about',
  'experience',
  'education',
  'skillCategories',
  'certifications',
  'services',
] as const satisfies readonly (keyof PortfolioContent)[]
export type SectionKey = (typeof SECTION_KEYS)[number]

export const SECTION_LABELS: Record<SectionKey, string> = {
  profile: 'Profile',
  about: 'About',
  experience: 'Experience',
  education: 'Education',
  skillCategories: 'Skills',
  certifications: 'Certifications',
  services: 'Practice areas',
}

// ---------- Small coercion helpers ----------

const LIMITS = { short: 160, medium: 400, long: 1500, items: 40, skills: 60 }

export const str = (v: unknown, max = LIMITS.medium) =>
  typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, max) : ''

const list = <T>(v: unknown, map: (item: unknown, i: number) => T | null, max = LIMITS.items): T[] =>
  (Array.isArray(v) ? v : [])
    .slice(0, max * 2)
    .map(map)
    .filter((x): x is T => x !== null)
    .slice(0, max)

const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

export const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'item'

/** Removes duplicates case-insensitively, keeping the first spelling. */
export const uniq = (items: string[]) => {
  const seen = new Set<string>()
  return items.filter((s) => {
    const k = s.toLowerCase()
    if (!s || seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** Gives each item a unique id, suffixing repeats: 'backend', 'backend-2'. */
function uniqueIds<T extends { id: string }>(items: T[]): T[] {
  const used = new Map<string, number>()
  return items.map((item) => {
    const n = (used.get(item.id) ?? 0) + 1
    used.set(item.id, n)
    return n === 1 ? item : { ...item, id: `${item.id}-${n}` }
  })
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/**
 * Reads the many ways résumés write a month into 'YYYY-MM':
 * '2023-07', '2023/7', '07/2023', 'Jul 2023', 'July, 2023', '2023' (→ January).
 * Returns null for 'Present'/'Current' and for anything unreadable.
 */
export function toYearMonth(v: unknown): string | null {
  const s = str(v, 40).toLowerCase()
  if (!s || /present|current|now|ongoing|till date|to date/.test(s)) return null
  const pad = (m: number) => String(m).padStart(2, '0')
  let m: RegExpMatchArray | null
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})(?:[-/.]\d{1,2})?$/))) return +m[2] >= 1 && +m[2] <= 12 ? `${m[1]}-${pad(+m[2])}` : null
  if ((m = s.match(/^(\d{1,2})[-/.](\d{4})$/))) return +m[1] >= 1 && +m[1] <= 12 ? `${m[2]}-${pad(+m[1])}` : null
  if ((m = s.match(/([a-z]{3})[a-z]*\.?,?\s*'?(\d{4}|\d{2})\b/))) {
    const month = MONTHS.indexOf(m[1])
    const year = m[2].length === 2 ? `20${m[2]}` : m[2]
    if (month >= 0) return `${year}-${pad(month + 1)}`
  }
  if ((m = s.match(/^(\d{4})$/))) return `${m[1]}-01`
  return null
}

export const isYearMonth = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s)

const CORPORATE = /^(of|the|and|for|at|pvt\.?|private|ltd\.?|limited|inc\.?|llc|llp|co\.?|corp\.?|&)$/i

/** 'Hostro Ventures Private Limited' → 'HV', 'BrandThink' → 'BT', 'Google' → 'GO'. */
export function monogramFor(org: string) {
  const words = org.split(/[\s,()/-]+/).filter((w) => w && !CORPORATE.test(w))
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  const word = words[0] ?? org
  const capitals = word.match(/\p{Lu}/gu)
  if (capitals && capitals.length >= 2 && word !== word.toUpperCase()) return capitals.slice(0, 2).join('')
  return word.slice(0, 2).toUpperCase() || '··'
}

// Known categories keep stable ids, so the site can give them their own icons.
const CATEGORY_IDS: [RegExp, string][] = [
  [/language|programming/i, 'languages'],
  [/front.?end|\bui\b|web dev/i, 'frontend'],
  [/back.?end|server|\bapi/i, 'backend'],
  [/\bai\b|machine|\bml\b|deep learning|generative|llm|data science|nlp/i, 'ai-ml'],
  [/devops|cloud|infra|deploy/i, 'devops'],
  [/database|storage|\bdb/i, 'databases'],
  [/algorithm|\bdsa\b|data structure|problem/i, 'dsa'],
  [/tool|software|platform/i, 'tools'],
]

const SERVICE_IDS: [RegExp, string][] = [
  [/\bai\b|machine|\bml\b|llm|generative|intelligence/i, 'genai'],
  [/devops|cloud|infra|deploy|platform/i, 'devops'],
  [/front.?end|\bui\b|interface|design/i, 'frontend'],
  [/back.?end|server|\bapi|system/i, 'backend'],
  [/data|analytics/i, 'data'],
]

const idFrom = (title: string, table: [RegExp, string][]) => table.find(([re]) => re.test(title))?.[1] ?? slug(title)

// ---------- Normalisation ----------

const EMPTY_LINKS: Links = { github: '', linkedin: '', x: '', leetcode: '', kaggle: '', dockerhub: '' }

/** Accepts 'github.com/me' or 'https://…'; drops anything that is not an http(s) URL. */
export function normalizeUrl(v: unknown) {
  let s = str(v, 300)
  if (!s) return ''
  if (!/^[a-z]+:\/\//i.test(s)) s = `https://${s.replace(/^\/+/, '')}`
  try {
    const url = new URL(s)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString().replace(/\/$/, '') : ''
  } catch {
    return ''
  }
}

function normalizeProfile(v: unknown): Profile {
  const p = record(v)
  const links = record(p.links)
  const cgpa = typeof p.cgpa === 'number' ? p.cgpa : Number.parseFloat(str(p.cgpa, 10))
  return {
    name: str(p.name, 80),
    role: str(p.role, 80),
    headline: str(p.headline, 220),
    focus: str(p.focus, LIMITS.short),
    location: str(p.location, 120),
    email: str(p.email, 120).toLowerCase(),
    phone: str(p.phone, 40),
    resume: str(p.resume, 120),
    links: Object.fromEntries(LINK_KEYS.map((k) => [k, normalizeUrl(links[k])])) as Links,
    availability: str(p.availability, 240),
    cgpa: Number.isFinite(cgpa) && cgpa > 0 && cgpa <= 10 ? Math.round(cgpa * 100) / 100 : null,
  }
}

function normalizeEntry(v: unknown, i: number): TimelineEntry | null {
  const e = record(v)
  const title = str(e.title, LIMITS.short)
  const org = str(e.org, LIMITS.short)
  if (!title && !org) return null
  const start = toYearMonth(e.start) ?? ''
  const end = e.end === null || e.end === undefined || e.end === '' ? null : toYearMonth(e.end)
  const short = str(e.short, 80)
  return {
    id: slug(str(e.id, 48) || `${org || title}-${start || i}`),
    start,
    end,
    title,
    ...(short ? { short } : {}),
    org,
    monogram: str(e.monogram, 3).toUpperCase() || monogramFor(org || title),
    type: str(e.type, 60),
    mode: str(e.mode, 40) || null,
    place: str(e.place, 120),
    description: str(e.description, LIMITS.long),
    skills: uniq(list(e.skills, (s) => str(s, 60) || null, LIMITS.skills)),
  }
}

/** Current entries first, then by start date, newest first. */
const byRecency = (a: TimelineEntry, b: TimelineEntry) =>
  Number(b.end === null) - Number(a.end === null) || b.start.localeCompare(a.start)

/**
 * Coerces untrusted input (model output, a request body, a hand-edited file) into
 * well-formed content: trims and caps strings, normalises dates and URLs, fills in
 * ids and monograms, removes duplicates and drops empty items. Never throws.
 */
export function normalizeContent(input: unknown): PortfolioContent {
  const c = record(input)
  return {
    profile: normalizeProfile(c.profile),
    about: list(c.about, (p) => str(p, LIMITS.long) || null, 6),
    services: uniqueIds(
      list(c.services, (v) => {
        const s = record(v)
        const title = str(s.title, 80)
        const desc = str(s.desc, LIMITS.medium)
        return title ? { id: str(s.id, 48) ? slug(str(s.id, 48)) : idFrom(title, SERVICE_IDS), title, desc } : null
      }, 6),
    ),
    skillCategories: uniqueIds(
      list(c.skillCategories, (v) => {
        const cat = record(v)
        const title = str(cat.title, 80)
        const skills = uniq(list(cat.skills, (s) => str(s, 60) || null, LIMITS.skills))
        return title && skills.length
          ? { id: str(cat.id, 48) ? slug(str(cat.id, 48)) : idFrom(title, CATEGORY_IDS), title, skills }
          : null
      }, 14),
    ),
    experience: uniqueIds(list(c.experience, normalizeEntry)).sort(byRecency),
    education: uniqueIds(list(c.education, normalizeEntry)).sort(byRecency),
    certifications: list(c.certifications, (v) => {
      const cert = record(v)
      const title = str(cert.title, LIMITS.short)
      return title ? { title, issuer: str(cert.issuer, 100), date: str(cert.date, 20) } : null
    }),
  }
}

export const emptyContent = (): PortfolioContent => ({
  profile: normalizeProfile({ links: EMPTY_LINKS }),
  about: [],
  services: [],
  skillCategories: [],
  experience: [],
  education: [],
  certifications: [],
})

// ---------- Validation (run before anything is published) ----------

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const RESUME_PATH = /^\/[\w.-]+\.pdf$/i

/** Problems that would break the site if published. Empty when the content is fine. */
export function validateContent(c: PortfolioContent): string[] {
  const errors: string[] = []
  const p = c.profile
  if (!p.name) errors.push('Profile: name is required.')
  if (!p.role) errors.push('Profile: role is required.')
  if (!p.headline) errors.push('Profile: headline is required.')
  if (!EMAIL.test(p.email)) errors.push('Profile: a valid email address is required.')
  if (p.resume && !RESUME_PATH.test(p.resume)) errors.push('Profile: résumé path must look like /resume.pdf.')

  const entries = (label: string, items: TimelineEntry[]) =>
    items.forEach((e, i) => {
      const name = `${label} #${i + 1}${e.org ? ` (${e.org})` : ''}`
      if (!e.title) errors.push(`${name}: title is required.`)
      if (!e.org) errors.push(`${name}: organisation is required.`)
      if (!isYearMonth(e.start)) errors.push(`${name}: start date must be a month, like 2024-06.`)
      if (e.end !== null && !isYearMonth(e.end)) errors.push(`${name}: end date must be a month, or marked current.`)
      if (isYearMonth(e.start) && e.end && e.end < e.start) errors.push(`${name}: end date is before the start date.`)
    })
  entries('Experience', c.experience)
  entries('Education', c.education)
  if (!c.about.length) errors.push('About: add at least one paragraph.')
  return errors
}
