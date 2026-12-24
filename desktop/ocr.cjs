const { createWorker } = require('tesseract.js')
const { existsSync } = require('node:fs')
const { join } = require('node:path')

// Pass only packaged language files. Never download a model or write page images to disk.
const languages = ['eng', 'tur', 'aze']
let working = false
exports.recognize = async (input) => {
  if (working || !(input instanceof Uint8Array) || input.length < 24 || input.length > 32e6)
    throw Error('Geçersiz sayfa')
  const data = Buffer.from(input)
  if (data.readUInt32BE(0) !== 0x89504e47 || data.readUInt32BE(16) > 2600 || data.readUInt32BE(20) > 2600)
    throw Error('Geçersiz boyut')
  working = true
  let worker
  try {
    const { mkdir, copyFile } = require('node:fs/promises')
    const bundled = __dirname.endsWith(join('app.asar', 'desktop'))
    let langPath = bundled ? join(process.resourcesPath, 'ocr') : join(__dirname, '..', 'ocr')
    if (!existsSync(langPath)) {
      langPath = join(__dirname, '..', 'tmp', 'ocr')
      await mkdir(langPath, { recursive: true })
      for (const lang of languages) {
        const file = lang + '.traineddata.gz'
        await copyFile(
          join(__dirname, '..', 'node_modules', '@tesseract.js-data', lang, '4.0.0_best_int', file),
          join(langPath, file),
        )
      }
    }
    worker = await createWorker(languages.join('+'), 1, {
      ...(bundled && {
        workerPath: join(
          process.resourcesPath,
          'app.asar.unpacked',
          'node_modules',
          'tesseract.js',
          'src',
          'worker-script',
          'node',
          'index.js',
        ),
      }),
      langPath,
      cacheMethod: 'none',
      gzip: true,
      errorHandler: () => {},
    })
    const { data: result } = await worker.recognize(data, {}, { blocks: true, text: true })
    const rows = []
    for (const block of result.blocks || [])
      for (const para of block.paragraphs)
        for (const line of para.lines) {
          const { x0, x1, y0, y1 } = line.bbox
          rows.push({
            text: line.text.trim(),
            x: x0,
            y: y1,
            width: x1 - x0,
            size: y1 - y0,
          })
        }
    return rows
  } finally {
    working = false
    await worker?.terminate()
  }
}
