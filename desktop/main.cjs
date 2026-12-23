const {
  app,
  BrowserWindow,
  ipcMain,
  protocol,
  net,
  dialog,
  session,
  screen,
  safeStorage,
  shell,
} = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { writeFile } = require('node:fs/promises')
protocol.registerSchemesAsPrivileged([
  { scheme: 'forma', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])
const origin = 'forma://editor/'
app.setName('Forma CV')
if (!app.requestSingleInstanceLock()) app.quit()
app.whenReady().then(async () => {
  const dist = path.resolve(__dirname, '../dist')
  protocol.handle('forma', (req) => {
    const url = new URL(req.url)
    const name = decodeURIComponent(url.pathname.slice(1)) || 'index.html'
    const full = path.resolve(dist, name)
    if (url.host !== 'editor' || !full.startsWith(dist + path.sep)) return new Response('', { status: 404 })
    return net.fetch(pathToFileURL(full).href)
  })
  session.defaultSession.setPermissionRequestHandler((_web, _permission, cb) => cb(false))
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  const win = new BrowserWindow({
    width: Math.min(width, 1480),
    height: Math.min(height, 980),
    minWidth: Math.min(width, 900),
    minHeight: Math.min(height, 640),
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f1f4f6',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      backgroundThrottling: !process.argv.includes('--forma-test'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  })
  win.removeMenu()
  app.on('second-instance', () => {
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  const { ChatGPT, publicError, isWorkspaceDenial } = await import('./chatgpt.mjs')
  const chat = new ChatGPT({
    path: app.getPath('userData'),
    storage: safeStorage,
    open: (url) => shell.openExternal(url),
  })
  win.on('closed', () => chat.controller?.abort())
  ipcMain.handle('forma-ocr', async (event, png) => {
    if (event.senderFrame !== win.webContents.mainFrame || !event.senderFrame.url.startsWith(origin))
      throw Error('403')
    return require('./ocr.cjs').recognize(png)
  })
  ipcMain.handle('forma-chat', async (event, action, args) => {
    if (event.senderFrame !== win.webContents.mainFrame || !event.senderFrame.url.startsWith(origin))
      throw Error('403')
    try {
      return { value: await chat.action(action, args) }
    } catch (error) {
      return { error: publicError(error), workspaceDenied: isWorkspaceDenial(error) }
    }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning',
      title: 'Forma CV',
      message: 'Kaydedilmemiş PDF değişiklikleri silinecek. Çıkılsın mı?',
      buttons: ['Düzenlemeye dön', 'Kaydetmeden çık'],
      cancelId: 0,
      defaultId: 0,
    })
    if (choice === 1) event.preventDefault()
  })
  ipcMain.handle('save-pdf', async (event, title, bytes, source) => {
    if (event.senderFrame !== win.webContents.mainFrame || !event.senderFrame.url.startsWith(origin))
      throw Error('403')
    const filename =
      String(title)
        .replace(/[\\/:*?"<>|\x00-\x1f]/g, '')
        .trim()
        .slice(0, 100) || 'CV'
    const { filePath, canceled } = await dialog.showSaveDialog(win, {
      title: 'PDF olarak kaydet',
      defaultPath: filename + '.pdf',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    if (canceled || !filePath) return false
    if (source && path.resolve(filePath).toLowerCase() === path.resolve(source).toLowerCase()) {
      throw Error('Kaynak PDF korunuyor. Lütfen farklı bir dosya adı seçin.')
    }
    const output = bytes
      ? Buffer.from(bytes)
      : await win.webContents.printToPDF({
          printBackground: true,
          preferCSSPageSize: true,
          pageSize: 'A4',
          margins: { top: 0, left: 0, right: 0, bottom: 0 },
        })
    if (output.subarray(0, 5).toString() !== '%PDF-' || !/\.pdf$/i.test(filePath))
      throw Error('PDF kaydedilemedi')
    await writeFile(filePath, output)
    return true
  })
  if (!process.argv.includes('--forma-test')) win.once('ready-to-show', () => win.show())
  await win.loadURL(origin)
})
app.on('window-all-closed', () => app.quit())
