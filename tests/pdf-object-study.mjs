// Offline diagnostic only. These low-level trials are deliberately separate from the editor.
import { createServer } from 'vite'
import { example } from './pdf-graphics-fixture.mjs'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const out = 'tmp/photo-study/'
await mkdir(out, { recursive: true })
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
globalThis.fetch = async () => new Response(await readFile('node_modules/@embedpdf/pdfium/dist/pdfium.wasm'))
globalThis.ImageData = class {
  constructor(w, h) {
    this.width = w
    this.height = h
    this.data = new Uint8ClampedArray(w * h * 4)
  }
}
try {
  const { withPage, save, buffer } = await vite.ssrLoadModule('/src/pdfEngine.ts')
  const { preview } = await vite.ssrLoadModule('/src/pdf.ts')
  function objects(m, page, p) {
    const number = (i) => m.pdfium.getValue(p + i * 4, 'float')
    function info(obj, depth = 0) {
      const type = m.FPDFPageObj_GetType(obj)
      const c = m.FPDFPageObj_GetClipPath(obj)
      const clips = c ? Math.max(0, m.FPDFClipPath_CountPaths(c)) : 0
      const children =
        type === 5 && depth < 3
          ? Array.from({ length: m.FPDFFormObj_CountObjects(obj) }, (_, i) =>
              info(m.FPDFFormObj_GetObject(obj, i), depth + 1),
            )
          : undefined
      m.FPDFPageObj_GetBounds(obj, p, p + 4, p + 8, p + 12)
      const bounds = [0, 1, 2, 3].map((i) => number(i))
      return { type, clips, bounds, children }
    }
    return Array.from({ length: m.FPDFPage_CountObjects(page) }, (_, i) => ({
      id: i,
      ...info(m.FPDFPage_GetObject(page, i)),
    }))
  }
  const inspect = (data) => withPage(data, 0, (m, doc, page) => buffer(m, 16, (p) => objects(m, page, p)))
  const catalog = []
  for (const name of [
    'atlas',
    'pure',
    'mira',
    'navy',
    'classic',
    'sage',
    'studio',
    'axis',
    'peak',
    'focus',
    'long',
  ]) {
    const bytes = new Uint8Array(
      await readFile(name === 'atlas' ? 'output/pdf/Atlas.pdf' : 'tmp/pdfs/' + name + '.pdf'),
    )
    const list = await inspect(bytes)
    catalog.push({
      name,
      images: list.filter((i) => i.type === 3).map((i) => i.clips),
      groups: list.filter((i) => i.type === 5).map((i) => i.children.length),
    })
  }
  console.log(JSON.stringify(catalog))
  const trials = []
  const atlas = new Uint8Array(await readFile('output/pdf/Atlas.pdf'))
  const plain = await example(false),
    grouped = await example(true)
  for (const [name, data, type, dx, moveClip] of [
    ['plain', plain, 3, 36, false],
    ['atlas', atlas, 3, 12, false],
    ['atlas-clip', atlas, 3, 12, true],
    ['group', grouped, 5, 110, false],
  ]) {
    const before = await preview(data, 0, true)
    const objects = await inspect(data)
    const picked = objects.find((o) => o.type === type)
    assert(picked)
    const next = await withPage(data, 0, (m, doc, page) => {
      const item = m.FPDFPage_GetObject(page, picked.id)
      m.FPDFPageObj_Transform(item, 1, 0, 0, 1, dx, 0)
      if (moveClip) m.FPDFPageObj_TransformClipPath(item, 1, 0, 0, 1, dx, 0)
      if (!m.FPDFPage_GenerateContent(page)) throw Error('pdf generation failed')
      return save(m, doc)
    })
    await writeFile(out + name + '-source.pdf', data)
    await writeFile(out + name + '-moved.pdf', next)
    const after = await preview(next, 0, true)
    const moved = (await inspect(next)).filter((o) => o.type === type)
    const linkX = (view) => view.movement.annotations.map((a) => a.left)
    const row = {
      name,
      dx,
      clips: picked.clips,
      bounds: picked.bounds,
      after: moved.map((o) => o.bounds),
      children: picked.children?.map((o) => o.type),
      linkBefore: linkX(before),
      linkAfter: linkX(after),
    }
    console.log(row)
    trials.push(row)
  }
  await writeFile(out + 'study.json', JSON.stringify({ catalog, trials }, null, 2))
} finally {
  await vite.close()
}
