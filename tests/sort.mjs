import { enterEditor } from './enter-editor.mjs'
import { _electron as electron } from 'playwright-core'
import { mkdir, mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
const require = createRequire(import.meta.url)
const preview = process.argv.includes('--preview')
await mkdir('tmp', { recursive: true })
const dir = await mkdtemp(resolve('tmp', 'sort-cv-'))
const app = await electron.launch({
  executablePath: preview ? resolve('release/Forma CV 0.5 Onizleme/Forma CV.exe') : require('electron'),
  args: [...(preview ? [] : ['.']), '--forma-test', '--user-data-dir=' + dir],
  timeout: 30000,
})
const p = await app.firstWindow()
await enterEditor(p, true)
p.setDefaultTimeout(9500)
const errors = []
p.on('pageerror', (e) => {
  console.error(e)
  errors.push(e.message)
})
const wait = (ms) => p.waitForTimeout(ms)
const settle = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))
const loc = (selector) => p.locator(selector).first()
const click = (selector) => loc(selector).click()
const press = (key) => p.keyboard.press(key)
const handle = (section, entry) =>
  '.sort-handle[data-section="' + section + '"]' + (entry ? '[data-record="' + entry + '"]' : '.section')
const jobs = () =>
  p.locator('.sheet .job[data-part=jobs]').evaluateAll((els) => els.map((el) => el.dataset.entry))
const job = (id) => '.sheet .job[data-entry="' + id + '"]'
const parts = (column) =>
  p.locator('.sheet .' + column + ' .heading').evaluateAll((els) => els.map((el) => el.dataset.part))
