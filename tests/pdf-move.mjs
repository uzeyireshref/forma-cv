import { enterEditor } from './enter-editor.mjs'
import { _electron as electron } from 'playwright-core'
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
const preview = process.argv.includes('--preview')
await mkdir('tmp', { recursive: true })
const dir = await mkdtemp(resolve('tmp', 'pdf-move-'))
const source = resolve(dir, 'Sample.pdf')
const doc = await PDFDocument.create()
const page = doc.addPage([595, 842])
const titleFont = await doc.embedFont(StandardFonts.TimesRomanBold)
page.drawText('Deniz Aydin', { x: 62, y: 751, size: 30, font: titleFont, color: rgb(0.04, 0.19, 0.24) })
page.drawText('Product Designer', { x: 62, y: 712, size: 16 })
page.drawText('Experience', { x: 62, y: 628, size: 20 })
page.drawText('Research', { x: 62, y: 583, size: 14 })
doc.addPage([595, 842]).drawText('Second page', { x: 20, y: 700 })
const bytes = await doc.save()
await writeFile(source, bytes)
const app = await electron.launch({
  executablePath: preview ? resolve('release/Forma CV 0.5 Onizleme/Forma CV.exe') : require('electron'),
  args: [...(preview ? [] : ['.']), '--forma-test', '--user-data-dir=' + dir],
  timeout: 30000,
})
const p = await app.firstWindow()
await enterEditor(p, true)
const errors = []
p.on('pageerror', (e) => {
  console.log(e.message)
  errors.push(e)
})
p.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 200))
})
p.setDefaultTimeout(12000)
const l = (s) => p.locator(s).first()
const btn = (name) => p.getByRole('button', { name, exact: true })
const click = (name) => btn(name).click()
const press = (key) => p.keyboard.press(key)
const name = 'Deniz Aydin'
const hit = l('.hit[title="' + name + '"]')
const box = async (el) => {
  const b = await el.boundingBox()
  assert.ok(b)
  return b
}
const capture = async (file) => {
  await p.waitForTimeout(350)
  const data = await app.evaluate(async ({ BrowserWindow }) =>
    (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true }))
      .toPNG()
      .toString('base64'),
  )
  await writeFile('tmp/' + file + '.png', Buffer.from(data, 'base64'))
}
const drag = async (el, dx, dy, done = true) => {
  const r = await box(el),
    page = await box(l('.pdfPage'))
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + (dx * page.width) / 595, y + (dy * page.height) / 842, { steps: 6 })
  if (done) await p.mouse.up()
}
const location = async () =>
  hit.evaluate((el) => [parseFloat(el.style.left) * 5.95, parseFloat(el.style.top) * 8.42])
const waitX = async (x) =>
  p.waitForFunction(
    ({ x, name }) => {
      const hit = Array.from(document.querySelectorAll('.hit')).find((h) => h.title === name)
      return (
        hit &&
        Math.abs(parseFloat(hit.style.left) * 5.95 - x) < 0.16 &&
        !document.querySelector('.move-panel')
      )
    },
    { x, name },
  )
const save = async (path) => {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ filePath, canceled: false })
  }, path)
  await click('Kopyayı kaydet')
}
try {
  await p.setViewportSize({ width: 1400, height: 920 })
  await l('.sheet').waitFor()
  await l('.toolbar input[type=file]').setInputFiles(source)
  await hit.waitFor()
  const original = await location()
  await drag(hit, 70, 0, false)
  await l('.move-target').waitFor()
  await press('Escape')
  await p.mouse.up()
  assert.equal(await p.locator('.move-panel, .pdfWork textarea').count(), 0)
  assert.deepEqual(await location(), original)
  await p.keyboard.down('Shift')
  await drag(hit, 55, 10)
  await p.keyboard.up('Shift')
  const x = p.getByLabel('Soldan (pt)'),
    y = p.getByLabel('Üstten (pt)')
  assert.equal(Number(await y.inputValue()), 91)
  assert.ok(Math.abs(Number(await x.inputValue()) - 117) < 1)
  await press('Shift+ArrowRight')
  assert.ok(Math.abs(Number(await x.inputValue()) - 127) < 1)
  await press('ArrowDown')
  assert.equal(Number(await y.inputValue()), 92)
  await y.fill('130')
  assert.equal(await btn('Taşımayı uygula').isDisabled(), true)
  await l('.move-panel .notice').waitFor()
  await x.fill('590')
  await p.getByText(/Hedef sayfanın dışında/).waitFor()
  await x.fill('74')
  await y.fill('91')
  await click('Taşımayı uygula')
  await waitX(74)
  await press('Control+z')
  await waitX(62)
  await press('Control+y')
  await waitX(74)
  console.log('Direct drag, cancel, axis lock, keyboard, collision, validation, undo and redo OK')
  await save(source)
  await l('.pdfMode [role=alert]').waitFor()
  assert.deepEqual(new Uint8Array(await readFile(source)), bytes)
  const out = resolve(dir, 'Moved.pdf')
  await save(out)
  await p.getByText('PDF kopyası kaydedildi.').waitFor()
  assert.equal((await PDFDocument.load(await readFile(out))).getPageCount(), 2)
  await click('Büyüt')
  await click('Taşı')
  await hit.click()
  await l('.move-target').waitFor()
  await p.keyboard.down('Alt')
  await drag(l('.move-target'), 12, 22)
  await p.keyboard.up('Alt')
  assert.ok(Math.abs(Number(await x.inputValue()) - 86) < 0.6)
  assert.ok(Math.abs(Number(await y.inputValue()) - 113) < 0.6)
  await press('Escape')
  await press('Escape')
  await hit.click()
  await l('.pdfWork textarea').waitFor()
  await x.fill('96')
  await click('Uygula')
  await waitX(96)
  await press('Control+z')
  await waitX(74)
  await click('Editöre dön')
  await l('.sheet').waitFor()
  await l('.toolbar input[type=file]').setInputFiles(out)
  await waitX(74)
  await click('Editöre dön')
  await l('.sheet').waitFor()
  console.log('Original protected, magnification, numeric-only edit, saved copy reopened OK')
  await l('.toolbar input[type=file]').setInputFiles('output/pdf/Atlas.pdf')
  const atlas = l('.hit[title="Deniz Aydın"]')
  await atlas.waitFor()
  await click('Taşı')
  await drag(atlas, 40, 0)
  await l('.move-target').waitFor()
  await capture('pdf-move')
  await p.setViewportSize({ width: 900, height: 640 })
  await capture('pdf-move-small')
  for (const selector of ['.toolbar', '.controls', '.pdfWork .panel']) {
    const over = await l(selector).evaluate((el) => el.scrollWidth - el.clientWidth)
    assert.ok(over < 2, selector + ': overflow ' + over)
  }
  await click('Taşımayı uygula')
  await p.getByText('Metin taşındı. PDF kontrol edildi.').waitFor()
  assert.deepEqual(errors, [])
  console.log('Multi-object template and compact screen OK')
} catch (e) {
  await capture('pdf-move-error').catch(() => {})
  console.error(await p.locator('.pdfMode .notice,.pdfMode [role=status]').allTextContents())
  throw e
} finally {
  await app
    .evaluate(({ BrowserWindow }) => {
      for (const win of BrowserWindow.getAllWindows()) win.destroy()
    })
    .catch(() => {})
  await app.close().catch(() => {})
}
