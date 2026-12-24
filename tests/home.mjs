import { _electron as electron } from 'playwright-core'
import { PDFDocument } from 'pdf-lib'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
await mkdir('tmp/pdfs', { recursive: true })
await mkdir('output', { recursive: true })
const data = await mkdtemp(resolve('tmp', 'home-check-'))
import { previewDir } from '../scripts/preview.mjs'
const packaged = process.argv.includes('--preview')
const app = await electron.launch({
  executablePath: packaged ? resolve('release', previewDir, 'Forma CV.exe') : require('electron'),
  args: [
    ...(packaged ? [] : ['.']),
    '--forma-test',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--user-data-dir=' + data,
  ],
  timeout: 25000,
})
const page = await app.firstWindow()
page.setDefaultTimeout(14000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const button = (name) => page.getByRole('button', { name, exact: true })
const visible = async (s) => page.locator(s).first().waitFor()
const capture = async (path) => {
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))),
  )
  const frame = () =>
    app.evaluate(async ({ BrowserWindow }) =>
      (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true }))
        .toPNG()
        .toString('base64'),
    )
  await frame()
  await page.waitForTimeout(650)
  await writeFile(path, Buffer.from(await frame(), 'base64'))
}
try {
  await visible('.home-shell')
  const librarySize = () =>
    page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('forma', 2)
          req.onerror = () => reject(req.error)
          req.onsuccess = () => {
            const db = req.result
            const count = db.transaction('documents').objectStore('documents').count()
            count.onsuccess = () => {
              db.close()
              resolve(count.result)
            }
          }
        }),
    )
  const back = async () => {
    await button('Ana sayfaya dön').click()
    await visible('.home-shell')
  }
  const waitSaved = async () =>
    page.waitForFunction(() => document.querySelector('.status')?.textContent === 'Kaydedildi')
  const first = page.getByLabel('Ad', { exact: true })
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await librarySize(), 0)
  assert.equal(await page.locator('.workspace').count(), 0)
  for (const [width, height] of [
    [1366, 768],
    [900, 640],
    [1100, 700],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await capture('tmp/home-' + width + '.png')
    const issues = await page
      .locator('.home-body,.home-inner,.home-rail,.home-top')
      .evaluateAll((nodes) => nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.className))
    assert.deepEqual(issues, [])
  }
  await button('Şablon seç').click()
  assert.equal(await page.locator('.style-card').count(), 10)
  await capture('tmp/home-templates.png')
  await button('Fotoğrafsız').click()
  assert.equal(await page.locator('.style-card').count(), 4)
  await button('Yalın şablonunu incele').click()
  await button('Sonraki şablon').click()
  assert.equal(await page.locator('.style-review form h2').innerText(), 'Klasik')
  await page.keyboard.press('Escape')
  await button('Tümü').click()
  assert.equal(await page.locator('.style-card').count(), 10)
  await button('Mira şablonunu incele').click()
  await visible('.style-review')
  await capture('tmp/home-detail.png')

  assert.equal(await librarySize(), 0)
  await button('Bu şablonla oluştur').click()
  await visible('.sheet .mira')
  assert.equal(await first.inputValue(), '')
  await first.fill('Elif')
  await page.getByLabel('Belge adı').fill('Portfolyo')
  await back()
  assert.equal(await librarySize(), 1)
  await button('Portfolyo · Yıldızla').click()
  await button('Atlas · Yıldızla').click()
  await page.reload()
  await visible('.home-shell')
  assert.equal(await page.locator('.workspace').count(), 0)
  await button('Yıldızlılar').click()
  assert.equal(await page.locator('.home-doc').count(), 1)
  assert.equal(await page.locator('.style-card').count(), 1)
  await button('Atlas şablonunu incele').click()
  await page.locator('.style-review select').selectOption({ label: 'Portfolyo' })
  await button('Bu şablonla oluştur').click()
  await visible('.sheet .atlas')
  assert.equal(await first.inputValue(), 'Elif')
  await first.fill('Nehir')
  await back()
  await capture('tmp/home-recent.png')
  await page.keyboard.press('Control+k')
  const search = page.getByLabel('CV ve şablon ara')
  assert.ok(await search.evaluate((el) => el === document.activeElement))
  await search.fill('ELİF')
  assert.equal(await page.locator('.home-doc').count(), 1)
  await page.locator('.home-open').click()
  assert.equal(await first.inputValue(), 'Elif')
  await back()
  await button('CV’lerim').click()
  await button('Portfolyo · Yeniden adlandır').click()
  await page.getByLabel('Belge adı').fill('Tasarımcı')
  await button('Kaydet').click()
  await button('Tasarımcı · Kopya oluştur').click()
  await visible('.workspace')
  assert.equal(await first.inputValue(), 'Elif')
  await back()
  assert.equal(await librarySize(), 3)
  await button('Boş CV oluştur').click()
  await visible('.workspace')
  assert.equal(await first.inputValue(), '')
  await first.fill('Yeni')
  await back()
  await button('CV’lerim').click()
  await capture('tmp/home-library.png')
  while (await page.locator('.home-delete').count()) {
    await page.locator('.home-delete').first().click()
    await button('Kalıcı sil').click()
  }
  await visible('.home-launch')
  await page.waitForFunction(() => document.querySelector('.local-status').textContent.includes('Bu cihazda'))
  assert.equal(await librarySize(), 0)
  await page.reload()
  await visible('.home-shell')
  assert.equal(await librarySize(), 0)
  console.log('Empty startup, gallery, stars, independent copies, search, rename, deletion and reload OK')
  const pdf = await PDFDocument.create()
  pdf.addPage([595, 842]).drawText('John Example', { x: 40, y: 700, size: 16 })
  const file = { name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }
  for (const action of ['PDF düzenle', 'Şablona aktar']) {
    const chosen = page.waitForEvent('filechooser')
    await button(action).click()
    await (await chosen).setFiles(file)
    if (action === 'Şablona aktar') {
      await visible('.transfer')
      await button('Aktarımı kapat').click()
    }
    await visible('.pdfPage')
    await back()
  }
  const dataTransfer = await page.evaluateHandle((arr) => {
    const data = new DataTransfer()
    data.items.add(new File([new Uint8Array(arr)], 'cv.pdf', { type: 'application/pdf' }))
    return data
  }, Array.from(file.buffer))
  await page.locator('.home-body').dispatchEvent('drop', { dataTransfer })
  await page.locator('.home-file-choice button').first().click()
  await visible('.pdfPage')
  await back()
  await page.keyboard.press('Control+n')
  await visible('.workspace')
  await waitSaved()
  await back()
  assert.equal(await librarySize(), 1)
  console.log('PDF modes, drop, keyboard shortcut and safe return OK')
  await page.locator('.home-open').click()
  await page.locator('#form-about .fold').click()
  await page
    .locator('#form-about textarea')
    .fill(('Çalışma örneği ve yetkinlikler. '.repeat(14) + '\n').repeat(18) + 'SON KAYIT')
  await page.waitForFunction(() => document.querySelectorAll('.sheet').length > 1)
  const count = await page.locator('.sheet').count()
  await back()
  await button('Atlas şablonunu incele').click()
  await page.locator('.style-review select').selectOption({ index: 1 })
  await button('Sonraki sayfa').waitFor()
  assert.equal(await page.locator('.style-book .sheet').count(), count)
  for (let i = 1; i < count; i++) await button('Sonraki sayfa').click()
  assert.match(await page.locator('.style-book .sheet').last().innerText(), /SON KAYIT/)
  await page.keyboard.press('Escape')
  assert.equal(await librarySize(), 1)
  console.log('Filtered navigation and multi-page preview match editor, cancel creates no document')
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(errors)
  console.error((await page.locator('body').innerText()).slice(-560))
  await capture('tmp/home-failure.png').catch(() => {})
  throw e
} finally {
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
    .catch(() => {})
  await app.close().catch(() => {})
}