const capture = async (name) => {
  await p.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
  )
  await wait(350)
  const img = await app.evaluate(async ({ BrowserWindow }) =>
    (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true }))
      .toPNG()
      .toString('base64'),
  )
  await writeFile('tmp/' + name + '.png', Buffer.from(img, 'base64'))
}
const rect = async (selector) => {
  const r = await loc(selector).boundingBox()
  assert(r, selector)
  return r
}
const point = async (selector, y = 0.5) => {
  const r = await rect(selector)
  return [r.x + r.width / 2, r.y + r.height * y]
}
async function begin(sel, to) {
  await p.mouse.move(...(await point(sel)))
  await p.mouse.down()
  await p.mouse.move(...to, { steps: 3 })
  await p.waitForFunction(() => document.body.classList.contains('is-sorting'), null, { timeout: 1800 })
  await p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(true))))
}
async function drop() {
  await p.mouse.up()
  await wait(100)
  assert.equal(await p.locator('dialog[open]').count(), 0)
}
const ready = async () => {
  await p.waitForFunction(() => document.querySelector('.status')?.textContent === 'Kaydedildi')
  await p.evaluate(() => document.fonts.ready)
  await wait(400)
}
try {
  await p.setViewportSize({ width: 1440, height: 1000 })
  await ready()
  const [a, b, c] = await jobs()
  const original = [a, b, c]
  const texts = () =>
    p
      .locator('.sheet .block[data-entry]')
      .evaluateAll((nodes) => nodes.map((n) => [n.dataset.entry, n.textContent]).sort())
  const initial = await texts()
  await click('.sort-toggle')
  await loc(handle('jobs', a)).waitFor()
  await settle()
  await wait(200)
  const target = await point(job(c), 0.18)
  await begin(handle('jobs', a), target)
  assert.deepEqual(await jobs(), original)
  assert(await p.locator('.sort-guide').isVisible())
  await capture('sort-drag')
  await drop()
  assert.deepEqual(await jobs(), [b, a, c])
  assert.deepEqual(await texts(), initial)
  await press('Control+z')
  assert.deepEqual(await jobs(), original)
  await press('Control+y')
  assert.deepEqual(await jobs(), [b, a, c])
  await press('Control+z')
  for (const kind of ['escape', 'outside', 'lost', 'cancel', 'blur']) {
    await begin(handle('jobs', a), kind === 'outside' ? [294, 266] : await point(job(c), 0.18))
    if (kind === 'escape') await press('Escape')
    if (kind === 'blur') await p.evaluate(() => window.dispatchEvent(new Event('blur')))
    if (kind === 'lost')
      await loc(handle('jobs', a)).evaluate((el) => {
        if (el.hasPointerCapture(1)) el.releasePointerCapture(1)
        else el.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: 1, bubbles: true }))
      })
    if (kind === 'cancel') await loc(handle('jobs', a)).dispatchEvent('pointercancel', { pointerId: 1 })
    await drop()
    assert.deepEqual(await jobs(), original, kind)
  }
  console.log('drag, cancel, capture loss, undo, redo OK')
  await loc(handle('jobs', b)).focus()
  await press('ArrowUp')
  assert.deepEqual(await jobs(), [b, a, c])
  await press('End')
  assert.deepEqual(await jobs(), [a, c, b])
  await click(handle('jobs', b))
  await loc('.positions').waitFor()
  await p.locator('.positions section button').nth(1).click()
  assert.deepEqual(await jobs(), original)
  const main = await parts('main'),
    side = await parts('side')
  await begin(handle('skills'), await point('.sheet .main .heading[data-part=jobs]'))
  await drop()
  assert.deepEqual(await parts('main'), ['about', 'skills', 'jobs', 'school'])
  assert.deepEqual(await parts('side'), side.slice(1))
  await press('Control+z')
  assert.deepEqual(await parts('main'), main)
  await click(handle('skills'))
  await loc('.positions').waitFor()
  await capture('sort-choices')
  await click('.positions button[data-column=main]')
  assert.deepEqual(await parts('main'), ['skills', ...main])
  await ready()
  await p.reload()
  await enterEditor(p)
  await ready()
  assert.deepEqual(await parts('main'), ['skills', ...main])
  await click('#form-skills .fold')
  await click('#form-skills [title="Aşağı taşı"]')
  assert.deepEqual(await parts('main'), ['about', 'skills', 'jobs', 'school'])
  console.log('keyboard, position dialog, columns, storage, form order OK')
  await click('.sort-toggle')
  await wait(300)
  const pdfPath = resolve(dir, 'sorted.pdf')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ filePath, canceled: false })
  }, pdfPath)
  await click('.toolbar .primary')
  await p.getByText('PDF kaydedildi.', { exact: true }).waitFor()
  const bytes = await readFile(pdfPath)
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), await p.locator('.sheet').count())
  await writeFile('tmp/sort-check.pdf', bytes)
  await p.emulateMedia({ media: 'print' })
  assert.equal(await p.locator('.sort-handle:visible,.sort-help:visible,.sort-guide:visible').count(), 0)
  await p.emulateMedia({ media: 'screen' })
  await click('.sort-toggle')
  await click(job(a) + ' h3')
  await p.locator('.inline-editor input').waitFor()
  await press('Escape')
  await click('#form-jobs .entry textarea')
  await loc('#form-jobs .entry textarea').fill(
    ('Bu bir uzun deneyim maddesi. '.repeat(7) + '\n').repeat(23) + 'SON MADDE',
  )
  await p.waitForFunction(() => document.querySelectorAll('.sheet').length > 1)
  await click('.sort-toggle')
  await settle()
  const canvas = await rect('.canvas')
  await p.locator('.canvas').evaluate((el) => (el.scrollTop = 0))
  await wait(150)
  await begin(handle('jobs', a), [canvas.x + canvas.width * 0.7, canvas.y + canvas.height - 5])
  await p.waitForFunction(() => document.querySelector('.canvas').scrollTop > 160, null, { timeout: 14000 })
  await press('Escape')
  await drop()
  assert.deepEqual(await jobs(), original)
  await loc(handle('jobs', a)).focus()
  await press('End')
  assert.deepEqual(await jobs(), [b, c, a])
  assert.equal(
    await p
      .locator('.sheet .block[data-entry="' + a + '"]')
      .last()
      .innerText(),
    'SON MADDE',
  )
  await press('Control+z')
  assert.deepEqual(await jobs(), original)
  await press('Escape')
  await p.locator('.sort-handle').first().waitFor({ state: 'detached' })
  await ready()
  assert.deepEqual(errors, [])
  console.log('real PDF, inline editor, multi-page + edge scrolling OK')
} catch (error) {
  await capture('sort-error').catch(() => {})
  console.error(await p.locator('.sort-ghost').allTextContents(), await jobs())
  throw error
} finally {
  await app.close()
}
