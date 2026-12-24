import type { CV } from './model'
import { hasContent, twoColumns, entryVisible, photoFree } from './model'
import { contactHref } from './pdfLinks'

export type Address = { section: string; entry?: string; field: string }
export type Rect = { left: number; top: number; right: number; bottom: number }
export type Segment = {
  at: Address
  text: string
  rect: Rect
  href?: string
  hit?: Rect[]
  overflow?: boolean
  orphan?: boolean
  heading?: boolean
}
export type Source = { pages: Segment[][]; overflow: boolean }
export type Printed = {
  plain: string
  rows: { text: string; box: Rect; order: number }[]
  links: { uri: string; box: Rect }[]
  linkError: boolean
}
export type Finding = {
  code: string
  title: string
  detail: string
  at: Address
  page: number
  block: boolean
}
export type Report = { findings: Finding[]; text: string[]; checked: number; links: number }
export type Proof = { cv: CV; bytes: Uint8Array; report: Report }
export const person = (field: string): Address => ({ section: 'person', field })
const same = (a: Address, b: Address) => a.section === b.section && a.field === b.field && a.entry === b.entry
const key = (s: string) =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/[\p{M}\s\u00ad\u200b•]/gu, '')
const excerpt = (text: string) => '“' + text.trim().slice(0, 58) + (text.trim().length > 58 ? '…' : '') + '”'
const includes = (b: Rect, x: number, y: number, pad = 0.003) =>
  b.left - pad <= x && x <= b.right + pad && b.top - pad <= y && y <= b.bottom + pad
const around = (r: Rect, p: Rect) => includes(r, (p.left + p.right) / 2, (p.top + p.bottom) / 2)
const shown = (b: Rect) =>
  b.left >= -0.002 &&
  b.top >= -0.002 &&
  b.right <= 1.002 &&
  b.bottom <= 1.002 &&
  b.left < b.right &&
  b.top < b.bottom
const fake =
  /\bexample\.(?:com|net|org)\b|\.example\b|\b(?:yourname|lorem ipsum|ad soyad|email@domain\.com|örnek şirket)\b|555\D*010\D*24\D*68/i
