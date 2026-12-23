import { fonts, templates, uid, type CV, type Section } from './model'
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
  diff?: Difference[]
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
  const original = await thread({ document: from, account })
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
    .filter((m) => m.scope === scope && !m.local)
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
      templates.find((t) => t.id === c.template)?.name,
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
