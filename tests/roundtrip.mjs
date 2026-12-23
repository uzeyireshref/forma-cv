// Use the PDFs printed by tests/desktop.mjs, including the multi-page stress test.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
globalThis.ImageData = class {
  constructor(width, height) {
    this.width = width
    this.height = height
    this.data = new Uint8ClampedArray(width * height * 4)
  }
}
globalThis.fetch = async () => new Response(await readFile('node_modules/@embedpdf/pdfium/dist/pdfium.wasm'))
try {
  const { preview } = await vite.ssrLoadModule('/src/pdf.ts')
  const { parseCV, pageBreaks } = await vite.ssrLoadModule('/src/importCV.ts')
  const { templates, sample } = await vite.ssrLoadModule('/src/model.ts')
  const expected = sample()
  const canon = (s) => s.toLocaleLowerCase('tr-TR').replace(/\s/g, '')
  for (const id of [...templates.map((t) => t.id), 'long']) {
    const path = id === 'atlas' ? 'output/pdf/Atlas.pdf' : 'tmp/pdfs/' + id + '.pdf'
    const bytes = new Uint8Array(await readFile(path))
    const pages = []
    for (let n = 0; n < (pages[0]?.count || 1); n++) {
      const { image, lines, ...part } = await preview(bytes, n)
      pages.push({ ...part, rows: lines })
    }
    assert.ok(!pageBreaks(pages).some(Boolean), id)
    const doc = parseCV(pages, id)
    for (const key of ['first', 'last', 'role', 'email', 'phone', 'location', 'site']) {
      assert.equal(canon(doc.profile[key]), canon(expected.profile[key]), id + ' · ' + key)
    }
    for (const section of expected.sections) {
      const result = doc.sections.find((s) => s.id === section.id)
      assert.equal(result.entries.length, section.entries.length, id + ' · ' + section.title)
      if (id === 'long' && section.id === 'about') assert.ok(result.text.length > 7000)
      else if (section.text) assert.equal(canon(result.text), canon(section.text), id + ' · ' + section.title)
      for (const [i, entry] of section.entries.entries()) {
        for (const key of ['title', 'org', 'date', 'text']) {
          assert.equal(
            canon(result.entries[i][key]),
            canon(entry[key]),
            id + ' · ' + section.title + ' · ' + key,
          )
        }
      }
    }
    console.log('Round trip OK', id, pages.length)
  }
} finally {
  await vite.close()
}
