import type { CV } from './model'
export type Library = { docs: CV[]; id: string }
const db = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('forma', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('library')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
export async function read() {
  const store = (await db).transaction('library').objectStore('library')
  return new Promise<Library | undefined>((resolve, reject) => {
    const q = store.get('v1')
    q.onsuccess = () => resolve(q.result)
    q.onerror = () => reject(q.error)
  })
}
export async function write(data: Library) {
  const tx = (await db).transaction('library', 'readwrite')
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    tx.objectStore('library').put(data, 'v1')
  })
}
declare global {
  interface Window {
    forma?: {
      ocr: (png: Uint8Array) => Promise<{ text: string; x: number; y: number; width: number; size: number }[]>
      save: (name: string, data?: Uint8Array, source?: File) => Promise<boolean>
      chat: (
        action: string,
        args?: unknown,
      ) => Promise<{ value?: unknown; error?: string; workspaceDenied?: boolean }>
    }
  }
}
export async function savePDF(name: string, bytes?: Uint8Array, source?: File) {
  if (window.forma) return window.forma.save(name, bytes, source)
  if (!bytes) {
    window.print()
    return false
  }
  const a = document.createElement('a')
  a.download = name + '.pdf'
  a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  return true
}
