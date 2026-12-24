import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { templates, sample, columnOf, entry, section, hasContent, twoColumns } =
  await vite.ssrLoadModule('/src/model.ts')
const { choices, reorder, adjacent, itemKey } = await vite.ssrLoadModule('/src/order.ts')
const { hitTest } = await vite.ssrLoadModule('/src/sortGeometry.ts')
const { cvContext } = await vite.ssrLoadModule('/src/changes.ts')
await vite.close()

const visible = (cv, lane) =>
  cv.sections.filter((s) => hasContent(s) && columnOf(cv, s.id) === lane).map((s) => s.id)
const ids = (cv) => cv.sections.flatMap((s) => [s.id, ...s.entries.map((e) => e.id)]).sort()
for (const { id } of templates) {
  test(id + ' · bölüm ve kayıt kimliklerini, boş konumları ve AI seçimini korur', () => {
    const cv = sample()
    cv.template = id
    const group = cv.sections.find((s) => s.id === 'jobs')
    const blank = entry()
    group.entries.splice(1, 0, blank)
    cv.sections.splice(1, 0, section('hidden', 'Gizli'))
    const original = structuredClone(cv)
    const source = { section: 'jobs', entry: group.entries[0].id }
    const scope = 'entry/' + source.entry
    const moved = { ...cv, ...reorder(cv, source, { column: 'main', before: null }) }
    const entries = moved.sections.find((s) => s.id === 'jobs').entries
    assert.deepEqual(entries, [group.entries[2], blank, group.entries[3], group.entries[0]])
    assert.equal(entries.at(-1), group.entries[0])
    assert.deepEqual(cvContext(moved, scope), cvContext(cv, scope))
    assert.equal(reorder(moved, source, { column: 'main', before: null }), undefined)
    assert.equal(reorder(moved, source, { column: 'side', before: null }), undefined)
    assert.equal(reorder(cv, source, { column: 'main', before: 'unknown' }), undefined)
    assert.equal(
      reorder(cv, { section: 'jobs', entry: blank.id }, { column: 'main', before: null }),
      undefined,
    )
    assert.equal(reorder(cv, { section: 'person' }, { column: 'main', before: null }), undefined)
    const first = { section: 'about' }
    const after = { ...cv, ...reorder(cv, first, adjacent(cv, first, 1)) }
    assert.equal(visible(after, 'main')[1], 'about')
    assert.equal(after.sections[1], cv.sections[1])
    assert.deepEqual(visible(cv, 'side'), visible(after, 'side'))
    assert.deepEqual(ids(cv), ids(after))
    const cross = reorder(cv, first, { column: 'side', before: null })
    if (twoColumns(id)) {
      const right = { ...cv, ...cross }
      assert.deepEqual(visible(right, 'side'), [...visible(cv, 'side'), 'about'])
      assert.deepEqual(visible(right, 'main'), visible(cv, 'main').slice(1))
      assert.equal(columnOf({ ...right, template: 'pure' }, 'about'), 'main')
      assert.equal(columnOf({ ...right, template: id === 'atlas' ? 'sage' : 'atlas' }, 'about'), 'main')
      assert.equal(right.sections[1], cv.sections[1])
      const back = { ...right, ...reorder(right, first, { column: 'main', before: 'jobs' }) }
      assert.deepEqual(visible(back, 'main'), visible(cv, 'main'))
      assert.deepEqual(visible(back, 'side'), visible(cv, 'side'))
      assert.deepEqual(ids(right), ids(cv))
    } else assert.equal(cross, undefined)
    assert.deepEqual(cv, original)
  })
}

test('tüm bölümler tek sütunda olduğunda boş yan sütuna dönüş mümkündür', () => {
  let cv = sample()
  for (const section of visible(cv, 'side'))
    cv = { ...cv, ...reorder(cv, { section }, { column: 'main', before: null }) }
  assert.deepEqual(visible(cv, 'side'), [])
  const item = { section: 'skills' }
  const slots = choices(cv, item).lanes.find((l) => l.column === 'side').slots
  assert.equal(slots.length, 1)
  const layout = {
    groups: new Map(),
    regions: [{ column: 'side', left: 0, right: 100, top: 0, bottom: 800, start: 120, x: 20, width: 60 }],
  }
  const drop = hitTest(layout, item, choices(cv, item), 50, 230)
  assert.equal(drop.top, 120)
  cv = { ...cv, ...reorder(cv, item, drop.slot) }
  assert.deepEqual(visible(cv, 'side'), ['skills'])
})

test('çok sayfalı kayıtta tek hedef, devam sayfası, geçersiz alan ve sabit profil', () => {
  const cv = sample(),
    [one, two, three] = cv.sections.find((s) => s.id === 'jobs').entries
  const a = { column: 'main', left: 200, right: 540, top: 0, start: 100, bottom: 500, x: 220, width: 300 }
  const b = { ...a, top: 550, start: 550, bottom: 1100 }
  const group = (...rects) => ({ parts: rects.map(([region, top, bottom]) => ({ region, top, bottom })) })
  const key = (entry) => itemKey({ section: 'jobs', entry: entry?.id })
  const layout = {
    regions: [a, b],
    groups: new Map([
      [key(), group([a, 130, 500], [b, 550, 940])],
      [key(one), group([a, 150, 500], [b, 550, 710])],
      [key(two), group([b, 720, 810])],
      [key(three), group([b, 810, 940])],
    ]),
  }
  const source = { section: 'jobs', entry: three.id }
  const at = (x, y) => hitTest(layout, source, choices(cv, source), x, y)
  assert.equal(at(230, 170).slot.before, one.id)
  assert.equal(at(230, 610).slot.before, two.id)
  assert.equal(at(230, 850).slot.current, true)
  for (const point of [
    [120, 270],
    [300, 80],
    [300, 525],
    [300, 990],
    [560, 730],
  ])
    assert.equal(at(...point), undefined)
})
