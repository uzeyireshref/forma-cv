import { mkdir, cp, copyFile, writeFile, readFile, access, readdir, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const electron = dirname(require('electron'))
const preview = process.argv.includes('--preview')
const dist = preview ? 'tmp/preview-dist' : 'dist'
import { previewVersion, previewDir } from './preview.mjs'
const out = preview ? 'release/' + previewDir : 'release/Forma CV 0.4',
  app = join(out, 'resources/app')
await mkdir(app, { recursive: true })
await cp(electron, out, {
  recursive: true,
  filter: (path) => !path.endsWith('default_app.asar') && !path.endsWith('electron.exe'),
})
await copyFile(join(electron, 'electron.exe'), join(out, 'Forma CV.exe'))
await Promise.all([
  cp('desktop', join(app, 'desktop'), { recursive: true }),
  cp(dist, join(app, 'dist'), { recursive: true }),
])
const assets = join(app, 'dist/assets')
const current = new Set(await readdir(join(dist, 'assets')))
for (const name of await readdir(assets)) {
  if (
    !current.has(name) &&
    /^(index|Assistant|SettingsDialog|chat|CaretRight\.es|PdfEditor|pdf|pdfIdentity|pdfMoveWorker|PrintReview|preflightWorker)-[\w-]+\.(js|css)$/.test(
      name,
    )
  )
    await unlink(join(assets, name))
}
const { name, productName, version, main } = JSON.parse(await readFile('package.json', 'utf8'))
const manifest = preview
  ? { name, productName: 'Forma CV Onizleme', version: previewVersion, main, preview: true }
  : { name, productName, version, main }
await writeFile(join(app, 'package.json'), JSON.stringify(manifest, null, 2))
const notices = join(out, 'licenses')
await mkdir(notices, { recursive: true })
await cp('node_modules/jose', join(app, 'node_modules/jose'), { recursive: true })
await copyFile('node_modules/jose/LICENSE.md', join(notices, 'jose.md'))
const included = new Set()
async function include(name) {
  if (included.has(name)) return
  included.add(name)
  const dir = join('node_modules', name)
  await cp(dir, join(app, dir), { recursive: true })
  const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
  for (const child of Object.keys(pkg.dependencies || {})) await include(child)
}
await include('tesseract.js')
for (const lang of ['eng', 'tur', 'aze']) {
  await copyFile(
    join('node_modules/@tesseract.js-data', lang, 'package.json'),
    join(notices, 'tessdata-' + lang + '.json'),
  )
  const filename = lang + '.traineddata.gz'
  await mkdir(join(app, 'ocr'), { recursive: true })
  await copyFile(
    join('node_modules/@tesseract.js-data', lang, '4.0.0_best_int', filename),
    join(app, 'ocr', filename),
  )
}
await copyFile('node_modules/tesseract.js-core/LICENSE', join(notices, 'Tesseract-Apache-2.0.txt'))
for (const dep of [
  'react',
  'react-dom',
  'scheduler',
  '@phosphor-icons/react',
  '@fontsource-variable/dm-sans',
  '@fontsource-variable/manrope',
  '@fontsource-variable/source-serif-4',
  '@embedpdf/pdfium',
]) {
  await copyFile('node_modules/' + dep + '/LICENSE', join(notices, dep.replace('/', '-') + '.txt'))
}
await copyFile('node_modules/@embedpdf/pdfium/LICENSE.pdfium', join(notices, 'pdfium.txt'))
await copyFile('public/NotoSans-LICENSE.txt', join(notices, 'NotoSans.txt'))
await copyFile('public/bajaj-LICENSE.txt', join(notices, 'Sourabh-Bajaj.txt'))
await copyFile('public/latexcv-LICENSE.txt', join(notices, 'Jan-Kuester.txt'))
await access(join(app, 'dist/index.html'))
console.log('Windows x64 • ' + out + '/Forma CV.exe')
