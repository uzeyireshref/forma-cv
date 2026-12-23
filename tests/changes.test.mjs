import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'

// Load the same TypeScript as the desktop bundle, without binding a TCP port.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { sample } = await vite.ssrLoadModule('/src/model.ts')
const { parseReply, cvContext, pdfContext, proposeCV, proposePDF } =
  await vite.ssrLoadModule('/src/changes.ts')
await vite.close()

test('a single transaction can reorder sections, edit jobs and add a section', () => {
  const base = sample(),
    unchanged = structuredClone(base)
  const { entries } = base.sections.find((s) => s.id === 'jobs')
  const ids = entries.map((e) => e.id).reverse()
  const proposal = proposeCV(base, 'all', [
    { op: 'order', ids: base.sections.map((s) => s.id).reverse() },
    { op: 'entryOrder', id: 'jobs', ids },
    { op: 'entry', id: 'jobs', entryId: ids[0], fields: { org: 'Yeni kurum' } },
    { op: 'removeEntry', id: 'jobs', entryId: ids[1] },
    { op: 'addEntry', id: 'jobs', index: 0, fields: { title: 'Stajyer', date: '2025' } },
    { op: 'addSection', title: 'Projeler', kind: 'list', text: 'Proje A\nProje B' },
    { op: 'design', template: 'pure', font: 2, density: 0.9, photo: false },
  ]).cv
  const jobs = proposal.sections.find((s) => s.id === 'jobs').entries
  assert.equal(jobs[0].title, 'Stajyer')
  assert.equal(jobs[1].org, 'Yeni kurum')
  assert.equal(jobs[1].title, entries.at(-1).title)
  assert.equal(jobs.length, entries.length)
  assert.equal(proposal.sections[0].id, base.sections.at(-1).id)
  assert.equal(proposal.sections.at(-1).text, 'Proje A\nProje B')
  assert.equal(proposal.template, 'pure')
  assert.equal(proposal.profile.photo, base.profile.photo)
  assert.deepEqual(base, unchanged)
})
test('reject out-of-scope, unsafe, invalid or partial edits atomically', () => {
  const cv = sample(),
    copy = structuredClone(cv)
  for (const op of [
    { op: 'order', ids: ['about', 'about'] },
    { op: 'design', template: 'other' },
    { op: 'design', color: 'url(example)' },
    { op: 'profile', fields: { photo: 'data:' } },
    { op: 'entry', id: 'school', entryId: 'missing', fields: { title: 'x' } },
    { op: 'code', script: 'invalid' },
    { op: 'profile', fields: JSON.parse('{"__proto__":{"changed":true}}') },
  ]) {
    assert.throws(() => proposeCV(cv, 'all', [{ op: 'profile', fields: { first: 'Yeni' } }, op]))
    assert.deepEqual(cv, copy)
  }
  assert.throws(() => proposeCV(cv, 'profile', [{ op: 'removeSection', id: 'about' }]))
  assert.throws(() => proposeCV(cv, 'design', [{ op: 'section', id: 'about', title: 'Özet' }]))
  assert.throws(() => parseReply('{"message":"eksik","changes":['))
  assert.equal(parseReply('{"message":"Sorunuz nedir?","changes":[]}').changes.length, 0)
})
test('document context excludes image data and irrelevant documents', () => {
  const cv = sample()
  cv.profile.photo = 'data:image/jpeg;base64,PRIVATE'
  for (const s of ['all', 'profile', 'design', 'jobs', 'about']) {
    const ctx = JSON.stringify(cvContext(cv, s))
    assert.doesNotMatch(ctx, /PRIVATE/)
    if (!['all', 'profile'].includes(s)) assert.ok(!ctx.includes(cv.profile.email))
  }
  const entry = cv.sections.find((s) => s.id === 'jobs').entries[0]
  const key = 'entry/' + entry.id
  assert.deepEqual(cvContext(cv, key).section.entries, [entry])
  assert.throws(() => proposeCV(cv, key, [{ op: 'removeEntry', id: 'jobs', entryId: entry.id }]))
})
test('PDF operations are restricted to known lines and bounded positions', () => {
  const view = {
    width: 595,
    height: 842,
    image: 'PRIVATE',
    lines: ['Bir', 'İki'].map((text, i) => ({
      ids: [i],
      x: 12,
      y: 50 + i * 25,
      size: 12,
      color: '#123456',
      text,
      bold: false,
      width: 21,
    })),
  }
  const shared = pdfContext(view, 0, '1')
  assert.equal(shared.lines[0].text, 'İki')
  assert.doesNotMatch(JSON.stringify(shared), /PRIVATE|Bir|ids/)
  assert.throws(() => proposePDF(view, '1', [{ op: 'line', index: 0, text: 'X' }]))
  assert.throws(() => proposePDF(view, 'page', [{ op: 'line', index: 0, x: 603 }]))
  assert.throws(() => proposePDF(view, 'page', [{ op: 'line', index: 0, ids: [2] }]))
  assert.throws(() =>
    proposePDF(view, 'page', [
      { op: 'line', index: 0 },
      { op: 'line', index: 0 },
    ]),
  )
  const [line] = proposePDF(view, '1', [{ op: 'line', index: 1, text: 'Son', bold: true }])
  assert.deepEqual(line.ids, [1])
  assert.equal(line.text, 'Son')
  assert.equal(view.lines[1].text, 'İki')
})
