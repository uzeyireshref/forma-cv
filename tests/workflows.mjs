import { _electron as electron } from 'playwright-core'
import { PDFDocument, rgb } from 'pdf-lib'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
await mkdir('tmp/pdfs', { recursive: true })
await mkdir('output', { recursive: true })
const data = await mkdtemp(resolve('tmp', 'workflow-check-'))
import { previewDir } from '../scripts/preview.mjs'
const release = process.argv.includes('--packaged')
const packaged = release || process.argv.includes('--preview')
const app = await electron.launch({
  executablePath: packaged ? resolve('release', release ? 'windows/win-unpacked' : previewDir, 'Forma CV.exe') : require('electron'),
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

const label = (name) => page.getByLabel(name, { exact: true })
const click = async (name) => button(name).click()
async function goHome() {
  await click('Ana sayfaya dön')
  await visible('.home-shell')
}
const waitSaved = () =>
  page.waitForFunction(() => document.querySelector('.status')?.textContent === 'Kaydedildi')
async function fixture() {
  const pdf = await PDFDocument.create()
  const doc = pdf.addPage([595, 842])
  doc.drawRectangle({ x: 0, y: 0, width: 182, height: 842, color: rgb(0.13, 0.27, 0.33) })
  const white = rgb(1, 1, 1),
    ink = rgb(0.1, 0.2, 0.3),
    teal = rgb(0.08, 0.4, 0.4)
  function text(x, y, size, str, color = ink) {
    doc.drawText(str, { x, y: 842 - y, size, color })
  }
  text(218, 70, 31, 'Jordan Example')
  text(218, 98, 16, 'Product designer')
  text(218, 151, 15, 'WORK EXPERIENCE', teal)
  text(218, 181, 13, 'Designer')
  text(218, 201, 11, 'Example Studio')
  text(218, 219, 11, '2020 - 2025')
  text(218, 241, 11, 'Prototyped the mobile application.')
  text(218, 290, 15, 'EDUCATION', teal)
  text(218, 315, 12, 'Visual design')
  text(218, 334, 11, 'Demo University')
  text(22, 131, 13, 'CONTACT', white)
  text(22, 159, 10, 'jordan@example.org', white)
  text(22, 216, 13, 'SKILLS', white)
  text(22, 241, 11, 'Prototyping', white)
  text(22, 262, 11, 'Figma', white)
  return { name: 'reference.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }
}
async function extract(file) {
  const chosen = page.waitForEvent('filechooser')
  await click('PDF’den şablon çıkar')
  await (await chosen).setFiles(file)
  await visible('.transfer .sheet .extracted')
}
try {
  await page.setViewportSize({ width: 1440, height: 940 })
  await visible('.home-shell')
  await app.evaluate(({ ipcMain }) => {
    globalThis.requests = []
    ipcMain.removeHandler('forma-chat')
    ipcMain.handle('forma-chat', (_, action, args) => {
      if (action === 'models') return { value: [{ slug: 'test-only', name: 'Test' }] }
      if (action === 'ask') {
        globalThis.requests.push(args)
        const n = globalThis.requests.length
        return {
          value: JSON.stringify(
            n === 1
              ? { message: 'Hangi araçları kullanıyorsunuz?', changes: [] }
              : n === 2
                ? {
                    message: 'İlk taslağınız hazır.',
                    changes: [
                      { op: 'profile', fields: { first: 'Mina', last: 'Demo', role: 'Designer' } },
                      { op: 'addEntry', id: 'jobs', fields: { title: 'Researcher', org: 'Studio' } },
                      {
                        op: 'addEntry',
                        id: 'jobs',
                        fields: { title: 'Designer', org: 'Workshop', text: 'Figma prototypes' },
                      },
                      { op: 'section', id: 'skills', text: 'Figma' },
                    ],
                  }
                : {
                    message: 'Özet önerisi hazır.',
                    changes: [{ op: 'section', id: 'about', text: 'Designer working with Figma.' }],
                  },
          ),
        }
      }
      return {
        value: {
          accounts: [
            { key: 'test', label: 'demo@example.org', connected: true, enabled: true, welcome: false },
          ],
          active: 'test',
        },
      }
    })
  })
  await click('Ayarlar')
  await visible('.settings-panel .row select')
  await label('CV ve başvuru dili').selectOption('en')
  await label('Uygulama rengi').selectOption('blue')
  await label('Otomatik kayıt').selectOption('1200')
  await capture('tmp/workflow-settings.png')
  await click('Bitti')
  await page.reload()
  await visible('.home-shell')
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'blue')
  await click('AI ile CV oluştur')
  await visible('.ai-examples')
  await capture('tmp/workflow-create.png')
  await label('Talimat').fill('Mina Demo, designer. Studio ve Workshop şirketlerinde çalıştım.')
  await click('Gönder')
  await page.getByText('Hangi araçları kullanıyorsunuz?', { exact: true }).waitFor()
  await label('Talimat').fill('Figma')
  await click('Gönder')
  await button('CV’yi oluştur').waitFor()
  const requests = () => app.evaluate(() => globalThis.requests)
  assert.equal((await requests())[1].context.creation, 'en')
  assert.match(JSON.stringify((await requests())[1].history), /Mina/)
  await click('CV’yi oluştur')
  await visible('.workspace')
  await waitSaved()
  assert.match(await page.locator('.sheet').first().innerText(), /EXPERIENCE/i)
  await goHome()
  await click('İlana özel CV')
  await label('İlan metni').fill('Figma, prototyping')
  await label('ChatGPT ile metni de uyarla').check()
  await capture('tmp/workflow-job.png')
  await click('Kopya oluştur ve talimatı incele')
  await visible('.ai-compose')
  assert.equal((await requests()).length, 2)
  assert.match(await label('Talimat').inputValue(), /Figma, prototyping/)
  await click('Gönder')
  await button('Değişiklikleri uygula').waitFor()
  assert.equal((await requests())[2].context.sections.find((s) => s.id === 'jobs').entries[0].org, 'Workshop')
  await click('Değişiklikleri uygula')
  await page.locator('dialog.assistant').waitFor({ state: 'detached' })
  await waitSaved()
  assert.match(await page.locator('.sheet').first().innerText(), /working with Figma/)
  await goHome()
  await page.locator('.home-open').filter({ hasText: 'Mina Demo' }).first().click()
  await visible('.sheet')
  assert.doesNotMatch(await page.locator('.sheet').first().innerText(), /working with Figma/)
  assert.equal(await page.locator('.sheet .org').first().innerText(), 'Studio')
  await goHome()
  console.log('Settings, two-turn creation, review before sharing, job copy and source isolation OK')
  await extract(await fixture())
  assert.equal(await label('Sayfa düzeni').inputValue(), 'left')
  assert.match(await page.locator('.transfer .sheet .side').innerText(), /Figma/)
  await label('Şablon adı').fill('Slate')
  await capture('tmp/workflow-import.png')
  await click('Orijinali göster')
  await visible('.original-layout canvas')
  await click('Taslağa dön')
  await click('Taslağı oluştur')
  await visible('.workspace .sheet .extracted')
  await label('Ad').fill('Taylor')
  await label('Sayfa düzeni').selectOption('right')
  await visible('.sheet .rail-right')
  await waitSaved()
  await capture('tmp/workflow-editor.png')
  const dest = resolve('tmp/pdfs/workflow.pdf')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ filePath, canceled: false })
  }, dest)
  await click('PDF indir')
  await page.getByText('PDF kaydedildi.', { exact: true }).waitFor()
  const saved = await page.evaluate(() => localStorage.getItem('forma.layouts.v1'))
  assert.doesNotMatch(saved, /Jordan|Example|example.org|Taylor|Figma|data:image|reference.pdf/)
  await page.reload()
  await click('Şablonlar')
  await click('Slate şablonunu incele')
  await label('CV bilgileri').selectOption({ label: 'Mina Demo' })
  await visible('.style-book .sheet .rail-left')
  assert.doesNotMatch(await page.locator('.style-book').innerText(), /Taylor|Jordan|Prototyped the mobile/)
  await click('Bu şablonla oluştur')
  await visible('.workspace .sheet .rail-left')
  assert.equal(await label('Ad').inputValue(), 'Mina')
  await goHome()
  await click('Şablonlar')
  await click('Slate şablonunu incele')
  await click('Bu şablonla oluştur')
  await visible('.workspace .sheet .rail-left')
  assert.equal(await label('Ad').inputValue(), '')
  assert.equal((await page.locator('.sheet').first().innerText()).trim(), '')
  await goHome()
  console.log('PDF layout, local-only style persistence, original view, independent copy and PDF export OK')
  if (process.env.FORMA_LAYOUT_FIXTURE) {
    await extract(process.env.FORMA_LAYOUT_FIXTURE)
    await capture('tmp/workflow-portrait.png')
    assert.equal(await page.locator('.transfer-paper .sheet img').count(), 1)
    assert.equal(await label('Sayfa düzeni').inputValue(), 'left')
  }
  assert.deepEqual(errors, [])
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(-490))
  await capture('tmp/workflow-failed.png').catch(() => {})
  throw e
} finally {
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
    .catch(() => {})
  await app.close().catch(() => {})
}
