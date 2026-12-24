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
const { writeFile, stat } = require('node:fs/promises')
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'forma',
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
])
const origin = 'forma://editor/'
const preview = require('../package.json').preview === true
app.setName(preview ? 'Forma CV Onizleme' : 'Forma CV')
const distribution =
  app.isPackaged && process.platform === 'win32' && require('../package.json').distribution === 'windows'
if (distribution) app.setAppUserModelId('com.formacv.desktop')
if (preview) {
  const profile = path.join(app.getPath('userData'), 'editor-preview')
  require('node:fs').mkdirSync(profile, { recursive: true })
  app.setPath('userData', profile)
  app.setPath('sessionData', profile)
}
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
  if (preview) {
    win.on('page-title-updated', (event) => {
      event.preventDefault()
      win.setTitle('Forma CV 0.5 · Önizleme')
    })
  }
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
      return {
        error: publicError(error),
        workspaceDenied: isWorkspaceDenial(error),
      }
    }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  // Give the renderer time to commit the last keystroke before beforeunload.
  let draftPending = false
  let waiting = false
  let closing = false
  win.on('close', (event) => {
    if (closing || win.webContents.isCrashed() || (!draftPending && !waiting)) return
    event.preventDefault()
    if (waiting) return
    waiting = true
    win.webContents.send('draft-close')
  })
  const editorFrame = (event) =>
    event.senderFrame === win.webContents.mainFrame && event.senderFrame.url.startsWith(origin)
  let updates
  if (distribution) {
    updates = require('./updates.cjs').createUpdates({
      updater: require('electron-updater').autoUpdater,
      version: app.getVersion(),
      key: require('./update-key.json'),
      isPortable: Boolean(process.env.PORTABLE_EXECUTABLE_FILE),
      open: (url) => shell.openExternal(url),
      canRestart: () => !draftPending && !waiting && !win.isDestroyed(),
      notify: (state) => {
        if (!win.isDestroyed()) win.webContents.send('forma-update-state', state)
      },
    })
    if (!process.argv.includes('--forma-test')) {
      setTimeout(updates.check, 12000).unref()
      setInterval(updates.check, 6 * 60 * 60 * 1000).unref()
    }
  }
  ipcMain.handle('forma-update', (event, action) => {
    if (!editorFrame(event)) throw Error('403')
    return updates?.action(action)
  })
  ipcMain.on('draft-pending', (event, pending) => {
    if (editorFrame(event)) draftPending = pending === true
  })
  ipcMain.on('draft-close-ready', (event) => {
    if (!waiting || !editorFrame(event)) return
    waiting = false
    closing = true
    win.close()
    closing = false
  })
  win.webContents.on('did-start-loading', () => {
    draftPending = false
    waiting = false
  })
  win.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning',
      title: 'Forma CV',
      message: 'Kaydedilmemiş değişiklikler silinecek. Çıkılsın mı?',
      buttons: ['Düzenlemeye dön', 'Kaydetmeden çık'],
      cancelId: 0,
      defaultId: 0,
    })
    if (choice === 1) event.preventDefault()
  })
  const renderPDF = () =>
    win.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      pageSize: 'A4',
      margins: { top: 0, left: 0, right: 0, bottom: 0 },
    })
  ipcMain.handle('render-pdf', async (event) => {
    if (!editorFrame(event)) throw Error('403')
    return renderPDF()
  })
  ipcMain.handle('save-pdf', async (event, title, bytes, source) => {
    if (event.senderFrame !== win.webContents.mainFrame || !event.senderFrame.url.startsWith(origin))
      throw Error('403')
    if (!(bytes instanceof Uint8Array) || Buffer.from(bytes.subarray(0, 5)).toString() !== '%PDF-')
      throw Error('Kaydedilecek PDF bulunamadı.')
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
    if (source) {
      const identity = (file) =>
        stat(file, { bigint: true }).catch((error) => {
          if (error.code !== 'ENOENT') throw error
        })
      const [original, target] = await Promise.all([identity(source), identity(filePath)])
      if (
        path.resolve(filePath).toLowerCase() === path.resolve(source).toLowerCase() ||
        (original && target && target.dev === original.dev && target.ino === original.ino)
      ) {
        throw Error('Kaynak PDF korunuyor. Lütfen farklı bir dosya adı seçin.')
      }
    }
    if (!/\.pdf$/i.test(filePath)) throw Error('PDF kaydedilemedi')
    await writeFile(filePath, bytes)
    return true
  })
  if (!process.argv.includes('--forma-test')) win.once('ready-to-show', () => win.show())
  await win.loadURL(origin)
})
app.on('window-all-closed', () => app.quit())
