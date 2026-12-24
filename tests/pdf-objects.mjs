import assert from 'node:assert/strict'
import { createServer } from 'vite'
import {
  PDFDocument,
  StandardFonts,
  PDFString,
  rgb,
  degrees,
  pushGraphicsState,
  popGraphicsState,
  rectangle,
  clip,
  endPath,
} from 'pdf-lib'
import { readFile, mkdir, writeFile } from 'node:fs/promises'

// Exercise the very same browser WASM and document writer against offline fixtures.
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
globalThis.fetch = async (path) =>
  new Response(
    await readFile(
      path.endsWith('.ttf') ? 'public' + path : 'node_modules/@embedpdf/pdfium/dist/pdfium.wasm',
    ),
  )
try {
  const { preview, modify } = await vite.ssrLoadModule('/src/pdf.ts')
  const { prepareMove, moveIssue, checkPixels, pointerDelta } = await vite.ssrLoadModule('/src/pdfMotion.ts')
  const dest = 'tmp/pdf-motion'
  const manifest = []
  await mkdir(dest, { recursive: true })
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
    const path = name === 'atlas' ? 'output/pdf/Atlas.pdf' : 'tmp/pdfs/' + name + '.pdf'
    const data = new Uint8Array(await readFile(path))
    const view = await preview(data, 0, true)
    const l = view.lines.find((r) => r.text.trim().toLocaleLowerCase('tr') === 'deniz aydın')
    assert.ok(l, name)
    manifest.push({ name, path, box: prepareMove(view.movement, l).box })
    const changed = await modify(data, 0, { ...l, x: l.x + 12 })
    const after = await preview(changed, 0)
    const found = after.lines.find((r) => r.text === l.text)
    assert.ok(found && Math.abs(found.x - l.x - 12) < 0.01 && Math.abs(found.y - l.y) < 0.01, name)
    assert.equal(found.ids.length, l.ids.length)
    assert.equal(after.count, view.count)
    await writeFile(dest + '/' + name + '.pdf', changed)
  }
  await writeFile(dest + '/cases.json', JSON.stringify(manifest))
  console.log('11 PDFs, +12 pt, complete text groups and all pages verified')
  const fixture = async (kind) => {
    const pdf = await PDFDocument.create(),
      page = pdf.addPage([500, 700])
    const font = await pdf.embedFont(StandardFonts.TimesRomanBold)
    if (kind === 'offset') page.setMediaBox(15, 25, 500, 700)
    if (kind === 'clip')
      page.pushOperators(pushGraphicsState(), rectangle(39, 598, 40, 21), clip(), endPath())
    if (kind === 'contrast')
      page.drawRectangle({ x: 25, y: 590, width: 120, height: 45, color: rgb(0, 0, 0) })
    if (kind !== 'scan')
      page.drawText('Portfolio', {
        x: 40,
        y: 600,
        size: 16,
        font,
        color: kind === 'contrast' ? rgb(1, 1, 1) : rgb(0, 0, 0),
      })
    if (kind === 'clip') page.pushOperators(popGraphicsState())
    if (kind === 'rotate') page.setRotation(degrees(90))
    if (kind === 'crop') page.setCropBox(10, 10, 450, 680)
    if (kind !== 'scan') page.drawText('Designer', { x: 40, y: 500, size: 16 })
    const image = await pdf.embedPng(await readFile('public/deniz.png'))
    page.drawImage(image, { x: 210, y: 570, width: 75, height: 75 })
    const link = (x, y, w, points = false) => {
      const a = pdf.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [x, y, x + w, y + 18],
        Border: [0, 0, 0],
        A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.org/resume') },
      })
      if (points)
        a.set(pdf.context.obj('QuadPoints'), pdf.context.obj([x, y + 18, x + w, y + 18, x, y, x + w, y]))
      page.node.addAnnot(pdf.context.register(a))
    }
    link(310, 596, 75)
    if (['link', 'quad', 'multi'].includes(kind)) link(39, 596, kind === 'multi' ? 160 : 66, kind === 'quad')
    pdf.addPage([500, 700]).drawText('Other page', { x: 50, y: 550 })
    const data = await pdf.save()
    const view = await preview(data, 0, true)
    return { data, view, line: view.lines.find((r) => r.text === 'Portfolio') }
  }
  for (const kind of ['scan', 'rotate', 'crop', 'clip', 'multi', 'contrast', 'offset', 'link', 'quad']) {
    const { data, view, line } = await fixture(kind)
    const original = data.slice()
    if (['rotate', 'scan'].includes(kind)) {
      assert.equal(view.lines.length, 0)
      assert.equal(view.rotated, kind === 'rotate')
    } else if (kind === 'contrast') {
      await assert.rejects(modify(data, 0, { ...line, y: line.y + 215 }), /görünür/)
    } else if (['crop', 'clip', 'multi'].includes(kind)) {
      await assert.rejects(modify(data, 0, { ...line, x: line.x + 10 }), /kırpıl|Kırpıl|Bağlantı/)
    } else {
      const plan = prepareMove(view.movement, line)
      assert.match(moveIssue(plan, { dx: 0, dy: 100 }), /metin/)
      assert.match(moveIssue(plan, { dx: 187, dy: 0 }), /görsel/)
      assert.match(moveIssue(plan, { dx: 282, dy: 0 }), /bağlantı/)
      assert.match(moveIssue(plan, { dx: 0, dy: -175 }), /sayfanın/)
      await assert.rejects(modify(data, 0, { ...line, y: line.y + 100 }), /metin/)
      const changed = await modify(data, 0, { ...line, x: line.x + 12, y: line.y + 20 })
      const copy = await preview(changed, 0, true)
      const moved = copy.lines.find((l) => l.text === line.text)
      assert.equal(moved.x, kind === 'offset' ? 37 : 52)
      assert.equal(moved.y, kind === 'offset' ? 145 : 120)
      assert.deepEqual(copy.movement.annotations[0], view.movement.annotations[0])
      if (kind !== 'offset') {
        const ann = copy.movement.annotations[1]
        assert.equal(ann.left, 51)
        assert.equal(ann.top, 106)
        assert.equal(ann.target, view.movement.annotations[1].target)
        if (kind === 'quad') assert.deepEqual(ann.points, [[51, 594, 117, 594, 51, 576, 117, 576]])
      }
      assert.equal(pointerDelta(line, view.lines, 2, 99, 1).horizontal, view.lines[1].y)
      assert.equal(pointerDelta(line, view.lines, 2, 99, 1, false).horizontal, undefined)
      await writeFile(dest + '/' + kind + '.pdf', changed)
    }
    assert.deepEqual(data, original)
    console.log(kind, 'OK')
  }
  const before = new ImageData(100, 100),
    after = new ImageData(100, 100)
  after.data[4 * (50 * 100 + 50)] = 1
  const box = { left: 0, top: 0, right: 12, bottom: 10 }
  assert.throws(
    () => checkPixels(before, after, 100, 100, [box, { ...box, top: 85, bottom: 95 }]),
    /başka bir alan/,
  )
  console.log('Unrelated pixel rejected')
} finally {
  await vite.close()
}
