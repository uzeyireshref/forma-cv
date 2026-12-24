import { lines } from './pdf'
import { buffer, readPage, withPage } from './pdfEngine'
import { readAnnotations } from './pdfObjects'
import type { Printed } from './preflight'

export function inspectOutput(bytes: Uint8Array) {
  return withPage(bytes, 0, (m, doc) => {
    const result: Printed[] = []
    for (let n = 0; n < m.FPDF_GetPageCount(doc); n++) {
      readPage(m, doc, n, (_, __, page, w, h, ox, oy) => {
        const tp = m.FPDFText_LoadPage(page)
        if (!tp) throw Error('PDF metin katmanı okunamadı.')
        let plain = ''
        try {
          const count = m.FPDFText_CountChars(tp)
          if (count < 0 || count > 1000000) throw Error('Sayfadaki metin uzunluğu doğrulanamadı.')
          if (count)
            plain = buffer(m, 2 * (count + 1), (ptr) => {
              const size = m.FPDFText_GetText(tp, 0, count, ptr)
              return size ? m.pdfium.UTF16ToString(ptr).replace(/\r\n?/g, '\n') : ''
            })
        } finally {
          m.FPDFText_ClosePage(tp)
        }
        const rows = lines(m, page, w, h, ox, oy).map((r) => ({
          text: r.text,
          order: r.ids[0],
          box: { left: r.x / w, right: (r.x + r.width) / w, top: (r.y - r.size) / h, bottom: r.y / h },
        }))
        const links: Printed['links'] = []
        let linkError = false
        try {
          for (const a of readAnnotations(m, doc, page, ox, h + oy)) {
            if (!a.target.startsWith('uri:')) continue
            const uri = new TextDecoder()
              .decode(Uint8Array.from(a.target.slice(4).split(',').map(Number)))
              .replace(/\0+$/, '')
            links.push({
              uri,
              box: { left: a.left / w, top: a.top / h, right: a.right / w, bottom: a.bottom / h },
            })
          }
        } catch {
          linkError = true
        }
        result.push({ plain, rows, links, linkError })
      })
    }
    return result
  })
}
