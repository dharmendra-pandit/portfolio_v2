// Rule-based résumé reader. It needs no API key and never invents anything: it
// finds the contact block, splits the text at familiar section headings, and reads
// dated entries, skill lists and certifications. The AI parser is more flexible;
// this one is the fallback, and the source of truth for contact details and links.

import { normalizeContent, normalizeUrl, uniq, type LinkKey, type PortfolioContent } from '@/lib/portfolio/schema'

type Section = 'about' | 'experience' | 'education' | 'skills' | 'certifications' | 'projects' | 'other'

const HEADINGS: [RegExp, Section][] = [
  [/^(professional |career |personal )?(summary|objective|profile|about( me)?|overview)$/, 'about'],
  [/^((work|professional|employment|industry|relevant) )?(experience|history)$|^employment$|^internships?$/, 'experience'],
  [/^(education|academics?|academic (background|details|qualifications?)|qualifications?)$/, 'education'],
  [/^((technical|core|key|professional) )?(skills|competencies|technologies|tech stack|expertise)( (and|&) tools)?$/, 'skills'],
  [/^(certifications?|certificates?|licen[cs]es?( (and|&) certifications?)?|courses( (and|&) certifications?)?)$/, 'certifications'],
  [/^((personal|academic|key|selected) )?projects?$/, 'projects'],
  [
    /^(achievements?|awards?( (and|&) achievements?)?|honou?rs|accomplishments|interests|hobbies|languages|volunteering|publications|extra.?curricular( activities)?|positions? of responsibility|leadership|references|declaration)$/,
    'other',
  ],
]

const BULLET = /^[\s•●○◦▪■□►▸‣⁃∙·*–—-]+\s*/
const IS_BULLET = /^[•●○◦▪■□►▸‣⁃∙·*–—-]/
const ROLE_WORDS =
  /\b(engineer|developer|intern|internship|manager|analyst|designer|lead|consultant|scientist|architect|specialist|associate|trainee|administrator|programmer|founder|head|director|officer|researcher|assistant|freelancer?)\b/i

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?'
const DATE = `(?:${MONTH}\\s*,?\\s*'?\\d{4}|\\d{1,2}[/.-]\\d{4}|\\d{4}[/.-]\\d{1,2}|\\d{4})`
const RANGE = new RegExp(`(${DATE})\\s*(?:–|—|-|to|till|until)\\s*(${DATE}|present|current|now|ongoing|till date|to date)`, 'i')

const headingOf = (line: string): Section | null => {
  const key = line.toLowerCase().replace(/[^a-z&\s.-]/g, '').replace(/\s+/g, ' ').trim()
  if (!key || key.length > 45) return null
  return HEADINGS.find(([re]) => re.test(key))?.[1] ?? null
}

const titleCase = (s: string) =>
  s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase()) : s

