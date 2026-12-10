import { refuseUnlessAdmin } from '@/lib/admin/session'
import { saveContent } from '@/lib/admin/store'
import { RESUME_PATH, normalizeContent, validateContent } from '@/lib/portfolio/schema'
import { MAX_PDF_BYTES, looksLikePdf } from '@/lib/resume/pdf'

export const maxDuration = 60

const MAX_JSON_CHARS = 200_000

/**
 * Publishes reviewed content: multipart with `content` (JSON) and, optionally,
 * `resume` (the PDF to serve as the downloadable résumé).
 */
export async function POST(request: Request) {
  const refused = await refuseUnlessAdmin(request)
  if (refused) return refused

  const form = await request.formData().catch(() => null)
  const json = form?.get('content')
  if (typeof json !== 'string' || json.length > MAX_JSON_CHARS) {
    return Response.json({ error: 'Invalid content.' }, { status: 400 })
  }

  let content
  try {
    content = normalizeContent(JSON.parse(json))
  } catch {
    return Response.json({ error: 'Invalid content.' }, { status: 400 })
  }

  let resume: { path: string; bytes: Uint8Array } | undefined
  const file = form?.get('resume')
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_PDF_BYTES) return Response.json({ error: 'The résumé PDF is over 4 MB.' }, { status: 413 })
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (!looksLikePdf(bytes)) return Response.json({ error: 'The résumé file is not a PDF.' }, { status: 415 })
    // Overwrite the file the site already links to, so its URL stays the same.
    if (!RESUME_PATH.test(content.profile.resume)) content.profile.resume = '/resume.pdf'
    resume = { path: `public${content.profile.resume}`, bytes }
  }

  const errors = validateContent(content)
  if (errors.length) return Response.json({ error: 'Fix these before publishing.', errors }, { status: 422 })

  try {
    const result = await saveContent(content, resume)
    return Response.json({ ...result, content }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[admin] publish failed', err)
    const message = err instanceof Error && err.message.startsWith('Set ADMIN_') ? err.message : 'Publishing failed. Check the server logs and try again.'
    return Response.json({ error: message }, { status: 502 })
  }
}
