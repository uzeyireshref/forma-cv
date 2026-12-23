const { contextBridge, ipcRenderer, webUtils } = require('electron')
contextBridge.exposeInMainWorld('forma', {
  ocr: (png) => ipcRenderer.invoke('forma-ocr', png),
  chat: (action, args) => ipcRenderer.invoke('forma-chat', action, args),
  save: (title, data, file) =>
    ipcRenderer.invoke('save-pdf', title, data, file ? webUtils.getPathForFile(file) : ''),
})