/** Splits on commas that are not inside brackets: 'AWS (EC2, S3), Git' → ['AWS (EC2, S3)', 'Git']. */
function splitList(s: string) {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(' || ch === '[') depth++
    if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1)
    if ((ch === ',' || ch === ';' || ch === '|' || ch === '•') && depth === 0) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out.map((x) => x.replace(BULLET, '').replace(/\.$/, '').trim()).filter((x) => x.length > 1 && x.length < 60)
}

// ---------- Links and contact details ----------

export function classifyLink(raw: string): LinkKey | null {
  const url = normalizeUrl(raw)
  if (!url) return null
  const { hostname, pathname } = new URL(url)
  const host = hostname.replace(/^www\./, '')
  const parts = pathname.split('/').filter(Boolean)
  if (host === 'github.com' && parts.length === 1) return 'github'
  if (host.endsWith('linkedin.com') && parts[0] === 'in' && parts[1]) return 'linkedin'
  if ((host === 'x.com' || host === 'twitter.com') && parts.length === 1) return 'x'
  if (host === 'leetcode.com' && parts.length >= 1 && parts[0] !== 'problems') return 'leetcode'
  if (host === 'kaggle.com' && parts.length === 1) return 'kaggle'
  if (host === 'hub.docker.com' && parts.length >= 1) return 'dockerhub'
  return null
}

const URL_IN_TEXT = /\b(?:https?:\/\/)?(?:www\.)?(?:github\.com|linkedin\.com\/in|x\.com|twitter\.com|leetcode\.com|kaggle\.com|hub\.docker\.com)\/[\w./-]+/gi

function findLinks(text: string, annotations: string[]) {
  const links: Partial<Record<LinkKey, string>> = {}
  for (const raw of [...annotations, ...(text.match(URL_IN_TEXT) ?? [])]) {
    const key = classifyLink(raw)
    if (key && !links[key]) links[key] = normalizeUrl(raw)
  }
  return links
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/
const PHONE = /(?:\+\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,6}/

function formatPhone(raw: string) {
  const digits = raw.replace(/[^\d+]/g, '')
  const m = digits.match(/^\+91(\d{5})(\d{5})$/) // Indian mobile: +91 62042 98947
  return m ? `+91 ${m[1]} ${m[2]}` : raw.replace(/\s+/g, ' ').trim()
}

// ---------- Section readers ----------

interface DatedBlock {
  head: string[]
  start: string
  end: string
  bullets: string[]
  lines: string[]
}

/** Groups a section's lines into entries, each opened by a line carrying a date range. */
function datedBlocks(lines: string[]): DatedBlock[] {
  const blocks: DatedBlock[] = []
  let pending: string[] = [] // non-bullet lines seen before a date line: they may be its heading
  for (const line of lines) {
    const m = line.match(RANGE)
    if (m && m.index !== undefined) {
      const left = line.slice(0, m.index).replace(/[\s|,–—:-]+$/, '').trim()
      const right = line.slice(m.index + m[0].length).replace(/^[\s|,–—:-]+/, '').trim()
      const head = left ? [left] : pending.slice(-2)
      if (!left && blocks.length) {
        // The heading lines were collected into the previous entry; take them back.
        const prev = blocks[blocks.length - 1]
        prev.lines = prev.lines.slice(0, prev.lines.length - head.length)
      }
      blocks.push({ head: right ? [...head, right] : head, start: m[1], end: m[2], bullets: [], lines: [] })
      pending = []
      continue
    }
    const block = blocks[blocks.length - 1]
    if (IS_BULLET.test(line)) {
      if (block) block.bullets.push(line.replace(BULLET, ''))
      pending = []
    } else {
      if (block) block.lines.push(line)
      pending.push(line)
    }
  }
  return blocks
}

const splitHead = (s: string) =>
  s
    .split(/\s+[|–—@]\s+|\s+-\s+|\s+at\s+/i)
    .map((x) => x.trim())
    .filter(Boolean)

/** 'JECRC University, Jaipur' → org 'JECRC University', place 'Jaipur'. */
function orgAndPlace(s: string) {
  const i = s.indexOf(', ')
  return i > 0 ? { org: s.slice(0, i), place: s.slice(i + 2) } : { org: s, place: '' }
}

function readExperience(lines: string[], vocabulary: string[]) {
  return datedBlocks(lines).map((b) => {
    const parts = b.head.flatMap(splitHead).concat(b.lines.slice(0, 1).flatMap(splitHead))
    const titleIdx = parts.findIndex((p) => ROLE_WORDS.test(p))
    const title = parts[titleIdx] ?? parts[0] ?? ''
    const rest = parts.filter((_, i) => i !== (titleIdx === -1 ? 0 : titleIdx))
    const { org, place } = orgAndPlace(rest[0] ?? '')
    const all = [...b.head, ...b.lines, ...b.bullets].join(' ')
    const stack = all.match(/(?:tech(?:nologies| stack)?|tools|stack)\s*:\s*([^.\n]+)/i)?.[1]
    const skills = stack
      ? splitList(stack)
      : vocabulary.filter((s) => new RegExp(`(^|[^\\w])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w]|$)`, 'i').test(all))
    return {
      title,
      org,
      place: place || rest[1] || '',
      start: b.start,
      end: b.end,
      type: /intern/i.test(title) ? 'Internship' : /part.?time/i.test(all) ? 'Part-time' : /freelance|contract/i.test(all) ? 'Contract' : '',
      mode: /\bremote\b/i.test(all) ? 'Remote' : /\bhybrid\b/i.test(all) ? 'Hybrid' : /on.?site/i.test(all) ? 'On-site' : null,
      description: b.bullets.slice(0, 3).join(' ').slice(0, 600),
      skills: skills.slice(0, 8),
    }
  })
}

const DEGREES: [RegExp, string][] = [
  [/bachelor of technology|b\.?\s?tech/i, 'B.Tech'],
  [/bachelor of engineering|\bb\.?e\.?\b/i, 'B.E.'],
  [/bachelor of computer applications|\bbca\b/i, 'BCA'],
  [/bachelor of science|b\.?\s?sc/i, 'B.Sc.'],
  [/bachelor of arts|\bb\.?a\.?\b/i, 'B.A.'],
  [/master of technology|m\.?\s?tech/i, 'M.Tech'],
  [/master of computer applications|\bmca\b/i, 'MCA'],
  [/master of science|m\.?\s?sc/i, 'M.Sc.'],
  [/master of business administration|\bmba\b/i, 'MBA'],
  [/doctor of philosophy|ph\.?\s?d/i, 'Ph.D.'],
]

const GRADE = /\b(c?gpa|cpi|sgpa)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)(?:\s*\/\s*(\d{1,2}))?/i

function readEducation(lines: string[]) {
  let cgpa: number | null = null
  const entries = datedBlocks(lines).map((b) => {
    const { org, place } = orgAndPlace(splitHead(b.head[0] ?? '')[0] ?? '')
    const degreeLine = b.head[1] ?? b.lines[0] ?? ''
    const grade = [...b.head, ...b.lines, ...b.bullets].join(' ').match(GRADE)
    const title = degreeLine.replace(GRADE, '').replace(/[\s,|–—:-]+$/, '').trim()
    const abbr = DEGREES.find(([re]) => re.test(title))?.[1]
    const field = title
      .split(/\s+in\s+/i)[1]
      ?.replace(/\s*(engineering|\(.*\))\s*$/i, '')
      .trim()
    const scale = grade?.[3] ? Number(grade[3]) : 10
    if (grade && cgpa === null && scale === 10) cgpa = Number(grade[2])
    return {
      title,
      short: abbr && field ? `${abbr}, ${field}` : abbr ?? '',
      org,
      place,
      start: b.start,
      end: b.end,
      type: /bachelor|b\.?tech|b\.?e|b\.?sc|bca/i.test(title)
        ? 'Undergraduate degree'
        : /master|m\.?tech|m\.?sc|mca|mba/i.test(title)
          ? 'Postgraduate degree'
          : '',
      mode: null,
      description: grade ? `${grade[1].toUpperCase()} ${grade[2]} / ${scale}.` : b.bullets.slice(0, 2).join(' '),
      skills: [],
    }
  })
  return { entries, cgpa }
}

function readSkills(lines: string[]) {
  const categories: { title: string; raw: string[] }[] = []
  const clean = lines.map((l) => l.replace(BULLET, ''))
  clean.forEach((line, i) => {
    const colon = line.match(/^([^:,]{2,40}):\s*(.+)$/)
    const prev = categories.at(-1)?.raw.at(-1) ?? ''
    // A bare short line is a category title when a list follows it; otherwise it is
    // the wrapped end of the previous list ("…, Prompt" / "Engineering").
    const isTitle =
      !line.includes(',') && line.length <= 45 && !/[&,]\s*$/.test(prev) && (clean[i + 1] ?? '').includes(',')
    if (colon) categories.push({ title: colon[1].trim(), raw: [colon[2]] })
    else if (isTitle) categories.push({ title: line, raw: [] })
    else if (categories.length) categories[categories.length - 1].raw.push(line)
    else categories.push({ title: 'Skills', raw: [line] })
  })
  return categories
    .map((c) => ({ title: c.title.replace(/[:\s]+$/, ''), skills: uniq(splitList(c.raw.join(' '))) }))
    .filter((c) => c.skills.length)
}

function readCertifications(lines: string[]) {
  return lines
    .map((l) => l.replace(BULLET, '').trim())
    .filter((l) => l.length > 3)
    .map((line) => {
      const date = line.match(/\b(19|20)\d{2}\b/)?.[0] ?? ''
      const clean = line.replace(/[(\[]?\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*)?(19|20)\d{2}\b[)\]]?/gi, '').trim()
      const [title, issuer = ''] = clean.split(/\s+[|–—]\s+|\s+-\s+|,\s+|\s+by\s+|\s+from\s+/i).map((s) => s.trim())
      return { title: title.replace(/[\s,|–—:-]+$/, ''), issuer: issuer.replace(/[\s,|–—:-]+$/, ''), date }
    })
}

