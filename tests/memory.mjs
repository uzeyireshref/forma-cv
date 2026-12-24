import { enterEditor } from './enter-editor.mjs'
import { _electron as electron } from 'playwright-core'
import { PDFDocument } from 'pdf-lib'
import { mkdir, mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
await mkdir('tmp/pdfs', { recursive: true })
await mkdir('output', { recursive: true })
const data = await mkdtemp(resolve('tmp', 'assistant-user-'))
import { previewDir } from '../scripts/preview.mjs'
const packaged = process.argv.includes('--preview')
const app = await electron.launch({
  executablePath: packaged ? resolve('release', previewDir, 'Forma CV.exe') : require('electron'),
  args: [...(packaged ? [] : ['.']), '--forma-test', '--user-data-dir=' + data],
  timeout: 25000,
})
const page = await app.firstWindow()
await enterEditor(page, true)
page.setDefaultTimeout(14000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const button = (name) => page.getByRole('button', { name, exact: true })
const start = () => page.locator('.ai-trigger').click()
const capture = async (path) => {
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))),
  )
  await page.waitForTimeout(400)
  const text = await app.evaluate(async ({ BrowserWindow }) =>
    (await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined, { stayHidden: true }))
      .toPNG()
      .toString('base64'),
  )
  await writeFile(path, Buffer.from(text, 'base64'))
}
const send = async (prompt) => {
  await page.getByLabel('Talimat', { exact: true }).fill(prompt)
  await button('Gönder').click()
}
const request = () => app.evaluate(() => globalThis.lastAsk)
const hide = () => page.locator('[title="Asistanı kapat"]').click()

const box = (name) => page.getByRole('checkbox', { name, exact: true })
const togglePreference = async (name, expected) => {
  const checkbox = box(name)
  assert.equal(await checkbox.isChecked(), !expected)
  await checkbox.click()
  await page.getByRole('checkbox', { name, exact: true, checked: expected, disabled: false }).waitFor()
  assert.equal(await checkbox.isChecked(), expected)
}
const apply = async () => {
  await button('Değişiklikleri uygula').click()
  await page.locator('.ai-accept').waitFor({ state: 'detached' })
}
const open = async () => {
  await start()
  await page.locator('.ai-compose').waitFor()
  await page.locator('.ai-select select:enabled').last().waitFor()
}
const scope = page.getByLabel('Düzenlenecek alan', { exact: true })
const sizes = [
  [900, 640],
  [1100, 700],
  [1366, 768],
  [1440, 900],
]
const hit = (text) => page.locator('.hit[title="' + text + '"]')
const saved = resolve(data, 'new.pdf'),
  restored = resolve(data, 'old.pdf')
const dialog = (path) =>
  app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ filePath, canceled: false })
  }, path)
