// Exercise the actual Windows binaries in an isolated profile. No installer writes or app data reuse.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'

const portable = process.argv.includes('--portable')
const live = process.argv.includes('--live')
const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const exe = portable ? 'Forma-CV-Portable.exe' : 'win-unpacked/Forma CV.exe'
const path = resolve(process.env.FORMA_TEST_BINARY || 'release/windows/' + exe)
await mkdir('tmp', { recursive: true })
const profile = await mkdtemp(resolve('tmp', 'win-release-'))
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const child = spawn(
  path,
  [
    '--forma-test',
    '--user-data-dir=' + profile,
    '--remote-debugging-address=127.0.0.1',
    '--remote-debugging-port=0',
  ],
  {
    env,
    windowsHide: true,
    stdio: 'ignore',
  },
)
let browser
try {
  let port
  for (let attempt = 0; attempt < 450 && !port; attempt++) {
    if (child.exitCode !== null) throw Error('Application exited early: ' + child.exitCode)
    await delay(200)
    const text = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')
    port = Number(text.split('\n')[0])
  }
  assert.ok(port, 'Unable to reach the test profile')
  browser = await chromium.connectOverCDP('http://127.0.0.1:' + port)
  const context = browser.contexts()[0]
  const page = context.pages()[0] || (await context.waitForEvent('page'))
  page.setDefaultTimeout(30000)
  await page.getByRole('button', { name: 'Ayarlar', exact: true }).click()
  await page.locator('.update-panel').waitFor()
  const status = await page.evaluate(() => window.forma.update('status'))
  assert.equal(status.version, version)
  assert.equal(status.isPortable, portable)
  assert.equal(status.status, 'idle')
  console.log(exe, version, 'settings OK')
  if (live) {
    await page.getByRole('button', { name: 'Güncellemeleri denetle' }).click()
    await page.waitForFunction(
      async () => {
        const { status } = await window.forma.update('status')
        return !['idle', 'checking'].includes(status)
      },
      undefined,
      { timeout: 60000, polling: 200 },
    )
    assert.equal((await page.evaluate(() => window.forma.update('status'))).status, 'current')
    console.log('GitHub release and signed manifest OK')
  }
  await page.getByRole('button', { name: 'Bitti', exact: true }).click()
  const result = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 800
    canvas.height = 150
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 800, 150)
    ctx.fillStyle = '#000'
    ctx.font = 'bold 68px Arial'
    ctx.fillText('FORMA CV', 80, 100)
    const png = await new Promise((done) => canvas.toBlob(done, 'image/png'))
    const lines = await window.forma.ocr(new Uint8Array(await png.arrayBuffer()))
    return lines.map((l) => l.text).join(' ')
  })
  assert.match(result, /FORMA/i)
  await page.getByRole('button', { name: 'Örnek CV aç', exact: true }).click()
  await page.locator('.workspace').waitFor()
  await page.waitForFunction(() => document.querySelector('.status')?.textContent === 'Kaydedildi')
  const header = await page.evaluate(async () =>
    new TextDecoder().decode((await window.forma.renderPDF()).slice(0, 5)),
  )
  assert.equal(header, '%PDF-')
  console.log('Offline OCR, sample CV and PDF output OK')
} finally {
  if (browser) {
    for (const p of browser.contexts()[0].pages()) await p.close().catch(() => {})
    await browser.close().catch(() => {})
  }
  child.unref()
}
