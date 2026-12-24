import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { sample, section, entry } = await vite.ssrLoadModule('/src/model.ts')
const {
  application,
  freeze,
  differences,
  synchronize,
  included,
  matchPosting,
  detached,
  design,
  applicationPrompt,
} = await vite.ssrLoadModule('/src/applications.ts')
const { cvContext } = await vite.ssrLoadModule('/src/changes.ts')
const info = { company: 'A', position: 'Designer', language: 'İngilizce', posting: 'Figma, Kubernetes' }
const make = (source, name = 'A') => application(source, source, { ...info, company: name }, 'atlas', true)
test('three job-specific orders, visibility and phone isolation', () => {
  const main = sample()
  const group = section('projects', 'Projeler')
  group.entries = ['Fotoğraf', 'Ekonomi', 'Oyun'].map((name) => entry(name))
  main.sections.push(group)
  const original = structuredClone(main)
  const copies = group.entries.map((record, i) => {
    const variant = make(main, 'Company ' + i)
    const e = variant.sections.at(-1).entries
    e.unshift(...e.splice(i, 1))
    return variant
  })
  assert.deepEqual(
    copies.map((d) => d.sections.at(-1).entries[0].title),
    ['Fotoğraf', 'Ekonomi', 'Oyun'],
  )
  copies[0].profile.phone = 'Custom'
  copies[0].sections = included(copies[0].sections, new Set(['jobs', group.entries[1].id]))
  assert.equal(copies[0].sections.at(-1).entries.length, 2)
  for (const c of copies.slice(1)) {
    assert.equal(c.profile.phone, main.profile.phone)
    assert.equal(c.sections.at(-1).entries.length, 3)
    assert.ok(c.sections.some((s) => s.id === 'jobs'))
  }
  assert.deepEqual(main, original)
  assert.notEqual(copies[0].id, copies[1].id)
})
test('apply chosen fields only, keep conflicts, ordering, exclusions and sent snapshots', () => {
  const main = sample()
  const a = make(main),
    b = make(main, 'B'),
    c = freeze(make(main, 'C'))
  const original = structuredClone(c)
  a.profile.phone = 'Local'
  a.sections[1].entries.reverse()
  a.sections[1].entries.pop()
  const order = a.sections[1].entries.map((e) => e.id)
  main.profile.phone = 'Shared'
  main.profile.email = 'shared@example.org'
  main.profile.site = 'example.org'
  main.profile.photo = 'photo'
  main.sections[1].entries[0].title = 'Excluded'
  main.sections[1].entries[2].text = 'New'
  main.updated += 20
  const diffs = differences(main, a)
  assert.equal(diffs.find((r) => r.key === 'p/phone').conflict, true)
  assert.ok(!diffs.some((r) => r.incoming === 'Excluded'))
  const merged = synchronize(main, a, new Set(diffs.filter((d) => d.key !== 'p/site').map((d) => d.key)))
  assert.equal(merged.profile.phone, 'Local')
  assert.equal(merged.profile.email, 'shared@example.org')
  assert.equal(merged.profile.photo, 'photo')
  assert.deepEqual(
    merged.sections[1].entries.map((e) => e.id),
    order,
  )
  assert.equal(merged.sections[1].entries[0].text, 'New')
  assert.deepEqual(
    differences(main, merged)
      .map((d) => d.key)
      .sort(),
    ['p/phone', 'p/site'],
  )
  assert.notEqual(b.profile.email, main.profile.email)
  assert.deepEqual(differences(main, c), [])
  assert.deepEqual(synchronize(main, c, new Set(['p/email'])), original)
  assert.equal(detached(c).application, undefined)
  assert.equal(synchronize(b, a, new Set(['p/email'])), a)
})
test('new and deleted records require explicit approval', () => {
  const main = sample(),
    a = make(main)
  main.sections[1].entries.splice(0, 1, entry('New role'))
  const diff = differences(main, a)
  assert.equal(diff.length, 2)
  assert.equal(synchronize(main, a, new Set()), a)
  const next = synchronize(main, a, new Set(diff.map((d) => d.key)))
  assert.equal(next.sections[1].entries.at(-1).title, 'New role')
  assert.equal(next.sections[1].entries.length, 3)
  assert.equal(differences(main, next).length, 0)
})
test('evidence, ranking, preferences and privacy', () => {
  const main = sample()
  main.color = '#123456'
  main.font = 3
  main.photo = false
  const { results, ranked } = matchPosting(main, 'Figma, Kubernetes, Sepet')
  assert.equal(results[0].evidence, 'Yetenekler')
  assert.deepEqual(results[1].missing, ['kubernetes'])
  assert.equal(ranked[1].entries[0].org, 'Sepet Teknoloji')
  assert.match(ranked.find((s) => s.id === 'skills').text, /^Figma/)
  assert.doesNotMatch(main.sections.find((s) => s.id === 'skills').text, /^Figma/)
  assert.equal(main.sections[1].entries[0].org, 'Pusula Finans')
  const cv = make(main)
  assert.equal(design(cv, 'mira', true).color, main.color)
  assert.equal(design(cv, 'mira', true).font, 3)
  assert.equal(design(cv, 'mira', true).photo, false)
  assert.equal(design(cv, 'mira', false).color, '')
  assert.equal(design(cv, 'mira', false).font, 0)
  assert.equal(design(cv, 'mira', false).photo, true)
  cv.application.baseline.profile.email = 'PRIVATE@EXAMPLE.ORG'
  assert.doesNotMatch(JSON.stringify(cvContext(cv, 'all')), /Kubernetes|PRIVATE@EXAMPLE.ORG|baseline/)
  assert.match(applicationPrompt(info), /Kubernetes/)
})
