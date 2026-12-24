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
const { reviewCV, reviewPDF, masker, outgoing } = await vite.ssrLoadModule('/src/aiReview.ts')
const { defaults } = await vite.ssrLoadModule('/src/memory.ts')
const { followLines } = await vite.ssrLoadModule('/src/pdfIdentity.ts')
await vite.close()
test('private and masked messages never enter a later unmasked context', () => {
  const log = Array.from({ length: 20 }, (_, i) => ({ scope: 'all', role: 'user', text: String(i) }))
  log.push(
    { scope: 'all', role: 'user', text: 'private', local: true },
    { scope: 'all', role: 'user', text: 'hidden', noContext: true },
    { scope: 'jobs', role: 'user', text: 'another scope' },
  )
  const request = outgoing({}, 'test', log, 'all', defaults, masker(undefined, ''))
  assert.deepEqual(
    request.history.map((m) => m.text),
    ['14', '15', '16', '17', '18', '19'],
  )
  assert.deepEqual(
    outgoing({}, 'test', log, 'all', { ...defaults, shareHistory: false }, masker(undefined, '')).history,
    [],
  )
})
test('apply only checked CV fields, enforce locks even on removal and retain stable ids', () => {
  const cv = sample(),
    s = cv.sections.find((v) => v.id === 'jobs'),
    e = s.entries[0]
  e.text = 'Büyüme %24'
  const p = { ...defaults, date: true, role: true, numbers: true, org: true }
  const { cv: next } = proposeCV(cv, 'all', [
    { op: 'profile', fields: { first: 'A', last: 'B', role: 'X' } },
    {
      op: 'entry',
      id: s.id,
      entryId: e.id,
      fields: { date: '2022', org: 'ABC', title: 'Lead', text: 'Büyüme %42' },
    },
    { op: 'removeEntry', id: s.id, entryId: s.entries[1].id },
    { op: 'addSection', kind: 'summary', title: 'Hedef', text: 'Çalışmak' },
  ])
  const result = reviewCV(cv, next, p, masker(cv, ''), [0])
  assert.equal(result.cv.profile.last, 'B')
  assert.equal(result.cv.profile.first, cv.profile.first)
  assert.equal(result.cv.profile.role, cv.profile.role)
  assert.deepEqual(
    result.cv.sections.find((v) => v.id === s.id),
    s,
  )
  assert.equal(result.cv.sections.at(-1).id, next.sections.at(-1).id)
  assert.equal(result.choices.filter((c) => c.locked).length, 6)
  assert.deepEqual(reviewCV(cv, next, defaults, masker(cv, '')).cv, next)
})
test('redaction also protects instructions, personal fields and context history', () => {
  const cv = sample(),
    mask = masker(cv, 'Hassas'),
    p = { ...defaults, mask: true }
  const data = outgoing(
    cvContext(cv, 'all'),
    'Deniz Hassas özel@alan.test +90 555 234 1234 https://demo.test',
    [{ scope: 'all', role: 'user', text: 'önceki bilgi' }],
    'all',
    p,
    mask,
  )
  assert.doesNotMatch(JSON.stringify(data), /Deniz|Aydın|Hassas|özel@|234 1234|demo.test|önceki bilgi/i)
  assert.deepEqual(data.history, [])
  const next = proposeCV(cv, 'all', [
    { op: 'profile', fields: { first: '[GİZLİ]' } },
    { op: 'section', id: 'about', text: '[GİZLİ]' },
  ]).cv
  assert.deepEqual(reviewCV(cv, next, p, mask).cv, cv)
})
test('PDF anchors follow one edit across reorder, refuse duplicate or split matches, and respect locks', () => {
  const row = (id, text, y) => ({ ids: [id], text, x: 20, y, color: '#000000', size: 12, bold: false })
  const a = row(0, '2021', 10),
    b = row(1, 'XYZ', 20),
    c = row(0, '2025', 40)
  assert.deepEqual(followLines([a, b], ['a', 'b'], [b, row(7, '2025', 40)], [c]), ['b', 'a'])
  const unknown = followLines([a, b], ['a', 'b'], [row(1, 'XYZ', 42), row(2, 'XYZ', 42)], [row(0, 'XYZ', 42)])
  assert.equal(
    unknown.some((v) => v === 'a' || v === 'b'),
    false,
  )
  assert.equal(new Set(unknown).size, 2)
  assert.ok(!followLines([a], ['a'], [a, b], [row(0, '2021\nXYZ', 10)]).includes('a'))
  const review = reviewPDF(
    { lines: [a, b] },
    [c, row(1, 'OK', 20)],
    { ...defaults, date: true },
    masker(undefined, ''),
    [],
  )
  assert.equal(review.choices[0].locked, 'Tarih')
  assert.equal(review.lines.length, 1)
  assert.equal(
    reviewPDF({ lines: [a, b] }, [c, b], defaults, masker(undefined, ''), [b], [0]).lines.length,
    0,
  )
})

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
