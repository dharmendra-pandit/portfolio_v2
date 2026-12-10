// Résumé → draft portfolio content.
//
//   PDF bytes ─▶ text + hyperlinks ─▶ AI reader (DeepSeek), if configured ─┐
//                                  └─▶ rule-based reader ──────────────────┴▶ detected
//   detected + current content ─▶ merge ─▶ draft (reviewed in /admin, then published)

import { deepseekConfigured } from '@/lib/ai/deepseek'
import {
  LINK_KEYS,
  SECTION_KEYS,
  SECTION_LABELS,
  normalizeContent,
  type PortfolioContent,
  type Profile,
  type SectionKey,
  type TimelineEntry,
} from '@/lib/portfolio/schema'
import { parseWithAI } from './ai'
import { readPdf } from './pdf'
import { parseWithRules } from './rules'

export class ResumeError extends Error {}

export interface ParseResult {
  draft: PortfolioContent
  /** Sections the résumé supplied; the rest were kept from the current content. */
  found: SectionKey[]
  method: 'ai' | 'rules'
  warnings: string[]
  pages: number
  characters: number
}

const isEmpty = (v: unknown) => v === '' || v === null || v === undefined || (Array.isArray(v) && v.length === 0)

/** Takes the AI's reading, and fills whatever it left empty from the rule-based reading. */
function fillGaps(primary: PortfolioContent, backup: PortfolioContent): PortfolioContent {
  const profile = { ...primary.profile, links: { ...primary.profile.links } }
  for (const key of Object.keys(profile) as (keyof Profile)[]) {
    if (key !== 'links' && isEmpty(profile[key])) Object.assign(profile, { [key]: backup.profile[key] })
  }
  for (const key of LINK_KEYS) profile.links[key] ||= backup.profile.links[key]
  const pick = <K extends Exclude<SectionKey, 'profile'>>(k: K) => (primary[k].length ? primary[k] : backup[k])
  return {
    profile,
    about: pick('about'),
    services: pick('services'),
    skillCategories: pick('skillCategories'),
    experience: pick('experience'),
    education: pick('education'),
    certifications: pick('certifications'),
  }
}

const orgKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** Detected entries win, but keep the id, monogram and any detail the résumé omits from the matching current entry. */
function enrich(detected: TimelineEntry[], current: TimelineEntry[]) {
  return detected.map((entry) => {
    const match = current.find((c) => orgKey(c.org) === orgKey(entry.org) && (c.start === entry.start || c.title === entry.title))
    if (!match) return entry
    return {
      ...entry,
      id: match.id,
      monogram: match.monogram,
      short: entry.short || match.short,
      type: entry.type || match.type,
      mode: entry.mode ?? match.mode,
      place: entry.place || match.place,
      description: entry.description || match.description,
      skills: entry.skills.length ? entry.skills : match.skills,
    }
  })
}

function mergeIntoCurrent(current: PortfolioContent, detected: PortfolioContent) {
  const found = new Set<SectionKey>()
  const p = detected.profile
  const profile: Profile = { ...current.profile, links: { ...current.profile.links } }
  for (const key of ['name', 'role', 'headline', 'focus', 'location', 'email', 'phone', 'availability'] as const) {
    // A shorter form of what is already there ('Jaipur, Rajasthan' vs '…, India') is not news.
    const shorter = current.profile[key].toLowerCase().startsWith(p[key].toLowerCase())
    if (p[key] && !shorter) {
      profile[key] = p[key]
      found.add('profile')
    }
  }
  if (p.cgpa !== null) profile.cgpa = p.cgpa
  for (const key of LINK_KEYS) if (p.links[key]) profile.links[key] = p.links[key]

  const section = <K extends Exclude<SectionKey, 'profile'>>(k: K, value: PortfolioContent[K]) => {
    if (!detected[k].length) return current[k]
    found.add(k)
    return value
  }
  const draft = normalizeContent({
    profile,
    about: section('about', detected.about),
    services: section('services', detected.services),
    skillCategories: section('skillCategories', detected.skillCategories),
    experience: section('experience', enrich(detected.experience, current.experience)),
    education: section('education', enrich(detected.education, current.education)),
    certifications: section('certifications', detected.certifications),
  })
  return { draft, found: SECTION_KEYS.filter((k) => found.has(k)) }
}

export async function parseResume(bytes: Uint8Array, current: PortfolioContent): Promise<ParseResult> {
  const pdf = await readPdf(bytes).catch((err) => {
    console.error('[admin] PDF could not be read', err)
    throw new ResumeError('This file could not be read as a PDF. Export the résumé to PDF again and retry.')
  })
  if (pdf.text.replace(/\s/g, '').length < 150) {
    throw new ResumeError(
      'This PDF has almost no selectable text, so it is probably a scanned image. Export the résumé from your editor as a text-based PDF and try again.',
    )
  }

  const warnings: string[] = []
  const rules = parseWithRules(pdf.text, pdf.links)
  let detected = rules
  let method: ParseResult['method'] = 'rules'

  if (deepseekConfigured()) {
    try {
      detected = fillGaps(await parseWithAI(pdf.text, pdf.links), rules)
      method = 'ai'
    } catch (err) {
      console.error('[admin] AI résumé parsing failed, using the rule-based reader', err)
      warnings.push('AI extraction failed, so the rule-based reader was used. Check each section carefully.')
    }
  } else {
    warnings.push('DEEPSEEK_API_KEY is not set, so the rule-based reader was used. Headline, focus and practice areas are kept as they are.')
  }

  const { draft, found } = mergeIntoCurrent(current, detected)
  for (const key of SECTION_KEYS) {
    if (!found.includes(key)) warnings.push(`${SECTION_LABELS[key]}: nothing found in the résumé, so the current content is kept.`)
  }
  return { draft, found, method, warnings, pages: pdf.pages, characters: pdf.text.length }
}