const file = page.locator('.toolbar input[type=file]')
const checkSize = async () => {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const bad = await page
      .locator('.ai-chat,.ai-memory,.ai-options,.ai-controls,.ai-history')
      .evaluateAll((els) =>
        els
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
      )
    assert.deepEqual(bad, [], width + 'px ' + JSON.stringify(bad))
  }
}
try {
  await page.locator('.sheet').first().waitFor()
  await app.evaluate(({ ipcMain }) => {
    let active = 'abc'
    ipcMain.removeHandler('forma-chat')
    ipcMain.handle('forma-chat', (_, action, args) => {
      if (action === 'login') active = args.key
      if (action === 'models') return { value: [{ name: 'Örnek model', slug: 'mock' }] }
      if (action === 'ask') {
        globalThis.lastAsk = args
        const { context, prompt } = args
        const i = context.lines?.[0]?.index
        const changes = prompt.startsWith('Test ')
          ? [
              { op: 'profile', fields: { last: 'Gizli soyad', role: 'Director' } },
              { op: 'section', id: 'about', text: 'Ürün ekibine liderlik ediyorum.' },
              { op: 'section', id: 'skills', text: 'Geri çevrilecek' },
            ]
          : prompt === 'satır'
            ? [{ op: 'line', index: i, text: 'CHANGED' }]
            : prompt === 'sil'
              ? [{ op: 'line', index: i, text: '' }]
              : prompt === 'izinsiz'
                ? [{ op: 'line', index: i + 1, text: 'FORBIDDEN' }]
                : prompt === 'toplu'
                  ? [
                      { op: 'line', index: i, text: 'PROTECTED' },
                      { op: 'insert', x: 48, y: 320, text: 'CANCELLED' },
                      { op: 'insert', x: 48, y: 400, text: 'ACCEPTED' },
                    ]
                  : []
        return { value: JSON.stringify({ message: 'Kontrol edin.', changes }) }
      }
      return {
        value: {
          active,
          accounts: ['abc', 'def'].map((key) => ({
            key,
            label: key + '@example.org',
            enabled: true,
            welcome: false,
            connected: true,
          })),
        },
      }
    })
  })
  await open()
  await button('Gönderilecekler').click()
  await togglePreference('Kişisel bilgileri gizle', true)
  await togglePreference('Unvanlar', true)
  await page.getByLabel('Ek gizli ifadeler').fill('Pusula')
  const prompt = 'Test Deniz Aydın a@b.co Pusula'
  await page.getByLabel('Talimat', { exact: true }).fill(prompt)
  const payload = page.locator('.ai-payload pre')
  const instruction = await payload.first().textContent()
  const context = JSON.parse(await payload.nth(1).textContent())
  await button('İçeriği incele').click()
  assert.doesNotMatch(await page.locator('.ai-fields').innerText(), /Pusula|Deniz|Aydın|a@b.co|555 010/i)
  await checkSize()
  await page.locator('.ai-options').evaluate((e) => {
    e.scrollTop = 0
  })
  await capture('tmp/memory-controls.png')
  await button('Gönder').click()
  await page.locator('.ai-accept').waitFor()
  const req = await request()
  assert.equal(req.prompt, instruction)
  assert.deepEqual(req.context, context)
  assert.doesNotMatch(JSON.stringify(req), /Pusula|Deniz|Aydın|a@b.co|555 010/i)
  assert.equal(await box('Unvan').isDisabled(), true)
  assert.equal(await box('Soyad').isDisabled(), true)
  await box('Yetenekler').uncheck()
  await checkSize()
  await capture('tmp/memory-review.png')
  await apply()
  await page.locator('.ai-log').waitFor()
  const accounts = page.getByLabel('ChatGPT hesabı', { exact: true })
  await accounts.selectOption('def')
  await page.locator('.ai-examples').waitFor()
  await button('Sürümler').click()
  await page.getByText('Henüz kayıtlı sürüm yok.').waitFor()
  await accounts.selectOption('abc')
  await page.locator('.ai-log').waitFor()
  await hide()
  const sheet = page.locator('.sheet').first()
  assert.match(await sheet.innerText(), /Ürün ekibine liderlik/)
  assert.doesNotMatch(await sheet.innerText(), /Geri çevrilecek|Director|Gizli soyad/)
  // Simulate an older, long v1 thread in this disposable profile. Version
  // and preference keys must survive paging and clearing the thread.
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('forma-memory', 1)
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const db = open.result,
            tx = db.transaction('threads', 'readwrite')
          const cursor = tx.objectStore('threads').openCursor()
          cursor.onsuccess = () => {
            const c = cursor.result
            if (!c) {
              tx.abort()
              return
            }
            if (c.key.length !== 2 || c.key[1] !== 'abc') {
              c.continue()
              return
            }
            c.update([
              ...Array.from({ length: 40 }, (_, i) => ({
                id: 'msg' + i,
                time: i,
                scope: 'all',
                label: 'CV',
                role: 'user',
                text: 'Eski kayıt ' + i,
              })),
              ...c.value,
            ])
          }
          tx.oncomplete = () => {
            db.close()
            resolve(true)
          }
          tx.onabort = () => reject(new Error('Missing v1 thread'))
        }
      }),
  )
  await page.reload()
  await enterEditor(page)
  await open()
  const oldMessage = page.getByText('Eski kayıt 0', { exact: true })
  await page.locator('.earlier').waitFor()
  assert.equal(await oldMessage.count(), 0)
  await page.locator('.earlier').click()
  await oldMessage.waitFor()
  page.once('dialog', (d) => d.accept())
  await button('Geçmişi sil').click()
  await page.locator('.ai-examples').waitFor()
  await button('Sürümler').click()
  await button('Kopya olarak aç').click()
  await page.locator('dialog.assistant').waitFor({ state: 'detached' })
  assert.doesNotMatch(await sheet.innerText(), /Ürün ekibine liderlik/)
  assert.match(await sheet.innerText(), /Finans ve e-ticaret/)
  await open()
  await page.locator('.ai-examples').waitFor()
  await button('Sürümler').click()
  await page.getByText('Henüz kayıtlı sürüm yok.').waitFor()
  await button('Gönderilecekler').click()
  await togglePreference('Sohbet ve değişiklik geçmişini kaydet', false)
  await togglePreference('Onaydan önce belge sürümü sakla', false)
  await send('geçici')
  await page.locator('.ai-user').waitFor()
  await hide()
  await open()
  await page.locator('.ai-examples').waitFor()
  await button('Gönderilecekler').click()
  assert.equal(await box('Sohbet ve değişiklik geçmişini kaydet').isChecked(), false)
  await hide()
  console.log('Masked request, field review, account isolation, snapshot, restore and temporary mode passed')

  const pdf = await PDFDocument.create()
  const first = pdf.addPage([595, 842])
  first.drawText('OTHER', { x: 48, y: 715, size: 14 })
  first.drawText('ORIGINAL', { x: 48, y: 610, size: 14 })
  const original = Buffer.from(await pdf.save())
  await file.setInputFiles({ name: 'original.pdf', mimeType: 'application/pdf', buffer: original })
  await hit('ORIGINAL').click()
  await open()
  await send('satır')
  await apply()
  await hit('CHANGED').waitFor()
  assert.notEqual(await scope.inputValue(), 'page')
  await send('izinsiz')
  await page.locator('.ai-error').filter({ hasText: 'dışına' }).waitFor()
  assert.deepEqual(
    (await request()).context.lines.map((l) => l.text),
    ['CHANGED'],
  )
  assert.equal((await request()).history[0].text, 'satır')
  await hide()
  await hit('CHANGED').click()
  await page.getByLabel('Soldan (pt)').fill('85')
  await button('Uygula').click()
  await page.locator('.pdfWork textarea').waitFor({ state: 'detached' })
  await open()
  await send('taşındı')
  await page.locator('.ai-user').filter({ hasText: 'taşındı' }).waitFor()
  const moved = await request()
  assert.deepEqual(
    moved.context.lines.map((l) => l.text),
    ['CHANGED'],
  )
  assert.ok(Math.abs(moved.context.lines[0].x - 85) < 1)
  assert.equal(moved.history[0].text, 'satır')
  assert.doesNotMatch(JSON.stringify(moved), /OTHER/)
  await hide()
  await dialog(saved)
  await button('Kopyayı kaydet').click()
  await page.getByText('PDF kopyası kaydedildi.').waitFor()
  await button('Editöre dön').click()
  await page.reload()
  await enterEditor(page)
  await file.setInputFiles(saved)
  await hit('CHANGED').waitFor()
  await open()
  await send('kopya')
  await page.locator('.ai-user').filter({ hasText: 'kopya' }).waitFor()
  assert.deepEqual(
    (await request()).context.lines.map((l) => l.text),
    ['CHANGED'],
  )
  await button('Sürümler').click()
  await dialog(restored)
  await button('PDF kopyası kaydet').click()
  await page.locator('.ai-controls').getByText('PDF kopyası kaydedildi.').waitFor()
  assert.deepEqual(await readFile(restored), original)
  assert.notDeepEqual(await readFile(saved), original)
  page.once('dialog', (d) => d.accept())
  await button('Sürümü sil').click()
  await page.getByText('Henüz kayıtlı sürüm yok.').waitFor()
  await button('Sohbet').click()
  await send('sil')
  await apply()
  await page.getByText(/Önceki alan güvenle eşleşmedi/).waitFor()
  assert.equal(await page.getByLabel('Talimat', { exact: true }).isDisabled(), true)
  await scope.selectOption('page')
  await send('sayfa')
  await page.locator('.ai-user').filter({ hasText: 'sayfa' }).waitFor()
  assert.deepEqual((await request()).history, [])
  assert.deepEqual(
    (await request()).context.lines.map((l) => l.text),
    ['OTHER'],
  )
  await button('Gönderilecekler').click()
  await page.getByText('Kurum, unvan veya başka bir satırı kilitle').click()
  await box('OTHER').check()
  await send('toplu')
  const choices = page.locator('.ai-change')
  await choices.nth(2).waitFor()
  assert.equal(await choices.first().locator('input').isDisabled(), true)
  assert.equal(await choices.first().locator('input').isChecked(), false)
  await choices.nth(1).locator('input').click()
  await page.getByText('1 / 3 değişiklik seçildi').waitFor()
  await apply()
  await hit('ACCEPTED').waitFor()
  assert.equal(await hit('CANCELLED').count(), 0)
  assert.equal(await hit('PROTECTED').count(), 0)
  assert.equal(await hit('OTHER').count(), 1)
  assert.deepEqual(errors, [])
  console.log(
    'Edited and moved PDF line, scoped context, out-of-scope rejection, saved copy, byte-identical version, missing line and partial acceptance passed',
  )
} catch (e) {
  console.error(errors)
  console.error((await page.locator('body').innerText()).slice(-850))
  await capture('tmp/memory-error.png').catch(() => {})
  throw e
} finally {
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
    .catch(() => {})
  await app.close().catch(() => {})
}
