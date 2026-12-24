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
const packaged = process.argv.includes('--packaged')
const app = await electron.launch({
  executablePath: packaged ? resolve('release/windows/win-unpacked/Forma CV.exe') : require('electron'),
  args: [...(packaged ? [] : ['.']), '--forma-test', '--user-data-dir=' + data],
  timeout: 25000,
})
const page = await app.firstWindow()
await enterEditor(page, true)
page.setDefaultTimeout(8000)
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
const accept = async () => {
  await button('Değişiklikleri uygula').click()
  await page.locator('.ai-accept').waitFor({ state: 'detached' })
  await page.locator('.ai-log').last().waitFor()
  await page.locator('.ai-compose').waitFor()
  await hide()
}
const pending = () => button('Değişiklikleri uygula').waitFor()
const scope = () => page.locator('.ai-select select').first()
try {
  await page.setViewportSize({ width: 1360, height: 880 })
  await page.locator('.sheet').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  await start()
  await button('ChatGPT ile devam et').waitFor()
  await page.locator('.ai-paper .sheet').first().waitFor()
  await capture('output/chatgpt.png')
  const blob = await readFile(resolve(data, 'forma-chatgpt.bin'))
  assert.equal(blob.includes('urn:uuid'), false)
  // Browser-only error with no redirect, followed by a deliberately denied workspace.
  await app.evaluate(({ shell }) => {
    globalThis.loginCount = 0
    shell.openExternal = async (url) => {
      if (url.startsWith('https://help.openai.com/')) {
        globalThis.helpVisited = true
        return
      }
      const q = new URL(url).searchParams
      if (++globalThis.loginCount === 1) return
      if (q.has('id_token_hint') || q.get('client_id') !== 'dynamic_agent_client')
        throw Error('unexpected account hint')
      const callback = new URL(q.get('redirect_uri'))
      if (callback.hostname !== '127.0.0.1') throw Error('unexpected callback')
      callback.searchParams.set('state', q.get('state'))
      callback.searchParams.set('error', '3p_delegated_access_policy_denied')
      await fetch(callback)
    }
  })
  await button('ChatGPT ile devam et').click()
  await button('Tarayıcıda hata aldım').click()
  await page.locator('.ai-admin-path').waitFor()
  await capture('output/chatgpt-erisim.png')
  await button('OpenAI izin kılavuzu').click()
  assert.equal(await app.evaluate(() => globalThis.helpVisited), true)
  await button('Başka hesap veya çalışma alanı seç').click()
  await page.locator('.ai-login-help .ai-error').filter({ hasText: 'izin vermiyor' }).waitFor()
  assert.equal(await app.evaluate(() => globalThis.loginCount), 2)
  await button('Geri dön').click()
  console.log('No-redirect recovery, fresh workspace and policy error UI passed')
  // Emit an access_denied callback without ever starting the real browser.
  await app.evaluate(({ shell }) => {
    shell.openExternal = async (url) => {
      const q = new URL(url).searchParams
      const callback = new URL(q.get('redirect_uri'))
      if (callback.hostname !== '127.0.0.1') throw Error('unexpected callback')
      callback.searchParams.set('state', q.get('state'))
      callback.searchParams.set('error', 'access_denied')
      await fetch(callback)
    }
  })
  await button('ChatGPT ile devam et').click()
  await page.getByText('Giriş izni verilmedi.').waitFor()
  console.log('Local-only sign in, encrypted profile and real denial callback passed')
  // Test responses live only in this throwaway, hidden test process.
  await app.evaluate(({ ipcMain }) => {
    const demo = { key: 'demo', label: 'demo@example.com', connected: true, enabled: true, welcome: true }
    const other = { ...demo, key: 'other', label: 'other@example.com', welcome: false }
    let active = 'demo'
    ipcMain.removeHandler('forma-chat')
    ipcMain.handle('forma-chat', (_event, action, args) => {
      if (action === 'welcome') demo.welcome = false
      if (action === 'login' && args.key) active = args.key
      if (action === 'models') return { value: [{ name: 'Test model', slug: 'test-only' }] }
      if (action === 'github') {
        if (args.readme) return { value: 'Selected project details' }
        return {
          value: ['Camera', 'Tracker', 'photo-bot', 'Calendar', 'News', 'Calculator']
            .map((s, i) => ({
              id: 'demo/' + s,
              language: 'TypeScript',
              private: i === 2,
              summary: 'A small app.',
            }))
            .filter((r) => !r.private || args.private),
        }
      }
      if (action === 'ask') {
        globalThis.lastAsk = args
        if (args.context.scope === 'githubProjects')
          return {
            value: JSON.stringify({
              message: 'Açıklamalar hazır.',
              changes: [
                {
                  op: 'projects',
                  items: args.context.repositories.map((r) => ({
                    id: r.id,
                    title: r.title,
                    description: 'Edited ' + r.title,
                  })),
                },
              ],
            }),
          }
        if (args.prompt === 'sınır') return { error: 'Plan veya uygulama sınırına ulaşıldı.' }
        if (args.prompt === 'tek kayıt') {
          const section = args.context.section
          return {
            value: JSON.stringify({
              message: 'Görev başlığı değişecek.',
              changes: [
                {
                  op: 'entry',
                  id: section.id,
                  entryId: section.entries[0].id,
                  fields: { title: 'Ekip lideri' },
                },
              ],
            }),
          }
        }
        const changes = {
          kapsam: [{ op: 'profile', fields: { last: 'DEĞİŞMEMELİ' } }],
          yanlış: [{ op: 'profile', fields: { photo: 'https://example.com/unsafe' } }],
          özet: [{ op: 'section', id: 'about', text: 'Tasarım ekibine liderlik ediyorum.' }],
          düzelt: [{ op: 'section', id: 'about', text: 'Ekip lideriyim.' }],
          profil: [
            { op: 'profile', fields: { first: 'Öykü' } },
            { op: 'design', template: 'classic', font: 1, color: '#456789' },
            { op: 'addSection', title: 'Projeler', kind: 'jobs', entries: [{ title: 'Test projesi' }] },
          ],
          pdf: [
            { op: 'line', index: 2, text: 'Son satır', bold: true },
            { op: 'line', index: 0, text: 'İlk satır' },
            { op: 'insert', x: 50, y: 600, text: 'Ek bilgi', color: '#256573', size: 12 },
          ],
          seçim: [{ op: 'line', index: 0, text: 'Tek satır' }],
        }[args.prompt]
        return { value: JSON.stringify({ message: 'Önerim hazır.', changes }) }
      }
      return { value: { active, accounts: [demo, other] } }
    })
  })
  await button('ChatGPT ile devam et').click()
  await button('Anladım').click()
  await send('github.com/demo adresinden Camera, Tracker ve photo-bot projelerini ekle.')
  await button('2 projeyi incele').waitFor()
  await page.getByLabel('Özel depolarımı da göster').check()
  await button('3 projeyi incele').waitFor()
  await capture('output/github-projeler.png')
  await button('3 projeyi incele').click()
  const polish = page.locator('.gh-review button')
  await polish.waitFor()
  assert.equal(await polish.isDisabled(), true)
  assert.equal(await request(), undefined)
  await page.locator('.gh-review input[type=checkbox]').check()
  await polish.click()
  await page.getByText('Açıklamalar hazır.').waitFor()
  const ghRequest = await request()
  assert.equal(ghRequest.context.repositories.length, 3)
  assert.deepEqual(ghRequest.history, [])
  assert.doesNotMatch(JSON.stringify(ghRequest), /deniz|profile|photoData|Calendar/i)
  await button('Belgede önizle').click()
  await pending()
  assert.equal(await page.locator('.ai-paper .sheet a[href="https://github.com/demo/Camera"]').count(), 1)
  await accept()
  await page.locator('.sheet a[href="https://github.com/demo/Camera"]').waitFor()
  await page.locator('[title^="Geri al"]').click()
  assert.equal(await page.locator('.sheet a[href="https://github.com/demo/Camera"]').count(), 0)
  console.log('GitHub review, private consent, AI summary, CV insertion and undo passed')
  await start()
  await page.locator('.ai-user').filter({ hasText: 'github.com/demo' }).waitFor()
  await button('Değişiklikler').click()
  await page.locator('.ai-log summary').filter({ hasText: 'Geri alındı' }).waitFor()
  await button('Sohbet').click()
  await send('sınır')
  assert.deepEqual((await request()).history, [])
  await button('Sınırı kontrol ettim').waitFor()
  assert.equal(await button('Gönder').isDisabled(), true)
  await button('Sınırı kontrol ettim').click()
  const itemId = await scope().locator('option[value^="entry/"]').first().getAttribute('value')
  await scope().selectOption(itemId)
  await send('tek kayıt')
  await pending()
  assert.equal((await request()).context.section.entries.length, 1)
  assert.equal((await request()).context.scope, 'entry')
  await button('Vazgeç').click()
  await scope().selectOption('about')
  await send('kapsam')
  await page.locator('.ai-error').filter({ hasText: 'dışına' }).waitFor()
  assert.deepEqual(Object.keys((await request()).context).sort(), ['scope', 'section'])
  assert.equal(await button('Değişiklikleri uygula').count(), 0)
  await send('özet')
  await pending()
  assert.equal((await request()).history.length, 0)
  await page.locator('.ai-paper .sheet').filter({ hasText: 'Tasarım ekibine liderlik' }).waitFor()
  await button('Önce').click()
  assert.equal(await button('Değişiklikleri uygula').isDisabled(), true)
  await button('Öneri').click()
  await send('düzelt')
  await page.locator('.ai-paper .sheet').filter({ hasText: 'Ekip lideriyim.' }).waitFor()
  assert.equal((await request()).history[0].text, 'özet')
  assert.match((await request()).context.section.text, /liderlik/)
  await accept()
  await page.locator('.sheet').filter({ hasText: 'Ekip lideriyim.' }).waitFor()
  await page.locator('[title^="Geri al"]').click()
  assert.equal(await page.locator('.sheet').filter({ hasText: 'Ekip lideriyim.' }).count(), 0)
  await start()
  await page.locator('.ai-user').filter({ hasText: 'düzelt' }).waitFor()
  const accounts = page.getByLabel('ChatGPT hesabı', { exact: true })
  await accounts.selectOption('other')
  await page.locator('.ai-examples').waitFor()
  assert.equal(await page.locator('.ai-user').count(), 0)
  assert.equal(await page.locator('.ai-log').count(), 0)
  await accounts.selectOption('demo')
  await page.locator('.ai-user').filter({ hasText: 'düzelt' }).waitFor()
  await button('Değişiklikler').click()
  await page.locator('.ai-log').last().locator('summary').click()
  await page.locator('.ai-log[open]').filter({ hasText: 'Ekip lideriyim.' }).waitFor()
  await capture('output/degisiklikler.png')
  await button('Sohbet').click()
  assert.equal(await scope().inputValue(), 'about')
  await scope().selectOption('all')
  await send('yanlış')
  await page.locator('.ai-error').waitFor()
  assert.equal('photo' in (await request()).context.profile, false)
  assert.doesNotMatch(JSON.stringify(await request()), /deniz\.png|data:image/)
  await send('profil')
  await pending()
  await page.locator('.ai-paper .sheet').filter({ hasText: 'Öykü' }).first().waitFor()
  assert.equal(await button('Değişiklikleri uygula').isEnabled(), true)
  assert.equal(await page.locator('.ai-accept .ai-error').count(), 0)
  await capture('tmp/chat-preview.png')
  await button('Vazgeç').click()
  await page.locator('[title="Asistanı kapat"]').click()
  assert.equal(await page.locator('.sheet h1').first().textContent(), 'Deniz Aydın')
  console.log('CV scope, validation, privacy, revision, apply, undo and discard passed')
  await page.setViewportSize({ width: 900, height: 640 })
  const toolbar = await page.locator('.toolbar').evaluate((el) => [el.scrollWidth, el.clientWidth])
  assert.ok(toolbar[0] <= toolbar[1] + 1, JSON.stringify(toolbar))
  await start()
  await page.locator('.ai-compose').waitFor()
  await page.locator('.ai-paper .sheet h1').first().waitFor()
  await capture('tmp/ai-small.png')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1360, height: 880 })
  const pdf = await PDFDocument.create(),
    pdfPage = pdf.addPage([595, 842])
  for (const [index, text] of ['FIRST', 'KEEP', 'LAST'].entries())
    pdfPage.drawText(text, { x: 48, y: 735 - 100 * index, size: 14 })
  pdf.addPage([595, 842]).drawText('other page')
  await page
    .locator('.toolbar input[type=file]')
    .setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) })
  const hit = (text) => page.locator('.hit[title="' + text + '"]')
  await hit('FIRST').waitFor()
  await start()
  assert.equal(await page.locator('.ai-user').count(), 0)
  await send('pdf')
  await pending()
  const pdfRequest = await request()
  assert.equal(pdfRequest.context.lines.length, 3)
  assert.doesNotMatch(JSON.stringify(pdfRequest), /other page|image|bytes|ids/)
  assert.equal(await hit('FIRST').count(), 1)
  await accept()
  for (const line of ['İlk satır', 'KEEP', 'Son satır', 'Ek bilgi']) await hit(line).waitFor()
  await button('Son PDF değişikliğini geri al').click()
  await hit('FIRST').waitFor()
  await hit('LAST').click()
  await start()
  await send('seçim')
  await pending()
  assert.deepEqual((await request()).history, [])
  assert.equal((await request()).context.lines.length, 1)
  assert.equal((await request()).context.lines[0].text, 'LAST')
  await accept()
  await hit('Tek satır').waitFor()
  await hit('FIRST').waitFor()
  await hit('KEEP').waitFor()
  await app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ filePath: path, canceled: false })
  }, resolve('tmp/pdfs/assistant.pdf'))
  await button('Kopyayı kaydet').click()
  await page.getByText('PDF kopyası kaydedildi.').waitFor()
  await button('Editöre dön').click()
  await page.reload()
  await enterEditor(page)
  await page.locator('.toolbar input[type=file]').setInputFiles('tmp/pdfs/assistant.pdf')
  await hit('Tek satır').waitFor()
  await start()
  await page.locator('.ai-user').filter({ hasText: 'seçim' }).waitFor()
  await page.getByText(/PDF kopyası kaydedildi/).waitFor()
  page.once('dialog', (d) => d.accept())
  await button('Geçmişi sil').click()
  await page.locator('.ai-examples').waitFor()
  await hide()
  await start()
  await page.locator('.ai-examples').waitFor()
  assert.equal(await page.locator('.ai-log').count(), 0)
  await hide()
  await button('Editöre dön').click()
  await start()
  await page.locator('.ai-user').filter({ hasText: 'düzelt' }).waitFor()
  await hide()
  assert.deepEqual(errors, [])
  console.log('PDF page, batch edit, insert, undo, selected text and save passed')
} catch (e) {
  await capture('tmp/ai-error.png').catch(() => {})
  console.error(
    errors,
    await page
      .locator('.assistant')
      .allInnerTexts()
      .then((t) => t.join().slice(0, 650))
      .catch(() => ''),
  )
  throw e
} finally {
  await app.close()
}