function invalidDate(value: string) {
  const years = value.match(/\b(?:19|20)\d{2}\b/g)?.map(Number) ?? []
  const months = [...value.matchAll(/(?:^|\D)(\d{1,2})[./]((?:19|20)\d{2})\b/g)].map((m) => +m[1])
  return (
    months.some((n) => n < 1 || n > 12) ||
    (years.length === 2 &&
      (years[0] > years[1] || (years[0] === years[1] && months.length === 2 && months[0] > months[1])))
  )
}
const names: Record<string, string> = {
  email: 'E-posta',
  phone: 'Telefon',
  site: 'Portfolyo',
  linkedin: 'LinkedIn',
  text: 'Proje',
}
export function analyze(cv: CV, source: Source, printed: Printed[]): Report {
  const findings: Finding[] = []
  const segments = source.pages.flat()
  let checked = 0,
    links = 0
  function add(code: string, title: string, detail: string, at: Address, page = 0, block = false) {
    if (!findings.some((f) => f.code === code && f.page === page && same(f.at, at)))
      findings.push({ code, title, detail, at, page, block })
  }
  const p = cv.profile
  if (!p.first.trim() && !p.last.trim())
    add('name', 'Ad ve soyad eksik', 'Başvuruda görünecek adınızı ekleyin.', person('first'))
  if (!p.email.trim() && !p.phone.trim())
    add('contact', 'İletişim bilgisi yok', 'E-posta veya telefon ekleyin.', person('email'))
  for (const field of ['email', 'phone', 'site', 'linkedin'] as const) {
    const value = p[field].trim()
    if (!value) continue
    if (
      field === 'phone'
        ? !/^[+\d() .-]+$/.test(value) || !/^(\d{7,15})$/.test(value.replace(/\D/g, ''))
        : !contactHref(field, value)
    )
      add(
        'format',
        names[field] + ' biçimini kontrol edin',
        excerpt(value) + ' geçerli görünmüyor.',
        person(field),
      )
  }
  if (key(p.first + p.last) === 'denizaydin')
    add('example', 'Örnek ad hâlâ CV’de', 'Deniz Aydın örnek taslağın adıdır.', person('first'))
  if (p.photo === '/deniz.png' && cv.photo && !photoFree(cv.template))
    add(
      'photo',
      'Örnek fotoğraf kullanılıyor',
      'Kendi fotoğrafınızı seçin veya fotoğrafı kapatın.',
      person('photo'),
    )
  const expected: { at: Address; text: string }[] = []
  for (const [field, text] of Object.entries(p))
    if (field !== 'photo' && text.trim()) expected.push({ at: person(field), text })
  for (const s of cv.sections.filter(hasContent)) {
    for (const field of ['title', 'text'] as const)
      if (s[field].trim()) expected.push({ at: { section: s.id, field }, text: s[field] })
    for (const e of s.entries.filter(entryVisible)) {
      const at = { section: s.id, entry: e.id, field: 'date' }
      if ((!e.date.trim() && ['jobs', 'school'].includes(s.id)) || invalidDate(e.date))
        add(
          'date',
          'Tarihi kontrol edin',
          e.date
            ? excerpt(e.date) + ' sırasını ve ayları kontrol edin.'
            : excerpt(e.title || e.org) + ' için tarih eklenmemiş.',
          at,
          Math.max(
            0,
            source.pages.findIndex((pg) => pg.some((t) => t.at.entry === e.id)),
          ),
        )
      for (const field of ['title', 'org', 'date', 'text'] as const)
        if (e[field].trim()) expected.push({ at: { ...at, field }, text: e[field] })
    }
  }
  const first = segments[0]?.at ?? person('first')
  if (printed.length !== source.pages.length)
    add(
      'count',
      'Sayfa sayısı değişti',
      'Editörde ' + source.pages.length + ', PDF’de ' + printed.length + ' sayfa var.',
      first,
      0,
      true,
    )
  for (const { at, text } of expected) {
    const parts = segments.filter((s) => same(s.at, at))
    const visible = at.section === 'person' ? (parts[0]?.text ?? '') : parts.map((s) => s.text).join('')
    const page = Math.max(
      0,
      source.pages.findIndex((pg) => pg.some((s) => same(s.at, at))),
    )
    if (fake.test(text) || ['Pusula Finans', 'Sepet Teknoloji', 'Form Stüdyo'].includes(text.trim()))
      add('example', 'Örnek bilgi kalmış olabilir', excerpt(text) + ' size ait mi?', at, page)
    if (
      key(visible.replace(/https:\/\/github\.com\//g, 'github.com/')) !==
      key(text.replace(/https:\/\/github\.com\//g, 'github.com/'))
    )
      add(
        'source',
        'Alan sayfaya tam aktarılmadı',
        excerpt(text) + ' ile baskı düzeni farklı.',
        at,
        page,
        true,
      )
  }
  const pagesForEntry = new Map<string, number>()
  for (const [page, pdf] of printed.entries()) {
    const fields = source.pages[page] ?? []
    const fallback = fields[0]?.at ?? source.pages[page - 1]?.at(-1)?.at ?? first
    if (!pdf.plain.trim())
      add(
        'blank',
        'Boş veya okunamayan sayfa',
        'PDF’den metin alınamadı. İçerik ve sayfa düzenini kontrol edin.',
        fallback,
        page,
        true,
      )
    if (pdf.linkError)
      add(
        'annotations',
        'Bağlantılar okunamadı',
        'Bu sayfadaki tıklama alanları doğrulanamadı.',
        fields.find((s) => s.href)?.at ?? fallback,
        page,
      )
    const raw = key(pdf.plain)
    const spaced = pdf.plain
      .split('\n')
      .filter((line) => /(?:\p{L}[ \t]+){3,}\p{L}/u.test(line))
      .map(key)
    let previous = -1
    const positions: { s: Segment; order: number; top: number }[] = []
    for (const s of fields) {
      const { text, at } = s
      if (s.overflow)
        add('overflow', 'Sayfaya sığmayan içerik', excerpt(text) + ' baskı sınırını aşıyor.', at, page, true)
      if (s.orphan)
        add(
          'orphan',
          'Başlık tek başına kaldı',
          excerpt(text) + ' altındaki içerik bir sonraki sayfada.',
          at,
          page,
        )
      if (at.entry) {
        const earlier = pagesForEntry.get(at.entry)
        if (earlier !== undefined && page !== earlier)
          add(
            'split-entry',
            'Kayıt iki sayfaya bölündü',
            'Aynı kaydın devamı bu sayfada. Aralığı daraltmayı deneyin.',
            { ...at, field: 'text' },
            page,
          )
        pagesForEntry.set(at.entry, page)
      }
      const matches = pdf.rows.filter((row) => around(s.rect, row.box)).sort((a, b) => a.order - b.order)
      const local = matches.map((m) => m.text).join(' ')
      const needle = key(text)
      if (needle) {
        checked++
        const sameLine = pdf.rows.some(
          (r) =>
            Math.abs((r.box.top + r.box.bottom - s.rect.top - s.rect.bottom) / 2) <
              (s.rect.bottom - s.rect.top) / 2 + 0.005 && key(r.text).includes(needle),
        )
        if (!key(local).includes(needle) && (!raw.includes(needle) || (!matches.length && !sameLine))) {
          add(
            'missing',
            'PDF metninde fark var',
            excerpt(text) + ' bu sayfada tam olarak eşleşmedi. Düz metni inceleyin.',
            at,
            page,
          )
        }
        if (matches.length) {
          const order = matches[0].order
          if (s.heading && previous > order)
            add('order', 'Bölüm sırası değişiyor', excerpt(text) + ' farklı sırada okunabilir.', at, page)
          if (s.heading) previous = order
          positions.push({ s, order, top: s.rect.top })
        }
        if (needle.length >= 5) {
          const tracked = spaced.indexOf(needle)
          if (tracked >= 0) {
            spaced.splice(tracked, 1)
            add(
              'tracking',
              'Harfler ayrı okunabiliyor',
              excerpt(text) + ' düz metinde aralıklı görünüyor.',
              at,
              page,
            )
          }
          const byLine = new Map<number, string>()
          for (const r of matches) {
            const y = Math.round(r.box.bottom * 400)
            byLine.set(y, (byLine.get(y) ?? '') + key(r.text))
          }
          const rows = [...byLine.values()]
          for (const word of text.split(/\s+/).filter((t) => t.length > 7)) {
            const parts = key(word)
            if (rows.length > 1 && !rows.some((r) => r.includes(parts)) && rows.join('').includes(parts)) {
              add(
                'word',
                'Satıra bölünen sözcük',
                excerpt(word) + ' birden fazla satıra yayılıyor.',
                at,
                page,
              )
              break
            }
          }
        }
      }
      const target = contactHref(
        at.section === 'person' ? at.field : at.entry && ['org', 'text'].includes(at.field) ? 'project' : '',
        text,
      )
      if ((s.href || target) && !pdf.linkError) {
        const zones = s.hit?.length ? s.hit : [s.rect]
        const ok =
          !!s.href &&
          (!target || target === s.href) &&
          zones.every((z) =>
            pdf.links.some(
              (l) =>
                l.uri === s.href &&
                shown(l.box) &&
                around(l.box, z) &&
                l.box.left <= z.left + 0.008 &&
                l.box.right >= z.right - 0.008 &&
                l.box.bottom - l.box.top <= Math.max(0.045, (s.rect.bottom - s.rect.top) * 1.25) &&
                l.box.right - l.box.left <= s.rect.right - s.rect.left + 0.025,
            ),
          )
        if (ok) links++
        else
          add(
            'link',
            (names[at.field] ?? 'Web') + ' bağlantısı kontrol edilmeli',
            excerpt(text) + ' için doğru hedefte bir tıklama alanı bulunamadı.',
            at,
            page,
          )
      }
    }
    if (twoColumns(cv.template)) {
      const ordered = positions.sort((a, b) => a.order - b.order)
      const reset = ordered.find(
        (item, i) =>
          i > 0 &&
          item.top + 0.15 < ordered[i - 1].top &&
          Math.abs(item.s.rect.left - ordered[i - 1].s.rect.left) > 0.12,
      )
      if (reset)
        add(
          'columns',
          'İki sütunun okuma sırasını inceleyin',
          'PDF’de ' +
            excerpt(reset.s.text) +
            ' önceki sütunun ardından okunuyor. Düz metni veya Yalın’ı karşılaştırın.',
          reset.s.at,
          page,
        )
    }
  }
  if (source.overflow && !findings.some((f) => f.code === 'overflow'))
    add(
      'overflow',
      'Bir alan sayfaya sığmıyor',
      'Daha dar aralık veya kısa bir metin deneyin.',
      first,
      0,
      true,
    )
  const rank = (f: Finding) =>
    f.block
      ? 0
      : ['format', 'contact', 'name', 'link', 'date', 'missing', 'orphan', 'split-entry'].includes(f.code)
        ? 1
        : 2
  findings.sort((a, b) => rank(a) - rank(b) || a.page - b.page)
  return { findings, text: printed.map((p) => p.plain), checked, links }
}
