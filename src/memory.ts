import { settings } from './preferences'
import { fonts, styleOf, uid, type CV, type Section } from './model'
import type { PageKeys } from './pdfIdentity'
import type { Line, Preview } from './pdf'

export type Difference = { field: string; before: string; after: string }
export type MemoryKey = { document: string; account: string }
export type RecordItem = {
  id: string
  time: number
  scope: string
  label: string
  role: 'user' | 'assistant' | 'event'
  text: string
  local?: boolean
  noContext?: boolean
  diff?: Difference[]
  version?: string
}
export type ChangeRef = MemoryKey & { event: RecordItem }

let database: Promise<IDBDatabase> | undefined
function open() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const q = indexedDB.open('forma-memory', 1)
    q.onupgradeneeded = () => q.result.createObjectStore('threads')
    q.onsuccess = () => resolve(q.result)
    q.onerror = () => reject(q.error)
  }))
}
const key = (id: MemoryKey) => [id.document, id.account]

// Keep the original two-part v1 thread keys readable by older previews.
// Separate key ranges let us list versions without loading document contents.
async function access<T>(write: boolean, request: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('threads', write ? 'readwrite' : 'readonly')
    const result = request(tx.objectStore('threads'))
    tx.oncomplete = () => resolve(result.result)
    tx.onabort = () => reject(tx.error)
  })
}
export const defaults = {
  logging: true,
  snapshots: true,
  shareHistory: true,
  mask: false,
  date: false,
  org: false,
  role: false,
  numbers: false,
}
export type Preferences = typeof defaults
export async function preferences(id: MemoryKey): Promise<Preferences> {
  const { logging, snapshots, shareHistory } = settings()
  return {
    ...defaults,
    logging,
    snapshots,
    shareHistory,
    ...(await access(false, (s) => s.get([...key(id), 'prefs']))),
  }
}
export const setPreferences = (id: MemoryKey, p: Preferences) =>
  access(true, (s) => s.put(p, [...key(id), 'prefs']))
export const readKeys = (document: string): Promise<PageKeys | undefined> =>
  access(false, (s) => s.get([document, '', 'anchors']))
export const saveKeys = (document: string, keys: PageKeys) =>
  access(true, (s) => s.put(keys, [document, '', 'anchors']))
export type Snapshot = { mode: 'cv'; cv: CV } | { mode: 'pdf'; data: Blob }
export type Version = { id: string; time: number; label: string }
function versionKey(id: MemoryKey, v: Version) {
  return [...key(id), 'version', v.time, v.id, v.label]
}
function range(id: MemoryKey) {
  const start = [...key(id), 'version']
  return IDBKeyRange.bound(start, [...start, []])
}
export async function versions(id: MemoryKey): Promise<Version[]> {
  const entries = await access(false, (s) => s.getAllKeys(range(id)))
  return entries.reverse().map((k) => {
    const [, , , time, token, label] = k as [string, string, string, number, string, string]
    return { time, id: token, label }
  })
}
export const checkpoint = (id: MemoryKey, v: Version, original: Snapshot) =>
  access(true, (s) => s.add(original, versionKey(id, v)))
export const dropVersion = (id: MemoryKey, v: Version) => access(true, (s) => s.delete(versionKey(id, v)))
export const readVersion = (id: MemoryKey, v: Version): Promise<Snapshot | undefined> =>
  access(false, (s) => s.get(versionKey(id, v)))
async function copyVersions(from: MemoryKey, to: MemoryKey) {
  const db = await open()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('threads', 'readwrite'),
      store = tx.objectStore('threads')
    const cursor = store.openCursor(range(from))
    cursor.onsuccess = () => {
      const c = cursor.result
      if (!c) return
      store.put(c.value, [...key(to), ...(c.key as IDBValidKey[]).slice(2)])
      c.continue()
    }
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}

