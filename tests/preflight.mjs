import { enterEditor } from './enter-editor.mjs'
import { _electron as electron } from 'playwright-core'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { PDFDocument } from 'pdf-lib'
import assert from 'node:assert/strict'
await mkdir('tmp', { recursive: true })
const dir = await mkdtemp(resolve('tmp', 'preflight-'))
const preview = process.argv.includes('--preview')
import { previewDir } from '../scripts/preview.mjs'
const app = await electron.launch({
  executablePath: preview
    ? resolve('release/' + previewDir + '/Forma CV.exe')
    : createRequire(import.meta.url)('electron'),
  args: [...(preview ? [] : ['.']), '--forma-test', '--user-data-dir=' + dir],
  timeout: 35000,
})
const p = await app.firstWindow()
await enterEditor(p, true)
p.setDefaultTimeout(22000)
const errors = []
p.on('pageerror', (e) => {
  console.error(e.message)
  errors.push(e)
})
const outgoing = []
p.on('request', (r) => {
  if (/^https?:/.test(r.url())) outgoing.push(r.url())
})
const button = (name) => p.getByRole('button', { name, exact: true })
const click = (name) => button(name).click()
const l = (s) => p.locator(s).first()
const close = async () => {
  await click('Kapat')
  await l('.print-review').waitFor({ state: 'detached' })
}
const count = (code) => p.locator('.finding[data-code="' + code + '"]').count()
const open = async () => {
  await click('PDF kontrolü')
  await l('.print-review').waitFor()
  await l('.proof-pages canvas').waitFor()
}
async function capture(name) {
  await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  const png = async () =>
    app.evaluate(async ({ BrowserWindow }) =>
      (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true }))
        .toPNG()
        .toString('base64'),
    )
  await png()
  await p.waitForTimeout(650)
  await writeFile('tmp/preflight-' + name + '.png', Buffer.from(await png(), 'base64'))
}
const output = async (name) => {
  const file = resolve(dir, name + '.pdf')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ filePath, canceled: false })
  }, file)
  return file
}
const save = async (name) => {
  const f = await output(name)
  await click('Kontrol edilen PDF’yi kaydet')
  await p.locator('.print-review').waitFor({ state: 'detached' })
  return new Uint8Array(await readFile(f))
}
const set = async (field, v) => l('#form-person [data-field="' + field + '"]').fill(v)
const compare = async (name) => {
  await click(name)
  await p.locator('.comparing canvas').nth(1).waitFor()
  await l('.check-actions p').waitFor()
}
try {
  await p.setViewportSize({ width: 1440, height: 920 })
  await l('.sheet').waitFor()
  // Observe calls in the test process only. No user files or remote services are used.
  await app.evaluate(({ BrowserWindow }) => {
    const wc = BrowserWindow.getAllWindows()[0].webContents
    const print = wc.printToPDF.bind(wc)
    globalThis.testPdf = []
    wc.printToPDF = async (opts) => {
      const bytes = await print(opts)
      globalThis.testPdf.push(bytes)
      return bytes
    }
  })
  await set('linkedin', 'linkedin.com/in/deniz-test')
  await open()
  console.log(
    await l('.check-summary').innerText(),
    await p.locator('.finding').evaluateAll((nodes) => nodes.map((n) => n.dataset.code)),
  )
  assert.equal(await count('link'), 0)
  assert.equal(await count('columns'), 1)
  assert((await count('example')) > 0)
  assert.match(await l('.check-summary').innerText(), /3 doğrulanmış/)
  await capture('overview')
  await click('Düz metin')
  assert.match(await l('pre').innerText(), /Deniz Aydın/)
  await compare('Yalın’ı dene')
  assert.equal(await count('columns'), 0)
  assert.equal(await count('link'), 0)
  await capture('compare')
  await click('İlk sürüme dön')
  const saved = await save('reviewed')
  const checked = await app.evaluate(() => globalThis.testPdf[0].toString('base64'))
  assert.equal(Buffer.from(saved).equals(Buffer.from(checked, 'base64')), true)
  assert.equal(await app.evaluate(() => globalThis.testPdf.length), 2)
  const pdf = await PDFDocument.load(saved)
  assert.equal(pdf.getPageCount(), 1)
  assert(pdf.getPage(0).node.Annots().size() >= 3)
  await writeFile('tmp/preflight-reviewed.pdf', saved)
  await open()
  assert.equal(await app.evaluate(() => globalThis.testPdf.length), 2)
  await close()
  await set('email', 'hatali-adres')
  assert.equal(await p.locator('.check-open b').count(), 0)
  await open()
  assert.equal(await app.evaluate(() => globalThis.testPdf.length), 3)
  assert.equal(await count('format'), 1)
  await l('[data-code="format"] .finding-go').click()
  await p.waitForFunction(() => document.activeElement.dataset.field === 'email')
  await set('email', 'deniz@example.org')
  await set('site', 'https://portfolio.example.org/' + 'uzun-proje-'.repeat(8) + 'son')
  await open()
  console.log('long link', await p.locator('[data-code="link"]').allTextContents())
  assert.equal(await count('link'), 0)
  assert.equal(await p.locator('.finding[data-blocked=true]').count(), 0)
  await save('long-link')
  console.log('Real PDF, three active links, wrapping, reviewed bytes, cache invalidation and field focus OK')
  await set('site', 'portfolio.example.org')
  await p.locator('.design .choice').nth(8).click()
  await open()
  console.log('tracking', await p.locator('[data-code="tracking"]').allTextContents())
  assert.equal(await count('tracking'), 1)
  await click('Düz metin')
  assert.match(await l('pre').innerText(), /K I D E M/)
  await capture('plain')
  await compare('Yalın’ı dene')
  assert.equal(await count('tracking'), 0)
  await click('Düzeni uygula')
  await l('.sheet .pure').waitFor()
  const alternative = await app.evaluate(() => globalThis.testPdf.at(-1).toString('base64'))
  const path = await output('alternative')
  await click('PDF indir')
  await l('.review-saved').waitFor()
  assert((await readFile(path)).equals(Buffer.from(alternative, 'base64')))
  await p.keyboard.press('Control+z')
  await l('.sheet .peak').waitFor()
  await p.locator('.design .choice').nth(1).click()
  await l('#form-jobs .fold').click()
  await l('#form-jobs [data-field="date"]').fill('2025 – 2020')
  await l('#form-jobs [data-field="org"]').fill('https://project.example.org/team')
  await l('#form-jobs textarea').fill(
    'Yeni ürünleri ekip arkadaşlarımla birlikte tasarladım ve sonuçları ölçtüm.\n'.repeat(44) + 'SON SATIR',
  )
  await p.locator('.sheet').nth(1).waitFor()
  const entryPages = await p
    .locator('.sheet')
    .evaluateAll(
      (pages) =>
        pages.filter((pg) =>
          pg.querySelector(
            '[data-entry="' + pages[0].querySelector('[data-part="jobs"][data-entry]').dataset.entry + '"]',
          ),
        ).length,
    )
  assert.equal(entryPages, 2)
  await open()
  assert.equal(await count('date'), 1)
  assert.match(await l('.check-summary').innerText(), /4 doğrulanmış/)
  assert((await count('split-entry')) >= 1)
  await compare('Aralığı daralt')
  await click('Metni kendim kısaltayım')
  await l('.check-actions textarea').fill('Yeni ürünleri ekip arkadaşlarımla tasarladım ve sonuçları ölçtüm.')
  await compare('Kısaltmayı karşılaştır')
  await click('Düz metin')
  assert.match(await l('pre').innerText(), /Yeni ürünleri/)
  assert.match(await p.locator('pre').nth(1).innerText(), /arkadaşlarımla tasarladım/)
  await close()
  assert.match(await l('#form-jobs textarea').inputValue(), /SON SATIR/)
  console.log('Zirve tracking, Yalın, undo, date, split job, spacing and opt-in shortening with cancel OK')
  for (const width of [900, 960, 1040, 1100, 1155, 1200, 1281, 1355, 1400, 1540]) {
    await p.setViewportSize({ width, height: 660 })
    const over = await l('.toolbar').evaluate((n) => n.scrollWidth - n.clientWidth)
    assert(over < 2, 'toolbar ' + width + ' overflows ' + over)
  }
  await p.setViewportSize({ width: 900, height: 640 })
  await open()
  await click('Sonraki sayfa')
  await click('Düz metin')
  assert.match(await l('pre').innerText(), /SON SATIR/)
  await capture('small')
  for (const selector of ['.print-review', '.findings', '.proof-tools', '.print-review footer'])
    assert((await l(selector).evaluate((n) => n.scrollWidth - n.clientWidth)) < 2, selector)
  await close()
  // Simulate a broken print result without changing the CV, then verify the direct save path stops.
  await app.evaluate(({ BrowserWindow }) => {
    const wc = BrowserWindow.getAllWindows()[0].webContents
    const print = wc.printToPDF.bind(wc)
    wc.printToPDF = (opts) => print({ ...opts, pageRanges: '1' })
  })
  await l('#form-jobs [data-field="date"]').fill('2020 – 2025')
  await click('PDF indir')
  await l('.finding[data-code=count]').waitFor()
  assert(await button('Kontrol edilen PDF’yi kaydet').isDisabled())
  await close()
  assert.deepEqual(outgoing, [])
  assert.deepEqual(errors, [])
  console.log('Page navigation, small window, no remote traffic OK')
} catch (e) {
  console.log(
    await p
      .locator('.check-summary,.notice,.check-actions,.toast,.finding[data-blocked=true]')
      .allTextContents(),
  )
  await capture('error').catch(() => {})
  throw e
} finally {
  await app
    .evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) win.destroy()
    })
    .catch(() => {})
  await app.close().catch(() => {})
}
