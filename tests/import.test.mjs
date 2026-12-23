import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { parseCV, pageBreaks, variations } = await vite.ssrLoadModule('/src/importCV.ts')
const { contextHistory, cvDiff, pdfDiff } = await vite.ssrLoadModule('/src/memory.ts')
const { templates } = await vite.ssrLoadModule('/src/model.ts')
await vite.close()

function page(...rows) {
  return {
    width: 595,
    height: 842,
    rows: rows.map((r, i) => {
      const [text, x = 30, y = 35 + i * 22, size = 11] = Array.isArray(r) ? r : [r]
      return { x, y, size, text, width: text.length * 5 }
    }),
  }
}
const sample = page(
  ['Ada Yılmaz', 30, 31, 26],
  'Web Tasarımcısı',
  'ada@example.com',
  '+90 555 555 55 55',
  'İstanbul, Türkiye',
  'ÖZET',
  'Yazılım ve tasarım.',
  'İŞ DENEYİMİ',
  'Tasarımcı',
  'Firma',
  '2020 – 2022',
  '• İlk görev',
)
test('Turkish PDF preserves contact info, multiline descriptions and continuation pages', () => {
  const more = page(
    '• İkinci görev',
    'EĞİTİM',
    'Programlama',
    'Okul',
    'YETENEKLER',
    'Figma • React',
    'DİLLER',
    'Türkçe',
  )
  const cv = parseCV([sample, more], 'Örnek')
  assert.equal(cv.profile.last, 'Yılmaz')
  assert.equal(cv.profile.role, 'Web Tasarımcısı')
  assert.equal(cv.profile.phone, '+90 555 555 55 55')
  assert.equal(cv.profile.email, 'ada@example.com')
  assert.equal(cv.profile.location, 'İstanbul, Türkiye')
  const job = cv.sections.find((s) => s.id === 'jobs').entries[0]
  assert.equal(job.date, '2020 – 2022')
  assert.equal(job.text, 'İlk görev\nİkinci görev')
  assert.equal(cv.sections.find((s) => s.id === 'skills').text, 'Figma\nReact')
  assert.equal(cv.sections.find((s) => s.id === 'school').entries[0].org, 'Okul')
})
test('Parallel columns, split digits, nested project URLs, labels and page ownership', () => {
  const person = page(
    ['Sam Jones', 25, 35, 23],
    'Designer',
    'sam@example.org',
    ['WORK EXPERIENCE', 20, 140],
    ['SKILLS', 320, 140],
    ['Engineer', 20, 165, 14],
    ['Kotlin', 320, 165],
    ['Studio', 20, 182],
    ['TypeScript', 320, 183],
    ['09/201 4 - 06/201 9', 20, 200],
    ['Baku', 230, 200],
    ['PERSONAL PROJECTS', 320, 215],
    ['Photo', 320, 240, 14],
    ['Created an app.', 320, 256],
    ['github.com/demo/photo', 320, 275],
  )
  const cv = parseCV([person], 'demo')
  const jobs = cv.sections.find((s) => s.id === 'jobs').entries
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].date, '09/2014 - 06/2019')
  assert.equal(cv.sections.find((s) => s.id === 'skills').text, 'Kotlin\nTypeScript')
  assert.match(
    cv.sections.find((s) => s.id === 'projects').entries[0].text,
    /https:\/\/github\.com\/demo\/photo/,
  )
  assert.deepEqual(pageBreaks([person, page('More projects'), sample]), [false, false, true])
})
test('A larger second degree after wrapped body text starts a new education entry', () => {
  const cv = parseCV(
    [
      page(
        ['Ada Yılmaz', 25, 30, 24],
        ['EDUCATION', 25, 80, 14],
        ['First degree', 25, 100, 12],
        ['College', 25, 113, 12],
        ['2019 - 2022', 25, 126, 8],
        ['Coursework in design and layout.', 34, 149, 9],
        ['Second degree', 25, 173, 12],
        ['University', 25, 186, 12],
        ['2015 - 2019', 25, 199, 8],
      ),
    ],
    'Studies',
  )
  const records = cv.sections.find((s) => s.id === 'school').entries
  assert.deepEqual(
    records.map((r) => r.title),
    ['First degree', 'Second degree'],
  )
})

test('Azerbaijani headings and independent copies for all templates', () => {
  const cv = parseCV(
    [
      page(
        ['Lalə Əliyeva', 20, 35, 23],
        'Mühəndis',
        'Haqqımda',
        'Yazı',
        'İş təcrübəsi',
        'Mühəndis',
        'Şirkət',
        'Təhsil',
        'Universitet',
        'Bacarıqlar',
        'Python',
        'Dil bilikləri',
        'Azərbaycanca',
      ),
    ],
    'my CV',
  )
  assert.equal(cv.sections.find((s) => s.id === 'jobs').entries[0].org, 'Şirkət')
  assert.equal(cv.sections.find((s) => s.id === 'lang').text, 'Azərbaycanca')
  const docs = variations(
    cv,
    templates.map((t) => t.id),
  )
  assert.equal(new Set(docs.map((d) => d.id)).size, 10)
  docs[0].profile.first = 'new'
  docs[0].sections[0].text = 'other'
  assert.equal(docs[1].profile.first, 'Lalə')
  assert.equal(docs[1].sections[0].text, 'Yazı')
})
test('Journal records changes without images. Prompt context stays scoped and excludes GitHub review.', () => {
  const cv = parseCV([sample], 'test')
  cv.profile.photo = 'data:image/jpeg;secret'
  const after = structuredClone(cv)
  after.profile.last = 'Test'
  const diff = cvDiff(cv, after)
  assert.deepEqual(diff, [{ field: 'Soyad', before: 'Yılmaz', after: 'Test' }])
  const item = { role: 'event', text: 'Uygulandı', scope: 'profile', diff }
  const messages = contextHistory([item, { ...item, scope: 'about' }, { ...item, local: true }], 'profile')
  assert.deepEqual(messages, [{ role: 'assistant', text: 'Uygulandı\nSoyad → Test' }])
  assert.equal(contextHistory(Array(12).fill(item), 'profile').length, 6)
  const line = { text: 'Original', x: 3, y: 4, size: 12, ids: [1], color: '#111111' }
  const pdf = pdfDiff({ lines: [line] }, [
    { ...line, text: 'New' },
    { ...line, text: 'Added', ids: [] },
  ])
  assert.match(pdf[0].before, /Original/)
  assert.match(pdf[0].after, /New/)
  assert.equal(pdf[1].before, '')
})
