const { contextBridge, ipcRenderer, webUtils } = require('electron')
contextBridge.exposeInMainWorld('forma', {
  onCloseRequest: (save) => {
    const close = async () => {
      try {
        await save()
      } finally {
        ipcRenderer.send('draft-close-ready')
      }
    }
    ipcRenderer.on('draft-close', close)
    return () => ipcRenderer.removeListener('draft-close', close)
  },
  update: (action) => ipcRenderer.invoke('forma-update', action),
  onUpdate: (callback) => {
    const listener = (_event, state) => callback(state)
    ipcRenderer.on('forma-update-state', listener)
    return () => ipcRenderer.removeListener('forma-update-state', listener)
  },
  pending: (value) => ipcRenderer.send('draft-pending', value),
  renderPDF: () => ipcRenderer.invoke('render-pdf'),
  ocr: (png) => ipcRenderer.invoke('forma-ocr', png),
  chat: (action, args) => ipcRenderer.invoke('forma-chat', action, args),
  save: (title, data, file) =>
    ipcRenderer.invoke('save-pdf', title, data, file ? webUtils.getPathForFile(file) : ''),
})
