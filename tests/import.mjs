import { enterEditor } from './enter-editor.mjs'
import { _electron as electron } from 'playwright-core'
import { PDFDocument } from 'pdf-lib'
import { mkdir, mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
await mkdir('tmp/pdfs', { recursive: true })
const data = await mkdtemp(resolve('tmp', 'transfer-user-'))
const packaged = process.argv.includes('--packaged')
const app = await electron.launch({
  executablePath: packaged ? resolve('release/windows/win-unpacked/Forma CV.exe') : require('electron'),
  args: [...(packaged ? [] : ['.']), '--forma-test', '--user-data-dir=' + data],
  timeout: 45000,
})
const page = await app.firstWindow()
await enterEditor(page, true)
page.setDefaultTimeout(16000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const btn = (name) => page.getByRole('button', { name, exact: true })
const text = () =>
  page
    .locator('.transfer-paper .sheet')
    .allTextContents()
    .then((rows) => rows.join(' '))
const capture = async (path) => {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))),
  )
  await page.waitForTimeout(650)
  const png = await app.evaluate(async ({ BrowserWindow }) =>
    (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true }))
      .toPNG()
      .toString('base64'),
  )
  await writeFile(path, Buffer.from(png, 'base64'))
}
async function open(file) {
  await page.locator('.toolbar input[type=file]').setInputFiles(file)
  await page.locator('.pdfPage').waitFor()
  await btn('Şablona aktar').click()
  await page.locator('.transfer-paper .sheet').first().waitFor({ timeout: 70000 })
}
async function exportPDF(dest) {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ filePath, canceled: false })
  }, resolve(dest))
  await btn('PDF indir').click()
  await page.getByText('PDF kaydedildi.', { exact: true }).waitFor()
  assert.ok((await PDFDocument.load(await readFile(dest))).getPageCount() > 0)
}
async function done() {
  await btn('Aktarımı kapat').click()
  await btn('Editöre dön').click()
}
try {
  await page.setViewportSize({ width: 1420, height: 920 })
  await open('output/pdf/Atlas.pdf')
  const input = page.getByPlaceholder('Adınız', { exact: true })
  assert.equal(await input.inputValue(), 'Deniz')
  assert.equal(await page.locator('.transfer-paper .sheet img').count(), 1)
  assert.equal(await page.locator('#form-jobs small').textContent(), '3')
  assert.match(await text(), /İstanbul Bilgi Üniversitesi/)
  await btn('Yalın').click()
  await btn('Mira').click()
  await btn('Karşılaştır').click()
  await page.locator('.transfer .app-compare .sheet h1').first().waitFor()
  await page.getByLabel('Sağ önizleme').selectOption('studio')
  assert.equal(await page.locator('.transfer-tiles [aria-pressed=true]').count(),3)
  await btn('Tek önizleme').click()
  await capture('output/pdf-aktarim.png')
  await input.fill('Deniz Ece')
  await btn('3 CV oluştur').click()
  await page.locator('.sheet.atlas, .sheet .atlas').first().waitFor()
  await page.reload()
  await enterEditor(page)
  await page.locator('.sheet h1').first().waitFor()
  assert.match(await page.locator('.sheet h1').first().textContent(), /Deniz Ece/)
  await input.fill('Değişti')
  await btn('CV’lerim').click()
  assert.equal(await page.locator('.doc').count(), 4)
  await page.locator('.doc .left').filter({ hasText: 'Yalın' }).click()
  assert.equal(await input.inputValue(), 'Deniz Ece')
  await exportPDF('tmp/pdfs/converted.pdf')
  console.log('Import, photo, editable fields, three independent variants, reload and PDF export passed')
  const multi = await PDFDocument.create()
  for (const [index, rows] of [
    ['Jane Stone', 'Designer', 'jane@example.com', 'Experience', 'Designer', 'Blue Studio'],
    ['Education', 'Baku University', 'Skills', 'Typography'],
    ['Alice White', 'Engineer', 'alice@example.com', 'Skills', 'Kotlin'],
  ].entries()) {
    const p = multi.addPage([595, 842])
    rows.forEach((r, i) => p.drawText(r, { x: 60, y: 775 - i * 35, size: !i && index !== 1 ? 25 : 12 }))
  }
  await open({ name: 'multi.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await multi.save()) })
  assert.match(await text(), /Baku University/)
  assert.doesNotMatch(await text(), /Kotlin/)
  await page.getByLabel('İncelenen CV').selectOption('1')
  assert.match(await text(), /Alice White/)
  await btn('PDF metni ve sayfalar').click()
  await page.locator('.transfer-text input').last().uncheck()
  assert.match(await text(), /Kotlin/)
  await page.locator('.transfer-text input').last().check()
  await page.setViewportSize({ width: 900, height: 640 })
  await btn('Bilgileri kontrol et').click()
  await btn('Tümünü seç').click()
  await btn('20 CV oluştur').waitFor()
  assert.ok(
    await page
      .locator('.transfer')
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1),
  )
  await capture('tmp/transfer-small.png')
  await btn('20 CV oluştur').click()
  await btn('CV’lerim').click()
  assert.equal(await page.locator('.doc').count(), 24)
  assert.equal(await page.locator('.doc').filter({ hasText: 'Jane Stone' }).count(), 10)
  assert.equal(await page.locator('.doc').filter({ hasText: 'Alice White' }).count(), 10)
  await page.keyboard.press('Escape')
  console.log('3 pages, 2 CVs, manual split and small screen passed')
  await page.setViewportSize({ width: 1360, height: 880 })
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 1190
    c.height = 1684
    const ctx = c.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = 'black'
    ctx.font = 'bold 64px Arial'
    ctx.fillText('Deniz Kaya', 90, 160)
    ctx.font = '36px Arial'
    ctx.fillText('Software Engineer', 90, 234)
    ctx.fillText('deniz@example.com', 90, 305)
    ctx.font = 'bold 42px Arial'
    ctx.fillText('SKILLS', 90, 450)
    ctx.font = '36px Arial'
    ctx.fillText('Python', 90, 535)
    return c.toDataURL()
  })
  const scan = await PDFDocument.create()
  const picture = await scan.embedPng(png)
  scan.addPage([595, 842]).drawImage(picture, { x: 0, y: 0, width: 595, height: 842 })
  await open({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await scan.save()) })
  console.log('OCR', await text())
  assert.match(await text(), /Deniz Kaya/i)
  assert.match(await text(), /Python/i)
  await done()
  if (process.env.FORMA_SAMPLE) {
    await open(process.env.FORMA_SAMPLE)
    assert.equal(await page.locator('.transfer-paper .sheet img').count(), 1)
    assert.equal(await page.locator('.transfer-paper .sheet a').count(), 3)
    assert.equal(await page.locator('#form-school small').textContent(), '2')
    assert.equal(await page.locator('#form-jobs small').textContent(), '1')
    await btn('Yalın').click()
    await btn('2 CV oluştur').click()
    await exportPDF('tmp/pdfs/test-atlas.pdf')
    await btn('CV’lerim').click()
    await page
      .locator('.doc .left')
      .filter({ hasText: 'Yalın' })
      .filter({ hasNotText: 'Deniz' })
      .first()
      .click()
    await exportPDF('tmp/pdfs/test-pure.pdf')
    console.log('Optional two-column example, 3 project links and 2 PDF exports passed')
  }
  assert.deepEqual(errors, [])
} catch (e) {
  console.log('errors', errors, (await page.locator('.transfer').allTextContents()).join().slice(0, 180))
  await capture('tmp/transfer-failed.png').catch(() => {})
  throw e
} finally {
  await app.close()
}