export async function pdfKey(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))
  return 'pdf:' + Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
}
export async function thread(id: MemoryKey, update?: (previous: RecordItem[]) => RecordItem[]) {
  const db = await open()
  return new Promise<RecordItem[]>((resolve, reject) => {
    const tx = db.transaction('threads', update ? 'readwrite' : 'readonly')
    const store = tx.objectStore('threads')
    const request = store.get(key(id))
    let result: RecordItem[]
    request.onsuccess = () => {
      result = request.result || []
      if (update) {
        result = update(result)
        if (result.length) store.put(result, key(id))
        else store.delete(key(id))
      }
    }
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(tx.error)
  })
}
export async function eraseCV(id: string) {
  const db = await open()
  const tx = db.transaction('threads', 'readwrite')
  tx.objectStore('threads').delete(IDBKeyRange.bound(['cv:' + id], ['cv:' + id, []]))
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
export async function recordUndo(ref: ChangeRef, back: boolean) {
  if (!(await preferences(ref)).logging) return
  const { event } = ref
  return thread(ref, (items) => {
    if (!items.some((i) => i.id === event.id)) return items
    return [
      ...items,
      {
        ...event,
        id: uid(),
        time: Date.now(),
        text: back ? 'Geri alındı' : 'Yeniden uygulandı',
        diff: back ? event.diff?.map((d) => ({ ...d, before: d.after, after: d.before })) : event.diff,
      },
    ]
  })
}
// Branch a saved PDF at this point in its history. Later edits stay with the new document.
export async function savedCopy(from: string, to: string, account: string) {
  const source = { document: from, account },
    target = { document: to, account }
  const prefs = await preferences(source)
  if (from !== to) {
    const existing = await access(false, (s) => s.get([...key(target), 'prefs']))
    if (!existing) await setPreferences(target, prefs)
    if (prefs.snapshots && existing?.snapshots !== false) await copyVersions(source, target)
    if (existing?.logging === false) return
  }
  if (!prefs.logging) return
  const original = await thread(source)
  if (!original.length) return
  const saved: RecordItem = {
    id: uid(),
    time: Date.now(),
    scope: 'save',
    label: 'PDF',
    role: 'event',
    local: true,
    text: 'PDF kopyası kaydedildi',
  }
  await thread({ document: from, account }, (items) => [...items, saved])
  if (from !== to)
    await thread({ document: to, account }, (items) => {
      const seen = new Set(items.map((i) => i.id))
      return [...items, ...original.filter((i) => !seen.has(i.id)), saved].sort((a, b) => a.time - b.time)
    })
}

export function contextHistory(items: RecordItem[], scope: string) {
  return items
    .filter((m) => m.scope === scope && !m.local && !m.noContext)
    .slice(-6)
    .map(({ role, text, diff }) => ({
      role: role === 'user' ? 'user' : 'assistant',
      text:
        role === 'event'
          ? [text, ...(diff || []).map((d) => d.field + ' → ' + (d.after || 'silindi'))]
              .join('\n')
              .slice(0, 1200)
          : text,
    }))
}
export function cvDiff(a: CV, b: CV) {
  const changes: Difference[] = []
  function add(field: string, before = '', after = '') {
    if (before !== after) changes.push({ field, before, after })
  }
  const labels = {
    first: 'Ad',
    last: 'Soyad',
    role: 'Unvan',
    email: 'E-posta',
    phone: 'Telefon',
    location: 'Konum',
    site: 'Web',
    linkedin: 'LinkedIn',
  }
  for (const [k, label] of Object.entries(labels)) {
    const field = k as keyof typeof labels
    add(label, a.profile[field], b.profile[field])
  }
  const design = (c: CV) =>
    [
      styleOf(c).name,
      fonts[c.font],
      c.color || 'Varsayılan renk',
      c.density,
      c.photo ? 'Fotoğraf açık' : 'Fotoğraf kapalı',
    ].join(' · ')
  add('Tasarım', design(a), design(b))
  const order = (cv: CV) => cv.sections.map((s) => s.id).join()
  if (order(a) !== order(b))
    add('Bölümler', a.sections.map((s) => s.title).join(' · '), b.sections.map((s) => s.title).join(' · '))
  function content(s?: Section) {
    return s
      ? [
          s.title,
          s.text,
          ...s.entries.map((e) =>
            [[e.title, e.org, e.date].filter(Boolean).join(' · '), e.text].filter(Boolean).join('\n'),
          ),
        ]
          .filter(Boolean)
          .join('\n')
      : ''
  }
  for (const id of new Set([...a.sections, ...b.sections].map((s) => s.id))) {
    const next = b.sections.find((s) => s.id === id),
      prev = a.sections.find((s) => s.id === id)
    const label = next?.title || prev?.title || 'Bölüm'
    if (!next || !prev) {
      add(label, content(prev), content(next))
      continue
    }
    add(label + ' · Başlık', prev.title, next.title)
    add(label, prev.text, next.text)
    const ids = prev.entries.map((e) => e.id)
    if (
      ids.length === next.entries.length &&
      next.entries.every((e) => ids.includes(e.id)) &&
      ids.some((k, i) => next.entries[i].id !== k)
    )
      add(
        label + ' · Sıra',
        prev.entries.map((e) => e.title).join('\n'),
        next.entries.map((e) => e.title).join('\n'),
      )
    for (const key of new Set([...ids, ...next.entries.map((e) => e.id)])) {
      const was = prev.entries.find((e) => e.id === key),
        now = next.entries.find((e) => e.id === key)
      const title = label + ' · ' + (now?.title || was?.title || 'Kayıt')
      for (const name of ['title', 'org', 'date', 'text'] as const) {
        const field = { title: 'Başlık', org: 'Kurum', date: 'Tarih', text: 'Açıklama' }[name]
        add(title + ' · ' + field, was?.[name], now?.[name])
      }
    }
  }
  return changes
}
export function pdfDiff(view: Preview, lines: Line[]): Difference[] {
  return lines.map((l) => {
    const old = view.lines.find((a) => a.ids.includes(l.ids[0]))
    function describe(r?: Line) {
      if (!r || !r.text) return ''
      return (
        r.text +
        '\n' +
        [
          r.size + ' pt',
          r.bold ? 'Kalın' : 'Normal',
          r.color,
          '(' + Math.round(r.x) + ', ' + Math.round(r.y) + ')',
        ].join(' · ')
      )
    }
    return {
      field: old ? (l.text ? 'Satır düzenlendi' : 'Satır silindi') : 'Satır eklendi',
      before: describe(old),
      after: describe(l),
    }
  })
}
