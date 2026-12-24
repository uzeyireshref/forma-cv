const { createHash, verify } = require('node:crypto')
const { createReadStream } = require('node:fs')

const installer = 'Forma-CV-Setup.exe'
const portable = 'Forma-CV-Portable.exe'

function payload(info) {
  const file = info?.files?.[0]
  if (
    !Array.isArray(info?.files) ||
    info.files.length !== 1 ||
    typeof info.version !== 'string' ||
    !/^\d+\.\d+\.\d+$/.test(info.version) ||
    (info.tag !== undefined && info.tag !== 'v' + info.version) ||
    file?.url !== installer ||
    info.path !== installer ||
    info.packages ||
    !Number.isSafeInteger(file.size) ||
    file.size <= 0 ||
    typeof file.sha512 !== 'string' ||
    !/^[a-zA-Z0-9+/]{86}==$/.test(file.sha512) ||
    file.sha512 !== info.sha512
  )
    throw Error('Invalid Windows release manifest')
  return Buffer.from(JSON.stringify(['Forma CV Windows x64', info.version, file.url, file.sha512, file.size]))
}

function authenticate(info, key) {
  if (!verify(null, payload(info), key, Buffer.from(info.formaSignature, 'base64')))
    throw Error('Release signature mismatch')
}

async function digest(path, algorithm = 'sha512', encoding = 'base64') {
  const hash = createHash(algorithm)
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest(encoding)
}

async function verifyDownload(path, info) {
  if ((await digest(path)) !== info.files[0].sha512) throw Error('Installer checksum mismatch')
}

module.exports = {
  installer,
  portable,
  payload,
  authenticate,
  digest,
  verifyDownload,
}
