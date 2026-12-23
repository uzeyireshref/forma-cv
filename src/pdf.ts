import { init, type WrappedPdfiumModule as Engine } from '@embedpdf/pdfium'
import wasm from '@embedpdf/pdfium/pdfium.wasm?url'
import type { ProjectBox, ProjectLine } from './projects'

export type Line = {
  text: string
  x: number
  y: number
  size: number
  color: string
  bold: boolean
  ids: number[]
  width: number
}
export type Preview = {
  portrait?: { x: number; y: number; width: number; height: number }
  lines: Line[]
  width: number
  height: number
  count: number
  rotated: boolean
  image: ImageData
}
let loading: Promise<Engine> | undefined
async function binary(path: string) {
  const response = await fetch(path)
  if (!response.ok) throw Error('PDF bileşenleri yüklenemedi.')
  return response.arrayBuffer()
}
async function loadEngine() {
  const engine = await init({ wasmBinary: await binary(wasm) })
  engine.PDFiumExt_Init()
  return engine
}
function buffer<T>(m: Engine, n: number, fn: (p: number) => T) {
  const p = m.pdfium.wasmExports.malloc(n)
  if (!p) throw Error('PDF belleğe alınamadı.')
  try {
    return fn(p)
  } finally {
    m.pdfium.wasmExports.free(p)
  }
}
async function withPage<T>(
  raw: Uint8Array,
  pageNo: number,
  fn: (m: Engine, doc: number, page: number, w: number, h: number, ox: number, oy: number) => T,
) {
  const m = await (loading ??= loadEngine())
  return buffer(m, raw.length, (ptr) => {
    m.pdfium.HEAPU8.set(raw, ptr)
    const doc = m.FPDF_LoadMemDocument(ptr, raw.length, '')
    if (!doc) throw Error('PDF açılamadı. Dosya bozuk veya parola korumalı olabilir.')
    try {
      if (m.FPDF_GetSignatureCount(doc) > 0)
        throw Error('Bu belge dijital imzalı. Düzenlemek için imzasız kopyayı açın.')
      const page = m.FPDF_LoadPage(doc, pageNo)
      if (!page) throw Error('Sayfa okunamadı.')
      try {
        const w = m.FPDF_GetPageWidthF(page),
          h = m.FPDF_GetPageHeightF(page)
        if (!(w > 0 && h > 0 && w < 10000 && h < 10000)) throw Error('Sayfa boyutu desteklenmiyor.')
        return buffer(m, 16, (p) => {
          const box =
            m.FPDFPage_GetCropBox(page, p, p + 4, p + 8, p + 12) ||
            m.FPDFPage_GetMediaBox(page, p, p + 4, p + 8, p + 12)
          return fn(
            m,
            doc,
            page,
            w,
            h,
            box ? m.pdfium.getValue(p, 'float') : 0,
            box ? m.pdfium.getValue(p + 4, 'float') : 0,
          )
        })
      } finally {
        m.FPDF_ClosePage(page)
      }
    } finally {
      m.FPDF_CloseDocument(doc)
    }
  })
}
function lines(m: Engine, page: number, w: number, h: number, ox: number, oy: number) {
  const items: Line[] = [],
    tp = m.FPDFText_LoadPage(page)
  if (!tp) return items
  try {
    buffer(m, 32, (p) => {
      const val = (idx: number) => m.pdfium.getValue(p + idx * 4, 'float')
      const count = m.FPDFPage_CountObjects(page)
      for (let i = 0; i < count; i++) {
        const obj = m.FPDFPage_GetObject(page, i)
        if (!obj || m.FPDFPageObj_GetType(obj) !== 1 || m.FPDFTextObj_GetTextRenderMode(obj) === 3) continue
        const len = m.FPDFTextObj_GetText(obj, tp, 0, 0)
        if (len <= 2 || len > 200000) continue
        const text = buffer(m, len, (s) => {
          m.FPDFTextObj_GetText(obj, tp, s, len)
          return m.pdfium.UTF16ToString(s)
        })
        if (!text.trim() || !m.FPDFPageObj_GetMatrix(obj, p)) continue
        const x = val(4) - ox,
          y = h + oy - val(5),
          scale = val(3)
        // A horizontal baseline can have a shear for synthetic italic text.
        if (Math.abs(val(1)) > 0.005 || Math.abs(val(2)) > scale * 0.4 || scale <= 0 || val(0) <= 0) continue
        if (!m.FPDFPageObj_GetBounds(obj, p, p + 4, p + 8, p + 12)) continue
        const width = Math.max(val(2) - ox - x, 2)
        const size = m.FPDFTextObj_GetFontSize(obj, p) ? Math.round(val(0) * scale * 10) / 10 : 11
        if (size < 1 || size > 300 || x < -2 || x > w || y < 0 || y > h + 1) continue
        const bold = m.FPDFFont_GetWeight(m.FPDFTextObj_GetFont(obj)) >= 600
        const color = m.FPDFPageObj_GetFillColor(obj, p, p + 4, p + 8, p + 12)
          ? '#' +
            [0, 4, 8]
              .map((k) =>
                m.pdfium
                  .getValue(p + k, 'i32')
                  .toString(16)
                  .padStart(2, '0'),
              )
              .join('')
          : '#222222'
        items.push({ x, y, text, width, size, bold, color, ids: [i] })
      }
    })
  } finally {
    m.FPDFText_ClosePage(tp)
  }
  const result: Line[] = []
  const tracked = new Map<Line, string>()
  items.sort((a, b) => Math.round(a.y) - Math.round(b.y) || a.x - b.x)
  for (const item of items) {
    const last = result.at(-1)
    const gap = last ? item.x - last.x - last.width : Infinity
    if (
      last &&
      Math.abs(item.y - last.y) < 0.85 &&
      item.color === last.color &&
      Math.abs(item.size - last.size) < 0.4 &&
      item.bold === last.bold &&
      gap > -item.size * 0.32 &&
      gap < item.size * 0.85
    ) {
      // Widely tracked capitals are often emitted as one object per glyph.
      tracked.set(
        last,
        (tracked.get(last) ?? last.text.trim()) + (gap > item.size * 0.41 ? ' ' : '') + item.text.trim(),
      )
      last.text +=
        (gap > item.size * 0.16 && !/\s$/.test(last.text) && !/^\s/.test(item.text) ? ' ' : '') + item.text
      last.width = item.x + item.width - last.x
      last.ids.push(...item.ids)
    } else result.push(item)
  }
  for (const [row, compact] of tracked) {
    const tokens = row.text.trim().split(/\s+/)
    if (tokens.length >= 5 && tokens.filter((t) => t.length === 1).length > tokens.length * 0.65)
      row.text = compact
  }
  return result
}
export function preview(raw: Uint8Array, n: number): Promise<Preview> {
  return withPage(raw, n, (m, doc, page, width, height, ox, oy) => {
    const scale = Math.min(2.5, 2600 / Math.max(width, height))
    const w = Math.max(1, Math.round(width * scale)),
      h = Math.max(1, Math.round(height * scale))
    const bmp = m.FPDFBitmap_Create(w, h, 0)
    if (!bmp) throw Error('Önizleme oluşturulamadı.')
    try {
      m.FPDFBitmap_FillRect(bmp, 0, 0, w, h, 0xffffffff)
      m.FPDF_RenderPageBitmap(bmp, page, 0, 0, w, h, 0, 1)
      const image = new ImageData(w, h),
        data = image.data
      const start = m.FPDFBitmap_GetBuffer(bmp),
        heap = m.pdfium.HEAPU8
      for (let i = 0; i < data.length; i += 4) {
        data[i] = heap[start + i + 2]
        data[i + 1] = heap[start + i + 1]
        data[i + 2] = heap[start + i]
        data[i + 3] = 255
      }
      const rotated = m.FPDFPage_GetRotation(page) !== 0
      const portrait = rotated
        ? undefined
        : buffer(m, 16, (p) => {
            const at = (n: number) => m.pdfium.getValue(p + n, 'float')
            for (let i = 0; i < m.FPDFPage_CountObjects(page); i++) {
              const obj = m.FPDFPage_GetObject(page, i)
              if (
                !obj ||
                m.FPDFPageObj_GetType(obj) !== 3 ||
                !m.FPDFPageObj_GetBounds(obj, p, p + 4, p + 8, p + 12)
              )
                continue
              const x = at(0) - ox,
                y = height + oy - at(12),
                w = at(8) - at(0),
                h = at(12) - at(4)
              if (
                y >= 0 &&
                x >= 0 &&
                y < height * 0.23 &&
                w > 40 &&
                w < width * 0.33 &&
                w / h > 0.55 &&
                w / h < 1.35
              )
                return { x, y, width: w, height: h }
            }
          })
      return {
        portrait,
        image,
        width,
        height,
        count: m.FPDF_GetPageCount(doc),
        rotated,
        lines: rotated ? [] : lines(m, page, width, height, ox, oy),
      }
    } finally {
      m.FPDFBitmap_Destroy(bmp)
    }
  })
}
function save(m: Engine, doc: number) {
  const writer = m.PDFiumExt_OpenFileWriter()
  try {
    if (!m.PDFiumExt_SaveAsCopy(doc, writer)) throw Error('PDF kopyası üretilemedi.')
    const size = m.PDFiumExt_GetFileWriterSize(writer)
    return buffer(m, size, (p) => {
      m.PDFiumExt_GetFileWriterData(writer, p, size)
      return m.pdfium.HEAPU8.slice(p, p + size)
    })
  } finally {
    m.PDFiumExt_CloseFileWriter(writer)
  }
}
function projectObjects(m: Engine, page: number, box: ProjectBox, ox: number, top: number) {
  const ids = new Set(box.lines.flatMap((l) => l.ids))
  buffer(m, 16, (p) => {
    const v = (k: number) => m.pdfium.getValue(p + k, 'float')
    // Remove superseded link annotations, including ones with an incorrect old target.
    for (let i = m.FPDFPage_GetAnnotCount(page) - 1; i >= 0; i--) {
      const annot = m.FPDFPage_GetAnnot(page, i)
      if (!annot) continue
      let remove = false
      try {
        if (m.FPDFAnnot_GetSubtype(annot) === 2 && m.FPDFAnnot_GetRect(annot, p)) {
          const x = (v(0) + v(8)) / 2 - ox,
            y = top - (v(4) + v(12)) / 2
          remove = x >= box.left && x <= box.right && y > box.top && y < box.bottom
        }
      } finally {
        m.FPDFPage_CloseAnnot(annot)
      }
      if (remove && !m.FPDFPage_RemoveAnnot(page, i)) throw Error('Eski proje bağlantısı kaldırılamadı.')
    }
    for (let i = 0; i < m.FPDFPage_CountObjects(page); i++) {
      const obj = m.FPDFPage_GetObject(page, i)
      if (!obj || m.FPDFPageObj_GetType(obj) !== 2 || !m.FPDFPageObj_GetBounds(obj, p, p + 4, p + 8, p + 12))
        continue
      if (
        v(0) - ox >= box.left &&
        v(8) - ox <= box.right + 2 &&
        top - v(12) > box.top &&
        top - v(4) < box.bottom &&
        v(12) - v(4) <= 1.6 &&
        (v(8) - v(0) < 9 ||
          box.lines.some((l) => Math.abs(l.y - (top - v(4))) <= 2.5 && Math.abs(l.x - (v(0) - ox)) < 4))
      )
        ids.add(i)
    }
  })
  return [...ids]
}
function addProjectLink(
  m: Engine,
  page: number,
  href: string,
  x: number,
  y: number,
  right: number,
  height: number,
) {
  if (!/^https:\/\/github\.com\/[a-zA-Z0-9-]+\/[a-zA-Z0-9._-]+$/.test(href))
    throw Error('Geçersiz proje adresi.')
  const link = m.FPDFPage_CreateAnnot(page, 2)
  if (!link) throw Error('PDF bağlantısı oluşturulamadı.')
  try {
    buffer(m, 16, (p) => {
      for (const [i, v] of [x, y + height, right, y - height * 0.25].entries())
        m.pdfium.setValue(p + i * 4, v, 'float')
      if (!m.FPDFAnnot_SetRect(link, p)) throw Error('Bağlantının konumu ayarlanamadı.')
    })
    m.FPDFAnnot_SetBorder(link, 0, 0, 0)
    buffer(m, href.length + 1, (p) => {
      m.pdfium.HEAPU8.set(new TextEncoder().encode(href + '\0'), p)
      if (!m.FPDFAnnot_SetURI(link, p)) throw Error('GitHub bağlantısı eklenemedi.')
    })
  } finally {
    m.FPDFPage_CloseAnnot(link)
  }
}
export async function modify(
  raw: Uint8Array,
  n: number,
  changes: Line | Line[] | null,
  projects?: ProjectBox,
) {
  const edits: ProjectLine[] = !changes ? [] : Array.isArray(changes) ? [...changes] : [changes]
  const start = (line: Line) => (line.ids.length ? Math.min(...line.ids) : Infinity)
  edits.sort((a, b) => start(a) - start(b))
  const files = new Map<boolean, Uint8Array>()
  for (const line of edits) {
    if (line.text.trim() && !files.has(line.bold))
      files.set(
        line.bold,
        new Uint8Array(await binary('/NotoSans-' + (line.bold ? 'Bold' : 'Regular') + '.ttf')),
      )
  }
  return withPage(raw, n, (m, doc, page, w, h, ox, oy) => {
    if (!changes) {
      const added = m.FPDFPage_New(doc, m.FPDF_GetPageCount(doc), w, h)
      if (!added) throw Error('Sayfa eklenemedi.')
      m.FPDF_ClosePage(added)
      return save(m, doc)
    }
    if (m.FPDFPage_GetRotation(page) !== 0) throw Error('Döndürülmüş sayfa düzenlenemiyor.')
    // All targets refer to the original page. Remove backwards, then reinsert in paint order.
    const ids = (
      projects ? projectObjects(m, page, projects, ox, h + oy) : edits.flatMap((line) => line.ids)
    ).sort((a, b) => b - a)
    let projectIndex = ids.at(-1) ?? 0
    if (new Set(ids).size !== ids.length) throw Error('Aynı PDF nesnesi iki kez seçildi.')
    for (const index of ids) {
      const old = m.FPDFPage_GetObject(page, index)
      if (
        !old ||
        !(m.FPDFPageObj_GetType(old) === 1 || (projects && m.FPDFPageObj_GetType(old) === 2)) ||
        !m.FPDFPage_RemoveObject(page, old)
      )
        throw Error('Seçili metin değiştirilemedi.')
      m.FPDFPageObj_Destroy(old)
    }
    const loaded = new Map<boolean, number>()
    try {
      for (const [bold, fontData] of files) {
        const font = buffer(m, fontData.length, (p) => {
          m.pdfium.HEAPU8.set(fontData, p)
          return m.FPDFText_LoadFont(doc, p, fontData.length, 2, true)
        })
        if (!font) throw Error('Yazı tipi yüklenemedi.')
        loaded.set(bold, font)
      }
      let addedCount = 0
      for (const line of edits) {
        if (!line.text.trim()) continue
        const font = loaded.get(line.bold)!
        const rgb = [1, 3, 5].map((i) => parseInt(line.color.slice(i, i + 2), 16))
        const first = start(line)
        let index = projects
          ? projectIndex++
          : line.ids.length
            ? first - ids.filter((i) => i < first).length + addedCount
            : m.FPDFPage_CountObjects(page)
        line.text.split('\n').forEach((text, i) => {
          if (!text.trim()) return
          const obj = m.FPDFPageObj_CreateTextObj(doc, font, line.size)
          if (!obj) throw Error('Metin eklenemedi.')
          let inserted = false
          try {
            const len = (text.length + 1) * 2
            buffer(m, len, (p) => {
              m.pdfium.stringToUTF16(text, p, len)
              if (!m.FPDFText_SetText(obj, p)) throw Error('Metin yazılamadı.')
            })
            m.FPDFPageObj_SetFillColor(obj, rgb[0], rgb[1], rgb[2], 255)
            m.FPDFPageObj_Transform(obj, 1, 0, 0, 1, line.x + ox, h + oy - line.y - i * line.size * 1.32)
            buffer(m, 16, (p) => {
              if (!m.FPDFPageObj_GetBounds(obj, p, p + 4, p + 8, p + 12))
                throw Error('Metin konumu okunamadı.')
              const v = (k: number) => m.pdfium.getValue(p + k, 'float')
              if (projects) {
                if (
                  v(0) < ox + projects.left - 1 ||
                  v(8) > ox + projects.right + 1 ||
                  h + oy - v(12) < projects.top - 1 ||
                  h + oy - v(4) > projects.bottom + 1
                )
                  throw Error('Metin proje alanına sığmadı. Açıklamaları kısaltın.')
                if (line.href)
                  addProjectLink(m, page, line.href, ox + line.x, h + oy - line.y, v(8) + 1, line.size)
              }
              if (v(0) < ox - 1 || v(4) < oy - 1 || v(8) > ox + w + 1 || v(12) > oy + h + 1)
                throw Error(
                  'Metin sayfaya sığmıyor. Yeni satır ekleyin, boyutu küçültün veya konumu değiştirin.',
                )
            })
            if (!m.FPDFPage_InsertObjectAtIndex(page, obj, index++)) throw Error('Satır eklenemedi.')
            inserted = true
            addedCount++
          } finally {
            if (!inserted) m.FPDFPageObj_Destroy(obj)
          }
        })
      }
      if (!m.FPDFPage_GenerateContent(page)) throw Error('Sayfa yeniden oluşturulamadı.')
      return save(m, doc)
    } finally {
      for (const font of loaded.values()) m.FPDFFont_Close(font)
    }
  })
}
