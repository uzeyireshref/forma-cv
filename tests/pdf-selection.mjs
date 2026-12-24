import { createServer } from 'vite'
import { PDFDocument, rgb } from 'pdf-lib'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { example } from './pdf-graphics-fixture.mjs'
const out = 'tmp/graphics-check/'
await mkdir(out, { recursive: true })
const v = await createServer({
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
const near = (a, b) => assert(Math.abs(a - b) < 0.015, a + ' != ' + b)
try {
  const { lines, preview, modify } = await v.ssrLoadModule('/src/pdf.ts')
  const { transformObjects } = await v.ssrLoadModule('/src/pdfObjects.ts')
  const { objectItems, initialPlacement, planObjects, align, width } =
    await v.ssrLoadModule('/src/pdfSelection.ts')
  const edit = (bytes, ids, patch) =>
    transformObjects(bytes, 0, { ...initialPlacement, ids, ...patch }, lines)
  const inspect = async (bytes) => {
    const view = await preview(bytes, 0, true)
    const map = view.movement
    assert(!map.issue, map.issue)
    return { map, items: objectItems(map, view.lines), view }
  }
  for (const name of ['atlas', 'mira', 'navy', 'sage', 'studio', 'axis', 'long']) {
    const path = name === 'atlas' ? 'output/pdf/Atlas.pdf' : 'tmp/pdfs/' + name + '.pdf'
    const bytes = new Uint8Array(await readFile(path))
    const before = await inspect(bytes)
    const photo = before.items.find((o) => o.kind === 'image')
    assert(photo?.clips > 0)
    const moved = await edit(bytes, photo.ids, { dx: 12 })
    const scaled = await edit(moved, photo.ids, { dx: -7, scale: 0.85 })
    const after = await inspect(scaled)
    const resized = after.items.find((o) => o.kind === 'image')
    near(resized.box.left, photo.box.left + 5)
    near(width(resized.box), width(photo.box) * 0.85)
    assert.equal(resized.clips, photo.clips)
    assert.equal(after.view.count, before.view.count)
    assert.deepEqual(after.view.lines, before.view.lines)
    await writeFile(out + name + '.pdf', scaled)
  }
  console.log('Seven clipped photo fixtures, sequential move and resize, text and page count OK')
  const source = await example(true, true)
  const { map } = await inspect(source)
  const change = { dx: 110, dy: 4, scale: 0.8 }
  const grouped = await edit(source, [0], change)
  await writeFile(out + 'form-source.pdf', source)
  await writeFile(out + 'form-result.pdf', grouped)
  const moved = await inspect(grouped)
  const old = map.annotations[0],
    link = moved.map.annotations[0]
  near(link.left, 150 + 0.8 * (old.left - 40))
  near(link.top, 94 + 0.8 * (old.top - 90))
  near(width(link), width(old) * 0.8)
  assert.equal(link.target, old.target)
  assert.equal(link.points.length, 1)
  for (const [index, value] of old.points[0].entries()) {
    const pivot = index % 2 ? 310 : 40
    near(link.points[0][index], pivot + (value - pivot) * 0.8 + (index % 2 ? -4 : 110))
  }
  assert.deepEqual(moved.map.regions[1], map.regions[1])
  const both = await edit(grouped, [0, 1], { group: 'join' })
  assert.equal((await inspect(both)).items.filter((i) => i.kind === 'set').length, 1)
  await assert.rejects(() => edit(both, [1], { dx: 5 }), /grubu/)
  const translated = await edit(both, [0, 1], { dx: 10, dy: 15, layer: 'front' })
  const linked = await inspect(translated)
  near(linked.map.annotations[0].left, link.left + 10)
  near(linked.map.annotations[0].top, link.top + 15)
  const split = await edit(translated, linked.items.find((i) => i.kind === 'set').ids, { group: 'split' })
  assert.equal((await inspect(split)).items.filter((i) => i.kind === 'group').length, 2)
  await assert.rejects(() => edit(source, [0], { dx: 330, overlap: true }), /bağlantı/i)
  await assert.rejects(() => edit(source, [0], { dx: -60 }), /sayfa/i)
  const issue = (annotations) =>
    planObjects({ ...map, annotations }, { ...initialPlacement, ids: [0], dx: 1 }).issue
  assert.match(issue([{ ...old, simple: false }]), /Bağlantı/)
  assert.match(issue([{ ...old, right: 385 }]), /Bağlantı/)
  console.log(
    'Reusable Form XObjects, Rect and QuadPoints, group marks, layer order, shared links, bounds OK',
  )
  const plain = await example(false)
  const joined = await edit(plain, [0, 1], { group: 'join' })
  const mixed = await inspect(joined)
  assert.equal(mixed.items.length, 1)
  await assert.rejects(() => modify(joined, 0, { ...mixed.view.lines[0], text: '' }), /grubun/)
  await assert.rejects(() => edit(joined, [0, 1], { layer: 'front' }), /sırasını/)
  const smaller = await edit(joined, [0, 1], { scale: 0.7, dx: 15, dy: 20 })
  const res = await inspect(smaller)
  assert.equal(res.view.lines[0].text, 'Control')
  near(width(res.items[0].box), width(mixed.items[0].box) * 0.7)
  assert.equal(res.items[0].mark, mixed.items[0].mark)
  const parts = await edit(smaller, [0, 1], { group: 'split' })
  assert.deepEqual(
    (await inspect(parts)).items.map((i) => i.kind),
    ['image', 'text'],
  )
  await assert.rejects(() => edit(plain, [0], { dy: 210, overlap: true }), /metin/)
  console.log('Mixed image and text grouping, membership protection, scaling and splitting OK')
  const doc = await PDFDocument.create()
  const page = doc.addPage([600, 400])
  page.drawRectangle({ x: 0, y: 0, width: 600, height: 400, color: rgb(0.9, 0.9, 0.9) })
  page.drawRectangle({ x: 20, y: 100, width: 100, height: 100, color: rgb(1, 0, 0) })
  page.drawRectangle({ x: 80, y: 150, width: 100, height: 100, color: rgb(0, 0, 1) })
  const data = await doc.save()
  const original = await inspect(data)
  assert.deepEqual(
    original.items.map((o) => o.ids),
    [[1], [2]],
  )
  await assert.rejects(() => edit(data, [0], { dx: 5 }), /seçim/)
  await assert.rejects(() => edit(data, [1], { layer: 'front' }), /örtüşüyor/)
  await assert.rejects(() => edit(data, [1], { dx: 60, dy: -50, overlap: true }), /görünmüyor/)
  await assert.rejects(() => edit(data, [1], { scale: 3.6, dy: -190, overlap: true }), /yeniden seçilemiyor/)
  const front = await edit(data, [1], { layer: 'front', overlap: true })
  const back = await edit(front, [2], { layer: 'back', overlap: true })
  const painted = (await inspect(front)).view.image
  assert.notDeepEqual(painted.data, original.view.image.data)
  assert.deepEqual((await inspect(back)).view.image.data, original.view.image.data)
  const snap = align(
    original.map,
    original.items[0].box,
    new Set([1]),
    { ...initialPlacement, dx: 58, dy: -49 },
    4,
  )
  near(snap.dx, 60)
  near(snap.dy, -50)
  console.log('Layer reversal and pixels, locked background, collision and alignment OK')
} finally {
  await v.close()
}
