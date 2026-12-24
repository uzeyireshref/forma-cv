import { entry, section, uid, fonts, stylesFor, photoFree, type CV, type Entry } from './model'
import type { Line, Preview } from './pdf'

type Row = Record<string, unknown>
const profileKeys = ['first', 'last', 'role', 'email', 'phone', 'location', 'site', 'linkedin'] as const
const entryKeys = ['title', 'org', 'date', 'text'] as const
function check(
  valid: unknown,
  message = 'Öneri güvenli şekilde uygulanamadı. Daha belirgin bir değişiklik isteyin.',
): asserts valid {
  if (!valid) throw Error(message)
}
function row(value: unknown): Row {
  check(value && typeof value === 'object' && !Array.isArray(value))
  return value as Row
}
function only(value: Row, allowed: readonly string[]) {
  check(Object.keys(value).every((k) => allowed.includes(k)))
}
function str(value: unknown, limit = 12000) {
  check(typeof value === 'string' && value.length <= limit && !value.includes('\0'))
  return value.replace(/\r\n?/g, '\n')
}
function color(value: unknown) {
  const hex = str(value, 7)
  check(/^#[a-fA-F0-9]{6}$/.test(hex))
  return hex
}
function fields<K extends string>(to: Record<K, string>, source: unknown, keys: readonly K[]) {
  const from = row(source)
  only(from, keys)
  check(Object.keys(from).length)
  for (const key of keys) if (Object.hasOwn(from, key)) to[key] = str(from[key], key === 'text' ? 12000 : 600)
}
function newEntry(data: unknown): Entry {
  const item = entry()
  fields(item, data, entryKeys)
  check(item.org.trim() || item.title.trim() || item.text.trim())
  return item
}
function order<T extends { id: string }>(items: T[], ids: unknown) {
  check(Array.isArray(ids) && ids.length === items.length && new Set(ids).size === ids.length)
  return ids.map((id) => {
    const match = items.find((item) => item.id === id)
    check(match)
    return match
  })
}
export function parseReply(source: string) {
  const body = source
    .trim()
    .replace(/^\x60{3}(?:json)?\s*/i, '')
    .replace(/\s*\x60{3}$/, '')
  let parsed
  try {
    parsed = JSON.parse(body)
  } catch {
    if (!/^[{[]/.test(body) && body.length <= 4000) return { message: body, changes: [] as Row[] }
    throw Error('Yanıt okunamadı. Belge değişmedi. Daha kısa bir düzenleme isteyin.')
  }
  const obj = row(parsed)
  check(Array.isArray(obj.changes) && obj.changes.length <= 80)
  return { message: str(obj.message, 6000), changes: obj.changes.map(row) }
}
export function cvContext(cv: CV, scope: string) {
  const design = {
    template: cv.template,
    color: cv.color,
    font: cv.font,
    density: cv.density,
    photo: cv.photo,
    hasPhoto: !!cv.profile.photo,
    templates: stylesFor(cv).map(({ id, name, description, color, layout }) => ({
      id,
      name: layout ? 'PDF layout' : name,
      description,
      color,
      supportsPhoto: !photoFree(id),
    })),
    fonts,
  }
  const profile = Object.fromEntries(profileKeys.map((k) => [k, cv.profile[k]]))
  if (scope === 'all') return { scope, profile, sections: cv.sections, design }
  if (scope === 'profile') return { scope, profile }
  if (scope === 'design') return { scope, design }
  if (scope.startsWith('entry/')) {
    const key = scope.slice(6)
    const parent = cv.sections.find((s) => s.entries.some((e) => e.id === key))
    check(parent)
    return {
      scope: 'entry',
      section: {
        id: parent.id,
        title: parent.title,
        kind: parent.kind,
        entries: parent.entries.filter((e) => e.id === key),
      },
    }
  }
  const section = cv.sections.find((s) => s.id === scope)
  check(section)
  return { scope, section }
}
export function proposeCV(base: CV, scope: string, changes: Row[]) {
  const cv = structuredClone(base)
  const notes = new Set<string>()
  for (const change of changes) {
    const { op, id } = change
    check(
      scope === 'all' ||
        (scope.startsWith('entry/')
          ? op === 'entry' && change.entryId === scope.slice(6)
          : scope === 'design' || scope === 'profile'
            ? op === scope
            : id === scope &&
              ['section', 'addEntry', 'entry', 'removeEntry', 'entryOrder'].includes(String(op))),
      'Öneri seçtiğiniz alanın dışına çıkıyor. Hiçbir değişiklik yapılmadı.',
    )
    if (op === 'profile') {
      only(change, ['op', 'fields'])
      fields(cv.profile, change.fields, profileKeys)
      notes.add('Kişisel bilgiler')
    } else if (op === 'design') {
      only(change, ['op', 'template', 'color', 'font', 'density', 'photo'])
      if ('template' in change) {
        const t = stylesFor(cv).find((t) => t.id === change.template)
        check(t)
        if (t.id !== cv.template) cv.color = ''
        cv.template = t.id
      }
      if ('color' in change) cv.color = color(change.color)
      if ('font' in change) {
        const f = change.font
        check(typeof f === 'number' && Number.isInteger(f) && f >= 0 && f < fonts.length)
        cv.font = f
      }
      if ('density' in change) {
        const d = change.density
        check(d === 0.9 || d === 1 || d === 1.1)
        cv.density = d
      }
      if ('photo' in change) {
        check(typeof change.photo === 'boolean')
        cv.photo = change.photo
      }
      notes.add('Tasarım')
    } else if (op === 'order') {
      only(change, ['op', 'ids'])
      cv.sections = order(cv.sections, change.ids)
      notes.add('Bölüm sırası')
    } else if (op === 'addSection') {
      const { kind } = change
      check(kind === 'jobs' || kind === 'summary' || kind === 'list')
      const s = section(uid(), str(change.title, 120).trim(), kind)
      check(s.title)
      if (kind === 'jobs') {
        only(change, ['op', 'title', 'kind', 'entries'])
        check(Array.isArray(change.entries) && change.entries.length <= 50)
        s.entries = change.entries.map(newEntry)
      } else {
        only(change, ['op', 'title', 'kind', 'text'])
        s.text = str(change.text)
      }
      cv.sections.push(s)
      notes.add('Yeni bölüm · ' + s.title)
    } else {
      const s = cv.sections.find((item) => item.id === id)
      check(s)
      if (op === 'removeSection') {
        only(change, ['op', 'id'])
        if (['about', 'jobs', 'school', 'skills', 'lang', 'cert'].includes(s.id)) {
          s.entries = []
          s.text = ''
        } else cv.sections = cv.sections.filter((item) => item !== s)
        notes.add('Kaldırılacak bölüm · ' + s.title)
        continue
      }
      notes.add(s.title)
      if (op === 'section') {
        only(change, ['op', 'id', 'title', 'text'])
        if ('title' in change) {
          s.title = str(change.title, 120).trim()
          check(s.title)
        }
        if ('text' in change) {
          check(s.kind !== 'jobs')
          s.text = str(change.text)
        }
      } else {
        check(s.kind === 'jobs')
        if (op === 'addEntry') {
          only(change, ['op', 'id', 'fields', 'index'])
          const index = change.index ?? s.entries.length
          check(
            typeof index === 'number' && Number.isInteger(index) && index >= 0 && index <= s.entries.length,
          )
          s.entries.splice(index, 0, newEntry(change.fields))
        } else if (op === 'entryOrder') {
          only(change, ['op', 'id', 'ids'])
          s.entries = order(s.entries, change.ids)
        } else {
          const item = s.entries.find((e) => e.id === change.entryId)
          check(item)
          if (op === 'removeEntry') {
            only(change, ['op', 'id', 'entryId'])
            notes.add('Kaldırılacak kayıt · ' + (item.title || item.org))
            s.entries = s.entries.filter((e) => e !== item)
          } else {
            check(op === 'entry')
            only(change, ['op', 'id', 'entryId', 'fields'])
            fields(item, change.fields, entryKeys)
          }
        }
      }
    }
  }
  return { cv, notes: Array.from(notes) }
}

export function pdfContext(view: Preview, page: number, scope: string, edit?: Line) {
  const lines = (edit ? [edit] : view.lines)
    .map(({ text, x, y, size, color, bold, width }, index) => ({
      index,
      text,
      x,
      y,
      size,
      color,
      bold,
      width,
    }))
    .filter((l) => scope === 'page' || String(l.index) === scope)
  check(scope === 'page' || lines.length === 1)
  return {
    scope: scope === 'page' ? 'page' : 'line',
    page: page + 1,
    width: view.width,
    height: view.height,
    lines,
  }
}
export function proposePDF(view: Preview, scope: string, changes: Row[], edit?: Line) {
  const used = new Set<number>()
  check(changes.length <= 40, 'Tek seferde en fazla 40 satır düzenleyebilirsiniz.')
  return changes.map((change) => {
    const { op, index } = change
    let line: Line
    if (op === 'line') {
      only(change, ['op', 'index', 'text', 'x', 'y', 'bold', 'size', 'color'])
      check(typeof index === 'number' && Number.isInteger(index) && !used.has(index))
      check(scope === 'page' || String(index) === scope, 'Öneri seçtiğiniz satırın dışına çıkıyor.')
      const original = (edit ? [edit] : view.lines)[index]
      check(original)
      used.add(index)
      line = { ...original }
    } else {
      check(op === 'insert' && scope === 'page' && !edit)
      only(change, ['op', 'text', 'x', 'y', 'bold', 'size', 'color'])
      check(typeof change.x === 'number' && typeof change.y === 'number')
      line = { x: 0, y: 0, size: 11, bold: false, color: '#222222', ids: [], width: 0, text: '' }
    }
    if ('text' in change) line.text = str(change.text, 4000)
    check(line.ids.length || line.text.trim())
    if ('color' in change) line.color = color(change.color)
    if ('bold' in change) {
      check(typeof change.bold === 'boolean')
      line.bold = change.bold
    }
    for (const key of ['x', 'y', 'size'] as const) {
      const value = key in change ? change[key] : line[key]
      check(
        typeof value === 'number' &&
          Number.isFinite(value) &&
          value >= (key === 'size' ? 1 : 0) &&
          value <= (key === 'size' ? 300 : key === 'x' ? view.width : view.height),
      )
      line[key] = value
    }
    return line
  })
}
