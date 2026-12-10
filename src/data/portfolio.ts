// Single source of truth for portfolio content. The page sections render it and
// the AI assistant (/api/chat) answers from it, so the two can never drift apart.
//
// The content itself lives in portfolio.json, which the admin panel (/admin)
// rewrites from an uploaded résumé. Edit it there, or by hand; see docs/admin-architecture.md.

import data from './portfolio.json'
import type { PortfolioContent } from '@/lib/portfolio/schema'

export const CONTENT = data as PortfolioContent

export const PROFILE = CONTENT.profile
export const ABOUT = CONTENT.about
export const SERVICES = CONTENT.services
export const SKILL_CATEGORIES = CONTENT.skillCategories
export const EXPERIENCE = CONTENT.experience
export const EDUCATION = CONTENT.education
export const CERTIFICATIONS = CONTENT.certifications

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** 'YYYY-MM' → 'Aug 2026' */
export const formatMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

/** 'Aug 2026 – Present' */
export const formatRange = (start: string, end: string | null) =>
  `${formatMonth(start)} – ${end ? formatMonth(end) : 'Present'}`

/** Inclusive month count, as LinkedIn shows it: Jun–Dec 2025 → '7 mos'. */
export const formatDuration = (start: string, end: string | null, now = new Date()) => {
  const [sy, sm] = start.split('-').map(Number)
  const [ey, em] = end ? end.split('-').map(Number) : [now.getFullYear(), now.getMonth() + 1]
  const total = (ey - sy) * 12 + (em - sm) + 1
  const years = Math.floor(total / 12)
  const months = total % 12
  const parts = [years && `${years} yr${years > 1 ? 's' : ''}`, months && `${months} mo${months > 1 ? 's' : ''}`]
  return parts.filter(Boolean).join(' ')
}
