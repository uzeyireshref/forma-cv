import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign, createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import auth from '../desktop/release-auth.cjs'
import updates from '../desktop/updates.cjs'

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const original = 'sample test file'
const sha512 = createHash('sha512').update(original).digest('base64')

async function setup(t, isPortable = false) {
  const dir = await mkdtemp(join(tmpdir(), 'forma-release-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, auth.installer)
  await writeFile(path, original)
  const info = {
    version: '0.6.0',
    tag: 'v0.6.0',
    path: auth.installer,
    sha512,
    files: [{ url: auth.installer, sha512, size: original.length }],
  }
  info.formaSignature = sign(null, auth.payload(info), privateKey).toString('base64')
  const events = []
  const updater = Object.assign(new EventEmitter(), {
    checkForUpdates: async () => ({
      isUpdateAvailable: true,
      updateInfo: info,
    }),
    downloadUpdate: async () => {
      events.push('download')
      return [path]
    },
    quitAndInstall: () => events.push('install'),
  })
  const fixture = { info, updater, events, path, saved: true }
  const { action } = updates.createUpdates({
    version: '0.5.0',
    isPortable,
    updater,
    key: publicKey,
    notify: ({ status }) => events.push(status),
    open: async (url) => events.push(url),
    canRestart: () => fixture.saved,
  })
  return Object.assign(fixture, { action })
}

test('only one verified download and no restart without consent and saved drafts', async (t) => {
  const f = await setup(t)
  await Promise.all([f.action('check'), f.action('check')])
  assert.equal(f.updater.autoDownload, false)
  assert.equal(f.updater.autoInstallOnAppQuit, false)
  assert.equal(f.updater.allowDowngrade, false)
  f.saved = false
  await f.action('apply')
  assert.deepEqual(f.events, ['checking', 'downloading', 'download', 'ready'])
  f.saved = true
  await f.action('apply')
  assert.deepEqual(f.events.slice(-2), ['installing', 'install'])
})

test('tampered or ambiguous releases never start a download', async (t) => {
  for (const tamper of [
    (info) => {
      delete info.formaSignature
    },
    (info) => {
      info.version = '9.9.9'
      info.tag = 'v9.9.9'
    },
    (info) => {
      info.files[0].url = 'other.exe'
    },
    (info) => {
      info.files.push(info.files[0])
    },
    (info) => {
      info.tag = 'other'
    },
    (info) => {
      info.packages = { x64: {} }
    },
  ]) {
    const f = await setup(t)
    tamper(f.info)
    assert.equal((await f.action('check')).status, 'error')
    assert.deepEqual(f.events, ['checking', 'error'])
  }
})

test('altered files fail both after download and before restarting', async (t) => {
  for (const when of ['before', 'after']) {
    const f = await setup(t)
    if (when === 'after') await f.action('check')
    await writeFile(f.path, 'corrupted')
    if (when === 'before') await f.action('check')
    assert.equal((await f.action('apply')).status, 'error')
    assert.ok(!f.events.includes('install'))
  }
})

test('portable opens the matching official asset only on demand', async (t) => {
  const f = await setup(t, true)
  await f.action('check')
  assert.deepEqual(f.events, ['checking', 'portable'])
  await f.action('apply')
  assert.equal(
    f.events[2],
    'https://github.com/uzeyireshref/forma-cv/releases/download/v0.6.0/Forma-CV-Portable.exe',
  )
})

test('offline checks can be retried and current versions do not install', async (t) => {
  const f = await setup(t)
  f.updater.checkForUpdates = async () => {
    throw Error('offline')
  }
  assert.equal((await f.action('check')).status, 'error')
  f.updater.checkForUpdates = async () => ({
    isUpdateAvailable: false,
    updateInfo: f.info,
  })
  assert.equal((await f.action('check')).status, 'current')
  assert.ok(!f.events.includes('download'))
})
