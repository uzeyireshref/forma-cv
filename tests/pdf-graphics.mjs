import { enterEditor } from './enter-editor.mjs'
import { _electron as electron } from 'playwright-core'
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { example } from './pdf-graphics-fixture.mjs'
const require = createRequire(import.meta.url)
const preview = process.argv.includes('--preview')
import { previewDir } from '../scripts/preview.mjs'
await mkdir('tmp', { recursive: true })
const dir = await mkdtemp(resolve('tmp', 'graphics-'))
const group = resolve(dir, 'Groups.pdf'),
  saved = resolve(dir, 'Saved.pdf')
const original = await example(true, true)
await writeFile(group, original)
const app = await electron.launch({
  executablePath: preview ? resolve('release', previewDir, 'Forma CV.exe') : require('electron'),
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
p.setDefaultTimeout(16000)
const l = (s) => p.locator(s).first()
const btn = (name) => p.getByRole('button', { name, exact: true })
const click = (name) => btn(name).click()
const press = (key) => p.keyboard.press(key)
const input = (name) => p.getByLabel(name, { exact: true })
const ready = () => p.waitForSelector('.object-actions .primary:enabled')
const open = async (path) => {
  await l('.sheet').waitFor()
  await l('.toolbar input[type=file]').setInputFiles(path)
  await btn('Nesneler').waitFor()
}
const apply = async () => {
  await ready()
  await click('Uygula')
  await p.getByText('Nesneler güncellendi. PDF kontrol edildi.').waitFor()
}
const capture = async (name) => {
  if (!name.endsWith('-error')) {
    await l('.object-preview').waitFor()
    assert.equal(await p.locator('.object-ghost').count(), 0)
    await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    // A hidden Electron window may give the preceding compositor frame on the first capture.
    await app.evaluate(async ({ BrowserWindow }) => {
      await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true })
    })
    await p.waitForTimeout(650)
  }
  const data = await app.evaluate(async ({ BrowserWindow }) =>
    (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true }))
      .toPNG()
      .toString('base64'),
  )
  await writeFile('tmp/' + name + '.png', Buffer.from(data, 'base64'))
}
async function drag(selector, dx, dy, cancel = false) {
  const b = await l(selector).boundingBox()
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + dx, y + dy, { steps: 6 })
  if (cancel) {
    await l('.object-ghost').waitFor()
    await press('Escape')
  }
  await p.mouse.up()
}
try {
  await p.setViewportSize({ width: 1400, height: 920 })
  await open('output/pdf/Atlas.pdf')
  await l('.photo-target').click()
  await l('.object-frame').waitFor()
  const left = input('Sol (pt)'),
    width = input('Genişlik (pt)')
  const x = await left.inputValue(),
    w = Number(await width.inputValue())
  await drag('.object-frame', 9, 0, true)
  assert.equal(await left.inputValue(), x)
  await drag('.object-resize', -12, -12)
  await ready()
  assert(Number(await width.inputValue()) < w)
  await drag('.object-frame', 10, 4)
  await ready()
  assert(Number(await left.inputValue()) > Number(x))
  const beforeArrow = Number(await left.inputValue())
  await press('ArrowRight')
  assert(Math.abs(Number(await left.inputValue()) - beforeArrow - 1) < 0.11)
  await ready()
  await capture('pdf-graphics')
  await left.fill('590')
  await l('.object-panel .notice').waitFor()
  assert(await btn('Uygula').isDisabled())
  assert.equal(await p.locator('.object-preview').count(), 0)
  await left.fill('52')
  await ready()
  await p.setViewportSize({ width: 900, height: 640 })
  await capture('pdf-graphics-small')
  for (const selector of ['.toolbar', '.controls', '.pdfWork .panel']) {
    const over = await l(selector).evaluate((el) => el.scrollWidth - el.clientWidth)
    assert(over < 2, selector + ' overflow ' + over)
  }
  const orig = await l('.object-frame').evaluate((el) => parseFloat(el.style.left))
  await apply()
  const photo = () => l('.photo-target').evaluate((el) => parseFloat(el.style.left))
  assert(Math.abs((await photo()) - orig) < 0.01)
  await press('Control+z')
  await p.waitForFunction(() => parseFloat(document.querySelector('.photo-target')?.style.left) < 7)
  await press('Control+y')
  await p.waitForFunction(() => parseFloat(document.querySelector('.photo-target')?.style.left) > 8)
  await press('Control+z')
  await p.waitForFunction(() => parseFloat(document.querySelector('.photo-target')?.style.left) < 7)
  await click('Editöre dön')
  console.log(
    'Photo selection, cancel, resize, drag, keyboard, bounds, verified preview, compact layout and undo/redo OK',
  )
  await p.setViewportSize({ width: 1400, height: 920 })
  await open(group)
  await click('Nesneler')
  const plane = l('.object-plane')
  const b = await plane.boundingBox()
  await plane.click({ position: { x: b.width * 0.14, y: b.height * 0.34 } })
  await l('.object-link').waitFor()
  await plane.click({ modifiers: ['Control'], position: { x: b.width * 0.68, y: b.height * 0.34 } })
  await click('Grupla')
  await apply()
  await click('Nesneler')
  await p.getByText('Grup 1 · 2 nesne', { exact: true }).click()
  await click('Öne al')
  await left.fill('75')
  await ready()
  await capture('pdf-graphics-group')
  await apply()
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ filePath, canceled: false })
  }, saved)
  await click('Kopyayı kaydet')
  await p.getByText('PDF kopyası kaydedildi.').waitFor()
  assert.deepEqual(new Uint8Array(await readFile(group)), original)
  await click('Editöre dön')
  await open(saved)
  await click('Nesneler')
  await p.getByText('Grup 1 · 2 nesne', { exact: true }).click()
  assert.equal(Number(await left.inputValue()), 75)
  await l('.object-link').waitFor()
  await click('Grubu çöz')
  await apply()
  await click('Nesneler')
  assert.equal(await p.getByText('Grup 1 · 2 nesne').count(), 0)
  await click('Vazgeç')
  assert.deepEqual(errors, [])
  console.log('Linked form, Ctrl selection, group, move, layer, save as copy, reopen and split OK')
} catch (e) {
  await capture('pdf-graphics-error').catch(() => {})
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
