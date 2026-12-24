import { enterEditor } from './enter-editor.mjs'
import { _electron as electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
const preview = process.argv.includes('--preview')
const require = createRequire(import.meta.url)
await mkdir('tmp', { recursive: true })
const dir = await mkdtemp(resolve('tmp', 'versions-'))
const app = await electron.launch({
  executablePath: preview ? resolve('release/Forma CV 0.5 Onizleme/Forma CV.exe') : require('electron'),
  args: [...(preview ? [] : ['.']), '--forma-test', '--user-data-dir=' + dir],
  timeout: 30000,
})
const p = await app.firstWindow()
await enterEditor(p, true)
p.setDefaultTimeout(14000)
const errors = []
p.on('pageerror', (e) => {
  console.error(e.message)
  errors.push(e)
})
const button = (name) => p.getByRole('button', { name, exact: true })
const click = (name) => button(name).click()
const label = (name) => p.getByLabel(name, { exact: true })
const l = (s) => p.locator(s).first()
const dialog = l('.applications')
const capture = async (name) => {
  await p.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
  )
  await p.waitForTimeout(450)
  const image = await app.evaluate(async ({ BrowserWindow }) =>
    (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true }))
      .toPNG()
      .toString('base64'),
  )
  await writeFile('tmp/' + name + '.png', Buffer.from(image, 'base64'))
}
const doc = (name) => p.locator('.doc').filter({ hasText: name }).first()
const open = async (name) => {
  await click('CV’lerim')
  await doc(name).locator('.left').click()
  await l('dialog').waitFor({ state: 'detached' })
}
const save = async (file) => {
  const path = resolve(dir, file + '.pdf')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ filePath, canceled: false })
  }, path)
  await click('PDF indir')
  await p.getByText('PDF kaydedildi.', { exact: true }).waitFor()
  const data = await readFile(path)
  assert((await PDFDocument.load(data)).getPageCount() > 0)
  return data
}
const closeDialog = () => dialog.waitFor({ state: 'detached' })
const created = async (n) => {
  await click(n + ' kopya oluştur')
  await closeDialog()
}
async function archive() {
  await click('Başvuru')
  await dialog.getByRole('button', { name: 'Gönderildi', exact: true }).click()
  await p.getByLabel('Bu sürümü gönderildi olarak işaretle').check()
  await click('PDF’yi sabitle')
  await l('.archive-panel').waitFor()
}
try {
  await p.setViewportSize({ width: 1440, height: 960 })
  await l('.sheet').waitFor()
  await p.evaluate(() => document.fonts.ready)
  const original = await label('Telefon').inputValue()
  for (const width of [900, 1024, 1100, 1120, 1211, 1366, 1440]) {
    await p.setViewportSize({ width, height: width === 900 ? 640 : 950 })
    const overflow = await l('.toolbar').evaluate((el) => el.scrollWidth - el.clientWidth)
    assert(overflow < 2, width + ': toolbar overflow ' + overflow)
  }
  await click('Başvuru')
  await label('Şirket').fill('Mavi Finans')
  await label('İlan metni').fill('Figma, Sepet, Kubernetes')
  await p
    .getByText(/deneyiminiz var mı/)
    .first()
    .waitFor()
  await label('Sağ önizleme').selectOption('studio')
  assert.equal(await p.locator('.app-chips [aria-pressed=true]').count(), 1)
  assert.equal(await p.locator('.app-compare .sheet h1').count(), 2)
  await p.locator('.app-chips button').filter({ hasText: 'Stüdyo' }).click()
  await p.waitForFunction(
    () =>
      document.querySelectorAll('.app-chips [aria-pressed=true]').length === 2 &&
      [...document.querySelectorAll('.app-example')].every((el) => el.textContent.includes('1 sayfa')),
  )
  await capture('application-draft')
  await p.setViewportSize({ width: 900, height: 640 })
  await p.waitForFunction(() =>
    [...document.querySelectorAll('.app-paper')].every((el) => el.scrollWidth <= el.clientWidth + 2),
  )
  await capture('application-compact')
  assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await p.setViewportSize({ width: 1440, height: 960 })
  await click('İlgili kayıtları öne al')
  await p.locator('.app-list label').filter({ hasText: 'Form Stüdyo' }).first().click()
  await created(2)
  assert.equal(await p.locator('.sheet .job[data-part=jobs]').count(), 2)
  assert.match(await l('.sheet .job[data-part=jobs]').textContent(), /Sepet/)
  await label('Telefon').fill('0500 123 45 67')
  await open('Stüdyo')
  assert.equal(await label('Telefon').inputValue(), original)
  await open('Ana CV')
  await click('Başvuru')
  await label('Şirket').fill('Vadi Yazılım')
  await created(1)
  await open('Ana CV')
  await label('Telefon').fill('0555 455 22 11')
  await click('Başvuru')
  await dialog.getByRole('button', { name: /Güncellemeler/ }).click()
  const rows = p.locator('.app-sync article')
  assert.equal(await rows.count(), 3)
  assert.equal(await rows.locator('input:disabled').count(), 1)
  await rows.filter({ hasText: 'Stüdyo' }).locator('input').check()
  await capture('application-sync')
  await click('Seçilenleri güncelle')
  await closeDialog()
  await open('Vadi Yazılım')
  assert.equal(await label('Telefon').inputValue(), original)
  await open('Stüdyo')
  assert.equal(await label('Telefon').inputValue(), '0555 455 22 11')
  console.log('Templates, narrow toolbar, ranking, inclusion, conflicts, selective sync OK')
  // Only this isolated test process sees the mock account. No network requests.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('forma-chat')
    ipcMain.handle('forma-chat', (_event, action, args) => {
      if (action === 'models') return { value: [{ name: 'Local mock', slug: 'test' }] }
      if (action === 'ask') {
        globalThis.applicationRequest = args
        const jobs = args.context.sections.find((s) => s.id === 'jobs')
        return {
          value: JSON.stringify({
            message: 'Sıralama önerisi',
            changes: [
              { op: 'entryOrder', id: 'jobs', ids: jobs.entries.map((e) => e.id).reverse() },
              { op: 'addEntry', id: 'jobs', fields: { title: 'Deneme kaydı' } },
            ],
          }),
        }
      }
      return {
        value: {
          active: 'test',
          accounts: [
            { key: 'test', label: 'test@example.org', connected: true, enabled: true, welcome: false },
          ],
        },
      }
    })
  })
  await l('.ai-trigger').click()
  await click('İlana göre öneri hazırla')
  assert.match(await label('Talimat').inputValue(), /Kubernetes/)
  assert.equal(await app.evaluate(() => globalThis.applicationRequest), undefined)
  await click('Gönder')
  await button('Değişiklikleri uygula').waitFor()
  assert.doesNotMatch(
    JSON.stringify(await app.evaluate(() => globalThis.applicationRequest.context)),
    /baseline|Form Stüdyo|Kubernetes/,
  )
  const first = l('.workspace .sheet .job[data-part=jobs]')
  assert.match(await first.textContent(), /Sepet/)
  assert.equal(await p.locator('.workspace .sheet .job[data-part=jobs]').count(), 2)
  await click('Değişiklikleri uygula')
  await l('.ai-accept').waitFor({ state: 'detached' })
  await l('[title="Asistanı kapat"]').click()
  assert.match(await first.textContent(), /Pusula/)
  assert.equal(await p.locator('.workspace .sheet .job[data-part=jobs]').count(), 3)
  await l('[title^="Geri al"]').click()
  assert.match(await first.textContent(), /Sepet/)
  console.log('Application chat prompt, privacy, approval, ordering, insertion and undo OK')
  const bytes = await save('before')
  await archive()
  assert.equal(await p.locator('#form-person').count(), 0)
  await open('Vadi Yazılım')
  await archive()
  const second = await save('second')
  await writeFile(resolve(dir, 'archived.pdf'), second)
  await writeFile('tmp/version-archived.pdf', second)
  await click('CV’lerim')
  await doc('Ana CV').locator('[title="Taslağı sil"]').click()
  await click('Kalıcı sil')
  await doc('Stüdyo').locator('.left').click()
  await p.waitForFunction(() => document.querySelector('.status')?.textContent === 'Kaydedildi')
  await p.reload()
  await enterEditor(p)
  await l('.archive-panel').waitFor()
  assert.deepEqual(await save('after'), bytes)
  await click('Düzenlenebilir kopya oluştur')
  await label('Telefon').fill('0000000')
  await click('CV’lerim')
  await p
    .locator('.doc')
    .filter({ hasText: 'Stüdyo' })
    .filter({ hasText: 'Gönderildi' })
    .locator('.left')
    .click()
  await l('.archive-panel').waitFor()
  assert.deepEqual(await save('unchanged'), bytes)
  assert.deepEqual(errors, [])
  console.log('Frozen PDF bytes, source deletion, reload and editable standalone copy OK')
} catch (e) {
  console.error(await p.locator('dialog footer,.toast').allTextContents())
  await capture('app-error').catch(() => {})
  throw e
} finally {
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
    .catch(() => {})
  await app.close().catch(() => {})
}
