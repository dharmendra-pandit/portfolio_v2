import { refuseUnlessAdmin } from '@/lib/admin/session'
import { readContent } from '@/lib/admin/store'
import { MAX_PDF_BYTES, looksLikePdf } from '@/lib/resume/pdf'
import { ResumeError, parseResume } from '@/lib/resume'

export const maxDuration = 60

/** Reads an uploaded résumé and returns a draft for review. Nothing is saved here. */
export async function POST(request: Request) {
  const refused = await refuseUnlessAdmin(request)
  if (refused) return refused

  const form = await request.formData().catch(() => null)
  const file = form?.get('resume')
  if (!(file instanceof File) || file.size === 0) {
    return Response.json({ error: 'Choose a PDF résumé to upload.' }, { status: 400 })
  }
  if (file.size > MAX_PDF_BYTES) {
    return Response.json({ error: 'That PDF is over 4 MB. Export a smaller copy and try again.' }, { status: 413 })
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!looksLikePdf(bytes)) return Response.json({ error: 'That file is not a PDF.' }, { status: 415 })

  try {
    const { content } = await readContent()
    return Response.json(await parseResume(bytes, content), { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    if (err instanceof ResumeError) return Response.json({ error: err.message }, { status: 422 })
    console.error('[admin] résumé parsing failed', err)
    return Response.json({ error: 'The résumé could not be processed. Please try again.' }, { status: 500 })
  }
}