// ---------- Entry point ----------

export function parseWithRules(text: string, annotations: string[]): PortfolioContent {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  // Split into sections at headings; everything before the first heading is the contact block.
  const sections: Partial<Record<Section, string[]>> = {}
  const header: string[] = []
  let current: Section | null = null
  for (const line of lines) {
    const h = headingOf(line)
    if (h) {
      current = h
      sections[h] ??= []
    } else if (current) sections[current]!.push(line)
    else header.push(line)
  }

  const headerText = header.join('\n')
  const email = (headerText.match(EMAIL) ?? text.match(EMAIL) ?? annotations.find((l) => l.startsWith('mailto:'))?.slice(7).match(EMAIL))?.[0]
  const phone = (headerText.match(PHONE) ?? text.match(PHONE))?.[0]
  const name = titleCase(header[0]?.replace(/[^\p{L}\s.'-]/gu, '').trim() ?? '')
  const location =
    header
      .slice(1, 6)
      .map((l) => l.split(/\s[|—–]\s/)[0])
      .find((l) => /^\p{Lu}[\p{L} .]+,\s*\p{Lu}[\p{L} .]+/u.test(l) && !EMAIL.test(l))
      ?.replace(/\s*\d{5,6}\s*$/, '')
      .trim() ?? ''

  const skillCategories = readSkills(sections.skills ?? [])
  const vocabulary = skillCategories.flatMap((c) => c.skills).filter((s) => s.length <= 25)
  const experience = readExperience(sections.experience ?? [], vocabulary)
  const { entries: education, cgpa } = readEducation(sections.education ?? [])
  const about = (sections.about ?? []).join(' ').trim()

  const roleLine = header.slice(1, 4).find((l) => ROLE_WORDS.test(l) && !EMAIL.test(l) && !/\d{4}/.test(l) && l.length < 60)
  const roleFromAbout = about.match(
    /\b((?:senior |junior |lead |aspiring )?(?:software|full[ -]?stack|back[ -]?end|front[ -]?end|data|machine learning|ml|ai|devops|cloud|web|mobile) (?:engineer|developer|scientist|analyst))\b/i,
  )?.[1]
  const role = (roleLine ?? experience.find((e) => e.end && /present|current/i.test(e.end))?.title ?? roleFromAbout ?? '')
    .replace(/^aspiring\s+/i, '')
    .replace(/^\p{Ll}/u, (c) => c.toUpperCase())

  return normalizeContent({
    profile: {
      name,
      role,
      location,
      email: email ?? '',
      phone: phone ? formatPhone(phone) : '',
      links: findLinks(text, annotations),
      cgpa,
    },
    about: about ? [about] : [],
    skillCategories,
    experience,
    education,
    certifications: readCertifications(sections.certifications ?? []),
  })
}
