import type { CV } from './model'
export type Library = { docs: CV[]; id: string }
type Index = { id: string; order: string[] }
type Photo = { id: string; data: string; source?: string }
export type Archive = { id: string; bytes: Uint8Array }
const stores = ['library', 'documents', 'photos']

function changes(tx: IDBTransaction, previous: Library | undefined, next: Library) {
  const docs = tx.objectStore('documents')
  const photos = tx.objectStore('photos')
  const old = new Map(previous?.docs.map((doc) => [doc.id, doc]))
  const order = next.docs.map((doc) => doc.id)
  if ((order.length ? !order.includes(next.id) : !!next.id) || new Set(order).size !== order.length)
    throw Error('Geçersiz taslak dizini')
  if (!order.length) tx.objectStore('library').delete('index')
  else if (
    previous?.id !== next.id ||
    previous.docs.length !== order.length ||
    order.some((id, i) => previous.docs[i].id !== id)
  ) {
    tx.objectStore('library').put({ id: next.id, order }, 'index')
  }
  for (const doc of next.docs) {
    const before = old.get(doc.id)
    old.delete(doc.id)
    if (before === doc) continue
    const { photo, ...profile } = doc.profile
    if (before?.application?.sentAt) throw Error('Gönderilen başvuru sabittir.')
    const app = doc.application
    const source = app?.baseline.profile.photo
    const application = app
      ? { ...app, baseline: { ...app.baseline, profile: { ...app.baseline.profile, photo: '' } } }
      : undefined
    docs.put({ ...doc, profile, application })
    if (photo !== before?.profile.photo || source !== before?.application?.baseline.profile.photo) {
      if (photo || source) photos.put({ id: doc.id, data: photo, source })
      else if (before) photos.delete(doc.id)
    }
  }
  for (const id of old.keys()) {
    docs.delete(id)
    photos.delete(id)
    if (old.get(id)?.application?.sentAt) tx.objectStore('library').delete('pdf/' + id)
  }
  return [...old.keys()]
}

let connection: IDBDatabase | undefined
function database() {
  if (connection) return Promise.resolve(connection)
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('forma', 2)
    let blocked = false
    request.onupgradeneeded = (event) => {
      const database = request.result
      const tx = request.transaction!
      if (!event.oldVersion) database.createObjectStore('library')
      database.createObjectStore('documents', { keyPath: 'id' })
      database.createObjectStore('photos', { keyPath: 'id' })
      if (event.oldVersion === 1) {
        // IndexedDB rolls back the schema and the old record together on any failure.
        const library = tx.objectStore('library')
        const legacy = library.get('v1')
        legacy.onsuccess = () => {
          if (legacy.result === undefined) return
          try {
            changes(tx, undefined, legacy.result)
            library.delete('v1')
          } catch {
            tx.abort()
          }
        }
      }
    }
    request.onsuccess = () => {
      if (blocked) return request.result.close()
      connection = request.result
      connection.onversionchange = () => {
        request.result.close()
        connection = undefined
      }
      connection.onclose = () => {
        connection = undefined
      }
      resolve(connection)
    }
    request.onblocked = () => {
      blocked = true
      reject(Error('Diğer Forma CV pencerelerini kapatın.'))
    }
    request.onerror = () => reject(request.error)
  })
}
function complete(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? Error('Kayıt iptal edildi'))
  })
}
export async function read(): Promise<Library | undefined> {
  const tx = (await database()).transaction(stores)
  const index = tx.objectStore('library').get('index')
  const docs = tx.objectStore('documents').getAll()
  const photos = tx.objectStore('photos').getAll()
  await complete(tx)
  const meta: Index | undefined = index.result
  if (!meta && !docs.result.length && !photos.result.length) return
  const records = new Map(docs.result.map((doc: CV) => [doc.id, doc]))
  const images = new Map(photos.result.map((p: Photo) => [p.id, p]))
  if (
    !meta ||
    !records.has(meta.id) ||
    meta.order.length !== records.size ||
    new Set(meta.order).size !== records.size ||
    [...images.keys()].some((id) => !records.has(id))
  )
    throw Error('Taslak dizini okunamadı.')
  return {
    id: meta.id,
    docs: meta.order.map((id) => {
      const doc = records.get(id)
      if (!doc) throw Error('Taslak bulunamadı.')
      const image = images.get(id)
      if (doc.application) doc.application.baseline.profile.photo = image?.source ?? ''
      return { ...doc, profile: { ...doc.profile, photo: image?.data ?? '' } }
    }),
  }
}
export async function archivedPDF(id: string): Promise<Uint8Array> {
  const tx = (await database()).transaction('library')
  const pdf = tx.objectStore('library').get('pdf/' + id)
  await complete(tx)
  if (!(pdf.result instanceof Uint8Array)) throw Error('Arşivde bu PDF bulunamadı.')
  return pdf.result
}
export async function write(previous: Library | undefined, next: Library, archive?: Archive) {
  const tx = (await database()).transaction(stores, 'readwrite')
  const done = complete(tx)
  let removed: string[]
  try {
    if (archive) {
      if (!next.docs.some((d) => d.id === archive.id && d.application?.sentAt) || !archive.bytes.length)
        throw Error('Geçersiz PDF kaydı.')
      tx.objectStore('library').add(archive.bytes, 'pdf/' + archive.id)
    }
    removed = changes(tx, previous, next)
  } catch (error) {
    // A synchronous clone error must not commit the rest of a partial update.
    try {
      tx.abort()
    } catch {
      /* already aborted */
    }
    await done.catch(() => {})
    throw error
  }
  await done
  return removed
}
export type UpdateState = {
  version: string
  isPortable: boolean
  latest?: string
  status: 'idle' | 'checking' | 'current' | 'downloading' | 'ready' | 'portable' | 'installing' | 'error'
}

declare global {
  interface Window {
    forma?: {
      update: (action: 'status' | 'check' | 'apply') => Promise<UpdateState | undefined>
      onUpdate: (callback: (state: UpdateState) => void) => () => void
      onCloseRequest: (callback: () => Promise<void>) => () => void
      pending: (value: boolean) => void
      renderPDF: () => Promise<Uint8Array>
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
