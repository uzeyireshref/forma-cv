const { authenticate, verifyDownload, portable } = require('./release-auth.cjs')

// Only the main process holds release URLs, installer paths and the verification key.
function createUpdates({ updater, version, isPortable, key, notify, open, canRestart }) {
  updater.autoDownload = false
  updater.autoInstallOnAppQuit = false
  updater.allowPrerelease = false
  updater.allowDowngrade = false
  updater.disableWebInstaller = true
  updater.disableDifferentialDownload = true
  let state = { version, isPortable, status: 'idle' }
  let download
  function change(status, latest) {
    state = { version, isPortable, status, latest }
    notify(state)
  }

  updater.on('error', () => {
    // Checks and downloads reject their promises. Installer errors may arrive later.
    if (state.status === 'installing') change('error')
  })

  async function check() {
    if (!['idle', 'current', 'error', 'portable'].includes(state.status)) return
    change('checking')
    try {
      const result = await updater.checkForUpdates()
      if (!result) throw Error('No release information')
      const info = result.updateInfo
      authenticate(info, key)
      if (!result.isUpdateAvailable) return change('current')
      if (isPortable) return change('portable', info.version)
      change('downloading', info.version)
      const [path] = await updater.downloadUpdate()
      await verifyDownload(path, info)
      download = { path, info }
      change('ready', info.version)
    } catch {
      change('error')
    }
  }

  async function action(name) {
    if (name === 'check') await check()
    if (name === 'apply' && state.status === 'portable') {
      const base = 'https://github.com/uzeyireshref/forma-cv/releases/download/v'
      try {
        await open(base + state.latest + '/' + portable)
      } catch {
        change('error')
      }
    } else if (name === 'apply' && state.status === 'ready' && canRestart()) {
      change('installing', state.latest)
      try {
        // The cached file might have changed since the background download.
        await verifyDownload(download.path, download.info)
        if (!canRestart()) change('ready', state.latest)
        else updater.quitAndInstall(false, true)
      } catch {
        change('error')
      }
    }
    return state
  }
  return { action, check }
}

module.exports = { createUpdates }
