import { enterEditor } from './enter-editor.mjs'
import { _electron as electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { resolve } from 'node:path'

const require = createRequire(import.meta.url)
const preview = process.argv.includes('--preview')
await mkdir('tmp', { recursive: true })
const dir = await mkdtemp(resolve('tmp', 'drafts-'))
const errors = []
let app, page
async function start() {
  app = await electron.launch({
    executablePath: preview ? resolve('release/Forma CV 0.5 Onizleme/Forma CV.exe') : require('electron'),
    args: [...(preview ? [] : ['.']), '--forma-test', '--user-data-dir=' + dir],
    timeout: 25000,
  })
  page = await app.firstWindow()
  await enterEditor(page, true)
  page.setDefaultTimeout(9000)
  page.on('pageerror', (e) => errors.push(e.message))
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => {
      globalThis.closeWarning = true
      return 0
    }
  })
  await saved()
}
const first = () => page.getByLabel('Ad', { exact: true })
const saved = () =>
  page.waitForFunction(() => document.querySelector('.status')?.textContent === 'Kaydedildi')
async function measure(expected) {
  const result = await page.evaluate(async () => {
    await document.fonts.ready
    const field = document.querySelector('#form-person input[placeholder="Adınız"]')
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    const put = IDBObjectStore.prototype.put
    const bounds = Element.prototype.getBoundingClientRect
    const counts = { library: 0, documents: 0, photos: 0 }
    let reads = 0,
      large = false
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name in counts) {
        counts[this.name]++
        if (args[0].profile?.photo || args[0].docs) large = true
      }
      return put.apply(this, args)
    }
    Element.prototype.getBoundingClientRect = function (...args) {
      if (this.classList.contains('block') && this.closest('.measure')) reads++
      return bounds.apply(this, args)
    }
    try {
      field.focus()
      for (const data of 'abcdefghijklmnopqrstuvwx') {
        set.call(field, field.value + data)
        field.dispatchEvent(new InputEvent('input', { bubbles: true, data, inputType: 'insertText' }))
        await new Promise((r) => setTimeout(r, 75))
      }
      await new Promise((r) => setTimeout(r, 650))
      return { counts, reads, large, name: field.value }
    } finally {
      IDBObjectStore.prototype.put = put
      Element.prototype.getBoundingClientRect = bounds
    }
  })
  console.log(expected, 'drafts', result)
  assert.equal(result.counts.library, 0)
  assert.equal(result.counts.photos, 0)
  assert(!result.large)
  assert(result.counts.documents > 0 && result.counts.documents <= 3)
  assert(result.reads > 0 && result.reads <= 720)
  await saved()
  await page.reload()
  await enterEditor(page)
  await saved()
  assert.equal(await first().inputValue(), result.name)
}
try {
  await start()
  if (preview) {
    const paths = await app.evaluate(({ app }) => [app.getPath('userData'), app.getPath('sessionData')])
    assert.deepEqual(paths, [resolve(dir, 'editor-preview'), resolve(dir, 'editor-preview')])
  }
  await measure(1)
  await page.setViewportSize({ width: 1366, height: 768 })
  const title = page.locator('.sheet .job h3').nth(2)
  const input = page.locator('.inline-editor input')
  const original = await title.textContent()
  await title.click()
  assert.equal(await input.inputValue(), original)
  assert(await input.evaluate((el) => document.activeElement === el))
  const third = page.locator('#form-jobs .entry').nth(2).locator('input').first()
  await page.waitForFunction(
    () =>
      document.querySelectorAll('#form-jobs .entry')[2]?.querySelector('input')?.getBoundingClientRect()
        .bottom <= innerHeight,
  )
  await page.keyboard.type('Junior')
  await page.keyboard.press('Enter')
  assert.equal(await third.inputValue(), 'Junior')
  await page.keyboard.press('Control+z')
  assert.equal(await title.textContent(), original)
  await page.keyboard.press('Control+y')
  assert.equal(await title.textContent(), 'Junior')
  await title.click()
  await input.fill('Geçici')
  await page.keyboard.press('Escape')
  assert.equal(await title.textContent(), 'Junior')
  await title.click()
  await page.keyboard.press('Tab')
  assert.equal(await input.inputValue(), '2018 – 2020')
  await page.keyboard.press('Escape')
  const desc = page.locator('.sheet .bullet').first()
  await desc.click()
  const body = page.locator('.inline-editor textarea')
  const text = await body.inputValue()
  assert(text.includes(await desc.textContent()))
  await body.fill('İlk satır Əli\nİkinci satır')
  await page.keyboard.press('Control+Enter')
  assert.equal(await desc.textContent(), 'İlk satır Əli')
  await page.keyboard.press('Control+z')
  assert.equal(await page.locator('#form-jobs textarea').first().inputValue(), text)
  await page.locator('.sheet .who h1 [data-field=first]').click()
  await page.keyboard.press('Escape')
  await first().fill('Deniz')
  await page.keyboard.press('Control+s')
  await saved()
  // Seed a separate version-1 database. Never reset the application's database.
  await page.evaluate(async () => {
    const open = (name, version) =>
      new Promise((res, rej) => {
        const q = indexedDB.open(name, version)
        q.onsuccess = () => res(q.result)
        q.onerror = () => rej(q.error)
        q.onupgradeneeded = () => q.result.createObjectStore('library')
      })
    const read = (q) =>
      new Promise((res, rej) => {
        q.onsuccess = () => res(q.result)
        q.onerror = () => rej(q.error)
      })
    const src = await open('forma', 2)
    const [sample, photo] = await Promise.all(
      ['documents', 'photos'].map(
        async (name) => (await read(src.transaction(name).objectStore(name).getAll()))[0],
      ),
    )
    src.close()
    const old = await open('forma-old-test', 1)
    const docs = Array.from({ length: 30 }, (_, i) => ({
      ...sample,
      id: 'test-' + i,
      title: 'Deneme ' + i,
      profile: { ...sample.profile, photo: photo.data },
    }))
    const tx = old.transaction('library', 'readwrite')
    tx.objectStore('library').put({ docs, id: 'test-22' }, 'v1')
    await new Promise((res, rej) => {
      tx.oncomplete = res
      tx.onabort = rej
    })
    old.close()
    localStorage.fixture = 'abort'
  })
  await page.addInitScript(() => {
    const open = indexedDB.open.bind(indexedDB)
    indexedDB.open = (name, version) =>
      open(name === 'forma' && localStorage.fixture ? 'forma-old-test' : name, version)
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (localStorage.fixture === 'abort' && this.name === 'photos') throw Error('Test migration failure')
      return put.apply(this, args)
    }
  })
  await page.reload()
  await page.getByText('Taslaklar açılamadı.').waitFor()
  assert.deepEqual(
    await page.evaluate(async () => {
      const db = await new Promise((res, rej) => {
        const q = indexedDB.open('forma-old-test', 1)
        q.onsuccess = () => res(q.result)
        q.onerror = () => rej(q.error)
      })
      const q = db.transaction('library').objectStore('library').get('v1')
      const value = await new Promise((res) => (q.onsuccess = () => res(q.result)))
      db.close()
      localStorage.fixture = 'migrate'
      return [db.version, value.docs.length, value.id, !!value.docs[22].profile.photo]
    }),
    [1, 30, 'test-22', true],
  )
  await page.getByText('Tekrar dene').click()
  await enterEditor(page)
  await saved()
  assert.equal(await page.getByLabel('Belge adı').inputValue(), 'Deneme 22')
  assert(
    await page
      .locator('.avatar img')
      .getAttribute('src')
      .then((src) => src.startsWith('data:')),
  )
  await measure(30)
  // Enqueue a second change from the first request while its transaction is still open.
  await page.evaluate(() => {
    const old = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const req = old.apply(this, args)
      if (this.name === 'documents') {
        IDBObjectStore.prototype.put = old
        req.addEventListener('success', () => {
          const el = document.querySelector('#form-person input[placeholder="Adınız"]')
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'İkinci')
          el.dispatchEvent(new InputEvent('input', { bubbles: true }))
        })
      }
      return req
    }
  })
  await first().fill('Birinci')
  await page.keyboard.press('Control+s')
  await page.waitForFunction(
    () => document.querySelector('#form-person input[placeholder="Adınız"]').value === 'İkinci',
  )
  await saved()
  await page.reload()
  await enterEditor(page)
  await saved()
  assert.equal(await first().inputValue(), 'İkinci')
  await page.setViewportSize({ width: 900, height: 640 })
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    window.restore = () => (IDBObjectStore.prototype.put = original)
    IDBObjectStore.prototype.put = function (...args) {
      const result = original.apply(this, args)
      if (this.name === 'documents') this.transaction.abort()
      return result
    }
  })
  await first().fill('Kayıt hatası')
  await page.getByRole('alert').waitFor()
  assert(await page.getByRole('button', { name: 'Tekrar dene' }).isVisible())
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].close()
  })
  await page.waitForTimeout(550)
  assert.equal(await app.evaluate(() => globalThis.closeWarning), true)
  await page.evaluate(() => window.restore())
  await page.getByRole('button', { name: 'Tekrar dene' }).click()
  await saved()
  await page.reload()
  await enterEditor(page)
  await saved()
  assert.equal(await first().inputValue(), 'Kayıt hatası')
  await page.getByRole('button', { name: 'Önizleme', exact: true }).click()
  assert.equal(await page.locator('.editor').isVisible(), false)
  assert((await page.locator('.stage').boundingBox()).width >= 899)
  await page.waitForFunction(() => document.querySelector('.sheet').getBoundingClientRect().width > 800)
  await page.getByRole('button', { name: 'İçerik', exact: true }).click()
  await page.getByRole('button', { name: 'CV’lerim' }).click()
  assert.equal(await page.locator('.doc').count(), 30)
  await page.getByTitle('Taslağı sil', { exact: true }).last().click()
  await page.getByRole('button', { name: 'Kalıcı sil' }).click()
  await saved()
  await page.keyboard.press('Escape')
  assert.deepEqual(
    await page.evaluate(async () => {
      const db = await new Promise((res) => {
        const q = indexedDB.open('forma-old-test', 2)
        q.onsuccess = () => res(q.result)
      })
      const counts = await Promise.all(
        ['documents', 'photos', 'library'].map(
          (name) =>
            new Promise((res) => {
              const q = db.transaction(name).objectStore(name).count()
              q.onsuccess = () => res(q.result)
            }),
        ),
      )
      db.close()
      localStorage.removeItem('fixture')
      return counts
    }),
    [29, 29, 1],
  )
  await page.reload()
  await enterEditor(page)
  await saved()
  await first().fill('Son tuş Ə')
  const closed = app.waitForEvent('close', { timeout: 10000 })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await closed
  await start()
  assert.equal(await first().inputValue(), 'Son tuş Ə')
  assert.deepEqual(errors, [])
  console.log('OK · migration rollback, photo storage, retry, compact preview and close')
} finally {
  await app?.close()
}
