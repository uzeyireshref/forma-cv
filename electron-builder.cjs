const resources = []
function resource(from, to) {
  resources.push({ from, to })
}

for (const lang of ['eng', 'tur', 'aze']) {
  const dir = 'node_modules/@tesseract.js-data/' + lang
  const file = lang + '.traineddata.gz'
  resource(dir + '/4.0.0_best_int/' + file, 'ocr/' + file)
  resource(dir + '/package.json', 'licenses/tessdata-' + lang + '.json')
}
for (const dep of [
  'react',
  'react-dom',
  'scheduler',
  '@phosphor-icons/react',
  '@fontsource-variable/dm-sans',
  '@fontsource-variable/manrope',
  '@fontsource-variable/source-serif-4',
  '@embedpdf/pdfium',
  'tesseract.js-core',
]) {
  resource('node_modules/' + dep + '/LICENSE', 'licenses/' + dep.replace('/', '-') + '.txt')
}
resource('node_modules/jose/LICENSE.md', 'licenses/jose.md')
resource('node_modules/@embedpdf/pdfium/LICENSE.pdfium', 'licenses/pdfium.txt')

module.exports = {
  appId: 'com.formacv.desktop',
  productName: 'Forma CV',
  directories: { output: 'release/windows' },
  electronDist: 'node_modules/electron/dist',
  files: ['dist/**/*', 'desktop/**/*', 'package.json'],
  extraMetadata: { distribution: 'windows' },
  extraResources: resources,
  // The OCR worker runs in a Node worker thread with ordinary file paths.
  asarUnpack: ['node_modules/**/*'],
  win: { icon: 'build/icon.ico', signExecutable: false },
  nsis: {
    artifactName: 'Forma-CV-Setup.exe',
    oneClick: true,
    perMachine: false,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'Forma CV',
    deleteAppDataOnUninstall: false,
    runAfterFinish: true,
  },
  portable: {
    artifactName: 'Forma-CV-Portable.exe',
    // Portable extracts at every launch. Prefer fast extraction over a smaller file.
    useZip: true,
    unpackDirName: false,
    requestExecutionLevel: 'user',
  },
  publish: [
    {
      provider: 'github',
      owner: 'uzeyireshref',
      repo: 'forma-cv',
      releaseType: 'release',
    },
  ],
}
