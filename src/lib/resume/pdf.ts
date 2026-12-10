import { extractLinks, extractText, getDocumentProxy } from 'unpdf'

export interface PdfText {
  pages: number
  /** Plain text, one line per visual line. */
  text: string
  /** Targets of the PDF's link annotations: what sits behind "LinkedIn", "GitHub" and the like. */
  links: string[]
}

export const MAX_PDF_BYTES = 4 * 1024 * 1024 // stays under serverless request-body limits (4.5 MB on Vercel)

export const looksLikePdf = (bytes: Uint8Array) =>
  bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 // %PDF

export async function readPdf(bytes: Uint8Array): Promise<PdfText> {
  // pdf.js takes ownership of the buffer it is given, so hand it a copy.
  const pdf = await getDocumentProxy(bytes.slice())
  try {
    const { totalPages, text } = await extractText(pdf, { mergePages: true })
    const { links } = await extractLinks(pdf)
    return {
      pages: totalPages,
      text: text
        .replace(/\r\n?/g, '\n')
        .replace(/[\t ]+/g, ' ')
        .replace(/[ ]{2,}/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
      links: [...new Set(links.map((l) => l.trim()).filter(Boolean))],
    }
  } finally {
    await pdf.loadingTask.destroy().catch(() => {}) // frees the document and its worker
  }
}
