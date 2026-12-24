import { init, type WrappedPdfiumModule as Engine } from '@embedpdf/pdfium'
import wasm from '@embedpdf/pdfium/pdfium.wasm?url'
let loading: Promise<Engine> | undefined
export async function binary(path: string) {
  const response = await fetch(path)
  if (!response.ok) throw Error('PDF bileşenleri yüklenemedi.')
  return response.arrayBuffer()
}
async function loadEngine() {
  const engine = await init({ wasmBinary: await binary(wasm) })
  engine.PDFiumExt_Init()
  return engine
}
export function buffer<T>(m: Engine, n: number, fn: (p: number) => T) {
  const p = m.pdfium.wasmExports.malloc(n)
  if (!p) throw Error('PDF belleğe alınamadı.')
  try {
    return fn(p)
  } finally {
    m.pdfium.wasmExports.free(p)
  }
}
type PageTask<T> = (m: Engine, doc: number, page: number, w: number, h: number, ox: number, oy: number) => T
export async function withPage<T>(raw: Uint8Array, pageNo: number, fn: PageTask<T>) {
  const m = await (loading ??= loadEngine())
  return withDocument(m, raw, (doc) => readPage(m, doc, pageNo, fn))
}
export function withDocument<T>(m: Engine, raw: Uint8Array, fn: (doc: number) => T) {
  return buffer(m, raw.length, (ptr) => {
    m.pdfium.HEAPU8.set(raw, ptr)
    const doc = m.FPDF_LoadMemDocument(ptr, raw.length, '')
    if (!doc) throw Error('PDF açılamadı. Dosya bozuk veya parola korumalı olabilir.')
    try {
      if (m.FPDF_GetSignatureCount(doc) > 0)
        throw Error('Bu belge dijital imzalı. Düzenlemek için imzasız kopyayı açın.')
      if (m.FPDF_GetSecurityHandlerRevision(doc) !== -1)
        throw Error('Şifreli PDF düzenlenemiyor. Düzenleme izniniz varsa korumasız bir kopya açın.')
      return fn(doc)
    } finally {
      m.FPDF_CloseDocument(doc)
    }
  })
}
export function readPage<T>(m: Engine, doc: number, pageNo: number, fn: PageTask<T>) {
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
}
export function render(m: Engine, page: number, width: number, height: number) {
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
    return image
  } finally {
    m.FPDFBitmap_Destroy(bmp)
  }
}
export function save(m: Engine, doc: number) {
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
