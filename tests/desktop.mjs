import { enterEditor } from './enter-editor.mjs'
import { _electron as electron } from 'playwright-core'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
await mkdir('tmp/pdfs', { recursive: true })
await mkdir('output/pdf', { recursive: true })
const data = await mkdtemp(resolve('tmp', 'test-user-'))
const packaged = process.argv.includes('--packaged')
const app = await electron.launch({
  executablePath: packaged ? resolve('release/windows/win-unpacked/Forma CV.exe') : require('electron'),
  args: [...(packaged ? [] : ['.']), '--forma-test', '--user-data-dir=' + data],
  timeout: 25000,
})
const page = await app.firstWindow()
await enterEditor(page, true)
const errors = []
page.setDefaultTimeout(8500)
page.on('pageerror', (err) => {
  console.error('Page error', err)
  errors.push(err)
})
page.on('console', (msg) => {
  if (['error', 'warning'].includes(msg.type())) console.log(msg.text().slice(0, 300))
})
const button = (name) => page.getByRole('button', { name, exact: true })
const capture = async (path) => {
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))),
  )
  await page.waitForTimeout(350)
  const png = await app.evaluate(async ({ BrowserWindow }) =>
    (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true }))
      .toPNG()
      .toString('base64'),
  )
  await writeFile(path, Buffer.from(png, 'base64'))
}
async function download(path, selector = 'PDF indir') {
  await page.locator('.toast').waitFor({ state: 'detached' })
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ filePath, canceled: false })
  }, resolve(path))
  await button(selector).click()
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.toast,.pdfMode .hint')].some((n) => n.textContent.includes('kaydedildi')),
  )
  const file = await readFile(path)
  return PDFDocument.load(file)
}
async function fixture() {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const p = doc.addPage([595, 842])
  p.drawRectangle({ x: 0, y: 715, width: 595, height: 127, color: rgb(0.08, 0.26, 0.32) })
  p.drawText('Test Candidate', { font, x: 46, y: 771, size: 25, color: rgb(1, 1, 1) })
  p.drawText('OLD JOB TITLE', { font, x: 46, y: 651, size: 15 })
  p.drawText('Unchanged paragraph', { font, x: 46, y: 550, size: 11 })
  doc.addPage([595, 842]).drawText('Second page unchanged', { font, x: 35, y: 730, size: 12 })
  await writeFile('tmp/pdfs/source.pdf', await doc.save())
}
try {
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.locator('.sheet').first().waitFor({ state: 'attached' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  await capture('output/editor.png')
  console.log(
    'Sheet count',
    await page.locator('.sheet').count(),
    await page.locator('.controls').innerText(),
  )
  for (const [idx, t] of [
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
  ].entries()) {
    await page.locator('.design .choice').nth(idx).click()
    await page.waitForSelector('.sheet .' + t)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(150)
    const metrics = await page
      .locator('.sheet .column')
      .evaluateAll((nodes) =>
        nodes.map((n) => [
          n.className,
          n.clientHeight,
          n.scrollHeight,
          Math.round([...n.children].reduce((sum, b) => sum + b.offsetHeight, 0)),
        ]),
      )
    console.log(t, metrics)
    const dest = idx === 0 ? 'output/pdf/Atlas.pdf' : 'tmp/pdfs/' + t + '.pdf'
    assert.equal(await page.locator('.stage .notice').count(), 0, t + ' unexpected overflow')
    const pdf = await download(dest)
    console.log('PDF pages', pdf.getPageCount())
    assert.equal(pdf.getPageCount(), await page.locator('.sheet').count())
  }
  await page.locator('.design .choice').first().click()
  await page.setViewportSize({ width: 1280, height: 720 })
  await capture('tmp/compact.png')
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.locator('.templateTitle button').click()
  await page.locator('dialog[open]').waitFor()
  await capture('output/sablonlar.png')
  await page.locator('dialog header button').click()
  await page.locator('#form-about .fold').click()
  await page
    .locator('#form-about textarea')
    .fill(('Çalışma örneği ve yetkinlikler. '.repeat(14) + '\n').repeat(18) + 'SON KAYIT')
  await page.waitForFunction(() => document.querySelectorAll('.sheet').length > 1)
  await download('tmp/pdfs/long.pdf')
  await page.locator('[title^="Geri al"]').click()
  await page.locator('[title="Boş CV oluştur"]').click()
  await page.getByLabel('Ad', { exact: true }).fill('Çağrı')
  await page.getByLabel('Soyad', { exact: true }).fill('Əliyev')
  await page.locator('#form-person input[type=file]').setInputFiles('public/deniz.png')
  await page.waitForFunction(() => document.querySelector('.avatar img')?.src.startsWith('data:'))
  await page.waitForFunction(() => document.querySelector('.status').textContent === 'Kaydedildi')
  await page.reload()
  await enterEditor(page)
  await page.waitForSelector('.sheet h1')
  assert.equal(await page.locator('.sheet h1').first().textContent(), 'Çağrı Əliyev')
  await fixture()
  await page.locator('.toolbar input[type=file]').setInputFiles('tmp/pdfs/source.pdf')
  await page.locator('.pdfPage').waitFor()
  await capture('tmp/pdf-editor.png')
  await page.locator('.hit[title="OLD JOB TITLE"]').click()
  await page.locator('.pdfWork textarea').fill('Ürün Tasarımcısı')
  await button('Uygula').click()
  await page.locator('.hit[title="Ürün Tasarımcısı"]').waitFor()
  await button('Metin ekle').click()
  await page.locator('.pdfPage').click({ position: { x: 55, y: 360 } })
  await page.locator('.pdfWork textarea').fill('Yeni deneyim 2026')
  await button('Uygula').click()
  await page.locator('.hit[title="Yeni deneyim 2026"]').waitFor()
  await capture('tmp/pdf-updated.png')
  await download('tmp/pdfs/edited.pdf', 'Kopyayı kaydet')
  await button('Sayfa ekle').click()
  await page.getByText('3 / 3', { exact: true }).waitFor()
  await button('Son PDF değişikliğini geri al').click()
  await page.locator('.hit[title="Yeni deneyim 2026"]').waitFor()
  await page.locator('.hit[title="Yeni deneyim 2026"]').click()
  await button('Seçili metni sil').click()
  await page.locator('.hit[title="Yeni deneyim 2026"]').waitFor({ state: 'detached' })
  await download('tmp/pdfs/removed.pdf', 'Kopyayı kaydet')
  await button('Editöre dön').click()
  await page.locator('.toolbar input[type=file]').setInputFiles('output/pdf/Atlas.pdf')
  await page.locator('.pdfPage').waitFor()
  console.log(
    'Atlas PDF objects',
    await page.locator('.hit').count(),
    await page
      .locator('.lineList button')
      .allTextContents()
      .then((items) => items.slice(0, 10)),
  )
  await capture('tmp/pdf-atlas.png')
  assert.ok((await page.locator('.hit').count()) > 10)
  await page.locator('.hit[title="Deniz Aydın"]').click()
  await page.locator('.pdfWork textarea').fill('Selin Işık')
  await button('Uygula').click()
  await page.locator('.hit[title="Selin Işık"]').waitFor()
  await download('tmp/pdfs/atlas-edited.pdf', 'Kopyayı kaydet')
  await button('Editöre dön').click()
  const scan = await PDFDocument.create()
  const scanImage = await scan.embedPng(await readFile('public/deniz.png'))
  scan.addPage([595, 842]).drawImage(scanImage, { x: 40, y: 600, width: 120, height: 120 })
  await writeFile('tmp/pdfs/image-only.pdf', await scan.save())
  await page.locator('.toolbar input[type=file]').setInputFiles('tmp/pdfs/image-only.pdf')
  await page.locator('.pdfPage').waitFor()
  assert.equal(await page.locator('.hit').count(), 0)
  await button('Metin ekle').click()
  await page.locator('.pdfPage').click({ position: { x: 55, y: 360 } })
  await page.locator('.pdfWork textarea').fill('Yeni satır')
  await button('Uygula').click()
  await page.locator('.hit[title="Yeni satır"]').waitFor()
  await download('tmp/pdfs/image-added.pdf', 'Kopyayı kaydet')
  assert.deepEqual(errors, [])
  console.log('OK', packaged ? 'packaged' : 'development')
} catch (err) {
  console.error(
    await page
      .locator('body')
      .innerText({ timeout: 1800 })
      .catch(() => '')
      .then((v) => v.slice(0, 650)),
  )
  await capture('tmp/failure.png').catch(() => {})
  throw err
} finally {
  await app.close()
}
