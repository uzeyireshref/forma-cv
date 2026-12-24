export const previewVersion = '0.5.0-preview.8'
export const previewDir =
  'Forma CV 0.5 Onizleme' +
  (process.argv.includes('--side-by-side') ? ' ' + previewVersion.split('.').at(-1) : '')
