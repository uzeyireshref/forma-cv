// The private key never belongs in the repository or the release directory.
const { createPrivateKey, generateKeyPairSync, sign } = require('node:crypto')
const { spawnSync } = require('node:child_process')
const { mkdirSync, existsSync, readFileSync, statSync, writeFileSync } = require('node:fs')
const { resolve, join } = require('node:path')
const yaml = require('js-yaml')
const {
  installer,
  portable,
  payload,
  authenticate,
  digest,
  verifyDownload,
} = require('../desktop/release-auth.cjs')
const { version } = require('../package.json')

if (process.platform !== 'win32') throw Error('Run the release tool on Windows')
const keys = join(process.env.LOCALAPPDATA, 'FormaCVRelease')
const privateFile = join(keys, 'updates.dpapi')
const publicFile = resolve(__dirname, '../desktop/update-key.json')
const folder = resolve(__dirname, '../release/windows')
const artifact = (name) => join(folder, name)

function dpapi(method, input) {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Security',
    '$data = [Convert]::FromBase64String([Console]::In.ReadToEnd())',
    '$out = [Security.Cryptography.ProtectedData]::' +
      method +
      '($data, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::Write([Convert]::ToBase64String($out))',
  ].join('\n')
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    input: input.toString('base64'),
    windowsHide: true,
    encoding: 'utf8',
  })
  if (result.status !== 0 || !result.stdout) throw Error('Windows could not access the release key')
  return Buffer.from(result.stdout, 'base64')
}

function initialize() {
  if (existsSync(privateFile) || existsSync(publicFile))
    throw Error('Refusing to replace an existing release key')
  mkdirSync(keys, { recursive: true })
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const protectedKey = dpapi('Protect', privateKey.export({ format: 'der', type: 'pkcs8' }))
  writeFileSync(privateFile, protectedKey, { flag: 'wx' })
  const pem = publicKey.export({ format: 'pem', type: 'spki' })
  writeFileSync(publicFile, JSON.stringify(pem) + '\n', { flag: 'wx' })
  console.log('Created the update verification key. Windows protects the private key for this account.')
}

async function signRelease() {
  const key = createPrivateKey({
    key: dpapi('Unprotect', readFileSync(privateFile)),
    format: 'der',
    type: 'pkcs8',
  })
  const info = yaml.load(readFileSync(artifact('latest.yml'), 'utf8'))
  if (info.version !== version || statSync(artifact(installer)).size !== info.files[0].size)
    throw Error('Build the current version before signing')
  await verifyDownload(artifact(installer), info)
  info.formaSignature = sign(null, payload(info), key).toString('base64')
  authenticate(info, require(publicFile))
  writeFileSync(artifact('latest.yml'), yaml.dump(info, { lineWidth: -1 }))
  const sums = []
  for (const name of [installer, portable, installer + '.blockmap', 'latest.yml'])
    sums.push((await digest(artifact(name), 'sha256', 'hex')) + '  ' + name)
  writeFileSync(artifact('SHA256SUMS.txt'), sums.join('\n') + '\n')
  console.log('Verified signed update metadata for ' + version + ' and wrote SHA256SUMS.txt')
}

if (process.argv[2] === '--init') initialize()
else
  signRelease().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
