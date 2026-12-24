import type { CV, Entry, Section } from './model'
import type { Line, Preview } from './pdf'
import { contextHistory, pdfDiff, type Difference, type Preferences, type RecordItem } from './memory'
import { sameLine } from './pdfIdentity'

const hidden = '[GİZLİ]'
const personal = ['first', 'last', 'email', 'phone', 'location', 'site', 'linkedin'] as const
export function masker(cv: CV | undefined, terms: string) {
  const words = [...terms.split('\n'), ...(cv ? personal.map((k) => cv.profile[k]) : [])]
    .map((w) => w.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
  const pattern = words.length
    ? new RegExp(words.map((w) => w.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&')).join('|'), 'giu')
    : undefined
  return (s: string) => {
    let out = s.replace(
      /[^\s@]+@[^\s@]+\.[^\s@]+|(?:https?:\/\/|www\.)\S+|\+?\d(?:[\s().-]*\d){7,}/giu,
      hidden,
    )
    if (pattern) out = out.replace(pattern, hidden)
    return out
  }
}

export function outgoing(
  context: object,
  prompt: string,
  log: RecordItem[],
  scope: string,
  p: Preferences,
  mask: (s: string) => string,
) {
  const history = p.shareHistory && !p.mask ? contextHistory(log, scope) : []
  const clean = (v: unknown, k = ''): unknown => {
    if (typeof v === 'string') return ['id', 'kind', 'scope', 'color', 'template'].includes(k) ? v : mask(v)
    if (Array.isArray(v)) return v.map((item) => clean(item))
    if (typeof v === 'object' && v)
      return Object.fromEntries(Object.entries(v).map(([key, value]) => [key, clean(value, key)]))
    return v
  }
  return {
    prompt: p.mask ? mask(prompt.trim()) : prompt.trim(),
    context: p.mask ? clean(context) : context,
    history,
  }
}
export type Choice = Difference & { locked: string; checked: boolean }
type Mask = (s: string) => string
function guard(before: string, after: string, p: Preferences, mask: Mask) {
  if (p.mask && (mask(before) !== before || after.includes(hidden) || mask(after) !== after))
    return 'Gizli bilgi'
  const different = (pattern: RegExp) =>
    JSON.stringify(before.match(pattern)) !== JSON.stringify(after.match(pattern))
  if (
    p.date &&
    different(/\b(?:(?:\d{1,2}[./-]){0,2}(?:19|20)\d\d(?:[./-]\d{1,2}){0,2}|(?:0?[1-9]|1[012])[./]\d{2})\b/g)
  )
    return 'Tarih'
  if (p.numbers && different(/[-+%]?\p{N}+(?:[.,]\p{N}+)*(?:[ \t]?[%×xX])?/gu)) return 'Sayı'
  return ''
}
const entryText = (e: Entry) => [e.title, e.org, e.date, e.text].filter(Boolean).join('\n')
const sectionText = (s: Section) => [s.title, s.text, ...s.entries.map(entryText)].filter(Boolean).join('\n')
export function reviewCV(base: CV, next: CV, p: Preferences, mask: Mask, excluded: number[] = []) {
  const choices: Choice[] = []
  const cv = structuredClone(base)
  function choose<T extends string | boolean | number>(
    field: string,
    a: T,
    b: T,
    lock = '',
    design = false,
  ): T {
    if (a === b) return a
    const before = String(a),
      after = String(b)
    const locked = lock || (!design ? guard(before, after, p, mask) : '')
    const checked = !locked && !excluded.includes(choices.length)
    choices.push({ field, before, after, locked, checked })
    return checked ? b : a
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
  for (const k of Object.keys(labels) as (keyof typeof labels)[]) {
    cv.profile[k] = choose(
      labels[k],
      base.profile[k],
      next.profile[k],
      k === 'role' ? (p.role ? 'Unvan' : '') : p.mask ? 'Gizli bilgi' : '',
    )
  }
  cv.template = choose('Şablon', base.template, next.template, '', true)
  cv.color = choose('Renk', base.color, next.color, '', true)
  cv.density = choose('Yoğunluk', base.density, next.density, '', true)
  cv.photo = choose('Fotoğraf', base.photo, next.photo, '', true)
  cv.font = choose('Yazı tipi', base.font, next.font, '', true)
  function protectedEntry(e: Entry) {
    return p.org && e.org ? 'Kurum' : p.role && e.title ? 'Unvan' : p.date && e.date ? 'Tarih' : ''
  }
  // Compare the validated result by stable ID. New records and deletions
  // are atomic. Reordering never depends on display names being unique.
  function merge<T extends Entry | Section>(
    from: T[],
    to: T[],
    label: string,
    describe: (v: T) => string,
    protect: (v: T) => string,
    edit: (a: T, b: T) => T,
  ): T[] {
    const old = new Map(from.map((v) => [v.id, v])),
      fresh = new Map(to.map((v) => [v.id, v]))
    const common = from.filter((v) => fresh.has(v.id)),
      ordered = to.filter((v) => old.has(v.id))
    let reorder = false
    if (common.some((v, i) => ordered[i].id !== v.id)) {
      const names = (values: T[]) => values.map((v) => v.title).join(' · ')
      reorder = !excluded.includes(choices.length)
      choices.push({
        field: label + ' · Sıra',
        before: names(common),
        after: names(ordered),
        locked: '',
        checked: reorder,
      })
    }
    const items: T[] = []
    for (const item of from) {
      const change = fresh.get(item.id)
      if (change) items.push(edit(item, change))
      else if (choose(label + ' · Sil', describe(item), '', protect(item))) items.push(item)
    }
    if (reorder) {
      const lookup = new Map(items.map((item) => [item.id, item]))
      let index = 0
      items.forEach((item, i) => {
        if (fresh.has(item.id)) items[i] = lookup.get(ordered[index++].id)!
      })
    }
    to.forEach((item, i) => {
      if (!old.has(item.id) && choose(label + ' · Ekle', '', describe(item), protect(item)))
        items.splice(i, 0, item)
    })
    return items
  }
  cv.sections = merge(
    base.sections,
    next.sections,
    'Bölüm',
    sectionText,
    (s) => s.entries.map(protectedEntry).find(Boolean) || '',
    (a, b) => ({
      ...a,
      title: choose(a.title + ' · Başlık', a.title, b.title),
      text: choose(a.title, a.text, b.text),
      entries: merge(a.entries, b.entries, a.title, entryText, protectedEntry, (before, after) => {
        const prefix = (before.title || before.org || a.title) + ' · '
        return {
          ...before,
          title: choose(prefix + 'Unvan', before.title, after.title, p.role ? 'Unvan' : ''),
          org: choose(prefix + 'Kurum', before.org, after.org, p.org ? 'Kurum' : ''),
          date: choose(prefix + 'Tarih', before.date, after.date, p.date ? 'Tarih' : ''),
          text: choose(prefix + 'Açıklama', before.text, after.text),
        }
      }),
    }),
  )
  return { cv, choices, excluded, raw: next }
}

export function reviewPDF(
  view: Preview,
  raw: Line[],
  p: Preferences,
  mask: Mask,
  protectedRows: Line[],
  excluded: number[] = [],
) {
  const choices = pdfDiff(view, raw).map((diff, i) => {
    const change = raw[i],
      old = view.lines.find((l) => sameLine(l, change))
    const locked = protectedRows.some((row) => sameLine(change, row))
      ? 'Korumalı satır'
      : guard(old?.text || '', change.text, p, mask)
    return { ...diff, locked, checked: !locked && !excluded.includes(i) }
  })
  const lines = raw.filter((_, i) => choices[i].checked)
  return { choices, raw, lines, excluded, diff: pdfDiff(view, lines) }
}
