import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { analyze, person } = await vite.ssrLoadModule('/src/preflight.ts')
const { saveChecked } = await vite.ssrLoadModule('/src/printCheck.ts')
const { contactHref } = await vite.ssrLoadModule('/src/pdfLinks.ts')
const { blank, entry } = await vite.ssrLoadModule('/src/model.ts')
const rect = { left: 0.1, top: 0.1, right: 0.4, bottom: 0.13 }
const make = (name = 'Ayla') => {
  const cv = blank()
  cv.template = 'pure'
  cv.profile.first = name
  cv.profile.email = 'ayla@cv.test'
  const at = person('email')
  const href = contactHref('email', cv.profile.email)
  const box = { ...rect, top: 0.2, bottom: 0.23 }
  const fields = [
    { at: person('first'), text: name, rect },
    { at, href, rect: box, text: cv.profile.email },
  ]
  const source = { pages: [fields], overflow: false }
  const page = {
    plain: name + '\n' + cv.profile.email,
    rows: [
      { box: rect, text: name, order: 0 },
      { box, text: cv.profile.email, order: 1 },
    ],
    links: [{ uri: href, box }],
    linkError: false,
  }
  const report = () => analyze(cv, source, [page])
  return { cv, source, page, report, fields, codes: () => report().findings.map((f) => f.code) }
}
test('Matching text and mail target, include only web/email links', () => {
  const { report } = make()
  assert.deepEqual(report().findings, [])
  assert.equal(report().links, 1)
  assert.equal(contactHref('site', 'someone.test'), 'https://someone.test/')
  assert.equal(contactHref('linkedin', 'linkedin.com/in/test'), 'https://linkedin.com/in/test')
  for (const v of ['file:///C:/secret', 'javascript:alert(1)', 'https://user:pass@domain.test/'])
    assert.equal(contactHref('project', v), '')
  assert.equal(contactHref('linkedin', 'linkedin.com.any.test'), '')
  assert.equal(contactHref('email', 'a@b.test?subject=x'), '')
})
test('Wrong target, oversized or misplaced hit area and missing region warn independently of network', () => {
  const { page, codes, fields } = make()
  const [link] = page.links
  page.links = [{ ...link, uri: 'mailto:other@cv.test' }]
  assert.deepEqual(codes(), ['link'])
  page.links = [{ ...link, box: rect }]
  assert.deepEqual(codes(), ['link'])
  page.links = [{ ...link, box: { left: 0, right: 1, top: 0, bottom: 1 } }]
  assert.deepEqual(codes(), ['link'])
  page.links = [link]
  fields[1].hit = [link.box, { ...link.box, top: 0.24, bottom: 0.27 }]
  assert.deepEqual(codes(), ['link'])
  page.links.push({ ...link, box: fields[1].hit[1] })
  assert.deepEqual(codes(), [])
})
test('Hard stops for lost source fields, overflow, blank and mismatched page count', async () => {
  const { cv, page, source, fields, codes, report } = make()
  fields[0].overflow = true
  assert(report().findings.some((f) => f.code === 'overflow' && f.block))
  fields[0].overflow = false
  page.plain = ' '
  assert(codes().includes('blank'))
  page.plain = 'ayla@cv.test'
  page.rows.shift()
  assert(codes().includes('missing'))
  fields.shift()
  assert(codes().includes('source'))
  assert(analyze(cv, source, [page, page]).findings.some((f) => f.code === 'count' && f.block))
  const proof = { cv, report: report(), bytes: new Uint8Array() }
  await assert.rejects(() => saveChecked(proof, { ...cv }), /değişti/)
  await assert.rejects(() => saveChecked(proof, cv), /engelleri/)
})
test('Contact, sample data, dates, orphan headings and cross-page jobs point to editable fields', () => {
  const { cv, source, page, fields } = make()
  cv.profile.email = ''
  cv.profile.first = 'Deniz'
  cv.profile.last = 'Aydın'
  cv.profile.photo = '/deniz.png'
  cv.template = 'atlas'
  const job = entry('Designer', 'Pusula Finans', '05/2023 – 02/2023', 'First part Second part')
  cv.sections.find((s) => s.id === 'jobs').entries.push(job)
  const at = { section: 'jobs', entry: job.id, field: 'text' }
  fields.push(
    { at: { section: 'jobs', field: 'title' }, rect, heading: true, orphan: true, text: 'İş deneyimi' },
    { at, rect, text: 'First part' },
  )
  source.pages.push([{ at, rect, text: 'Second part' }])
  const report = analyze(cv, source, [page, page])
  for (const code of ['photo', 'example', 'contact', 'date', 'orphan', 'split-entry'])
    assert(
      report.findings.some((f) => f.code === code),
      code,
    )
  assert.deepEqual(report.findings.find((f) => f.code === 'date').at, { ...at, field: 'date' })
  assert.equal(report.findings.find((f) => f.code === 'split-entry').page, 1)
})
test('Spaced heading and split word distinguished from separate glyphs on one baseline', () => {
  const { page, codes } = make('Tasarımcı')
  page.plain = 'T A S A R I M C I\nayla@cv.test'
  assert.deepEqual(codes(), ['tracking'])
  page.plain = 'Tasarımcı\nayla@cv.test'
  page.rows[0].text = 'Tasa'
  page.rows.splice(1, 0, { box: rect, text: 'rımcı', order: 0.5 })
  assert.deepEqual(codes(), [])
  page.rows[1].box = { ...rect, top: 0.12, bottom: 0.14 }
  assert.deepEqual(codes(), ['word'])
})
