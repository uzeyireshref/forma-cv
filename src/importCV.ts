import { blank, entry, section, templates, uid, type CV, type Template, type Section } from './model'

export type Row = {
  text: string
  x: number
  y: number
  size: number
  width: number
  bold?: boolean
  color?: string
  serif?: boolean
}
export type SourcePage = {
  rows: Row[]
  width: number
  height: number
  photo?: string
  ocr?: boolean
  warning?: string
  features?: import('./detectLayout').Features
}
const groups: Record<string, string[]> = {
  contact: [
    'contact',
    'contact me',
    'contact information',
    'contact details',
    'personal information',
    'personal details',
    'iletişim',
    'iletişim bilgileri',
    'kişisel bilgiler',
    'əlaqə',
    'əlaqə məlumatları',
    'şəxsi məlumatlar',
  ],
  about: [
    'about',
    'about me',
    'professional profile',
    'profile',
    'personal statement',
    'summary',
    'professional summary',
    'career summary',
    'objective',
    'career objective',
    'executive summary',
    'hakkımda',
    'özet',
    'profil',
    'profesyonel özet',
    'kariyer hedefi',
    'kariyer özeti',
    'hakkında',
    'haqqımda',
    'xülasə',
    'məqsəd',
  ],
  jobs: [
    'experience',
    'work experience',
    'employment',
    'work history',
    'employment history',
    'professional experience',
    'career history',
    'relevant experience',
    'professional background',
    'experiences',
    'deneyim',
    'deneyimler',
    'iş deneyimi',
    'iş deneyimleri',
    'iş tecrübesi',
    'iş geçmişi',
    'deneyimlerim',
    'iş deneyimlerim',
    'profesyonel deneyim',
    'iş təcrübəsi',
    'iş təcrübəm',
    'təcrübə',
    'iş təcrübələri',
    'əmək fəaliyyəti',
  ],
  school: [
    'education',
    'education and training',
    'academic background',
    'academic qualifications',
    'education history',
    'eğitim',
    'öğrenim',
    'eğitim bilgileri',
    'öğrenim bilgileri',
    'eğitim geçmişi',
    'təhsil',
    'təhsilim',
    'təhsil məlumatları',
  ],
  skills: [
    'skills',
    'skills and abilities',
    'key skills',
    'professional skills',
    'technical skills',
    'technologies',
    'expertise',
    'core competencies',
    'competencies',
    'yetkinlikler',
    'beceriler',
    'yetenekler',
    'teknik beceriler',
    'teknik yetkinlikler',
    'bilgisayar bilgisi',
    'yeteneklerim',
    'bacarıqlar',
    'bacarıqlarım',
    'texniki bacarıqlar',
    'biliklər',
  ],
  lang: [
    'languages',
    'language skills',
    'language',
    'diller',
    'yabancı diller',
    'yabancı dil',
    'dil bilgisi',
    'dillər',
    'dil bilikləri',
  ],
  cert: [
    'certifications',
    'certificates',
    'licenses and certifications',
    'sertifika',
    'sertifikalar',
    'sertifikalarım',
    'kurslar ve sertifikalar',
    'sertifikatlar',
  ],
  projects: [
    'projects',
    'selected projects',
    'personal projects',
    'side projects',
    'portfolio',
    'projeler',
    'projelerim',
    'kişisel projeler',
    'layihələr',
    'şəxsi layihələr',
    'layihələrim',
  ],
  interests: [
    'interests',
    'hobbies',
    'hobbies and interests',
    'hobiler',
    'ilgi alanları',
    'ilgi alanlarım',
    'maraqlar',
    'hobbilər',
  ],
  extras: [
    'publications',
    'awards',
    'references',
    'achievements',
    'volunteer experience',
    'training',
    'honors and awards',
    'soft skills',
    'hard skills',
    'additional information',
    'links',
    'ödüller',
    'referanslar',
    'yayınlar',
    'başarılar',
    'ek bilgiler',
    'gönüllülük',
    'mükafatlar',
    'əlavə məlumat',
    'istinadlar',
  ],
}
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ı/g, 'i')
    .replace(/ə/g, 'e')
    .replace(/&/g, 'and')
    .replace(/[^a-z]/g, '')
const headings = new Map(
  Object.entries(groups).flatMap(([id, words]) => words.map((w) => [normalize(w), id] as const)),
)
export function heading(text: string) {
  if (text.length > 52 || /[\d@./]/.test(text)) return
  return headings.get(normalize(text))
}
const email = /[\w.+%-]+@[\w.-]+\.[a-z]{2,}/i
const url =
  /(?:https?:\/\/|www\.)[^\s|]+|(?:[\w-]+\.)+(?:com|org|net|dev|io|me|co|tr|az|uk|example|app|design|de)(?:\/[^\s|]*)?/i
const phone = /(?:\+\s*)?\(?\d(?:[\d ()-]{6,}\d)/
const digits = (s: string) => s.replace(/(\d) +(?=\d)/g, '$1')
function isDate(s: string) {
  const text = digits(s)
  return (
    text.length <= 50 &&
    /\b(?:19|20)\d{2}\b/.test(text) &&
    !/[@:]/.test(text) &&
    (/^[\d./ –—-]+$/.test(text) ||
      /[–—-]|present|current|günümüz|devam|hazırda|indi/i.test(text) ||
      /^[\p{L}]+\s+\d{4}$/u.test(text))
  )
}
function clean(text: string) {
  return text
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\ue000-\uf8ff\u200b\u00ad]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
const byPosition = (a: Row, b: Row) => Math.round(a.y) - Math.round(b.y) || a.x - b.x
function rowsOf(page: SourcePage) {
  const rows: Row[] = []
  for (const l of [...page.rows].sort(byPosition)) {
    const text = clean(l.text)
    if (
      !text ||
      /^(?:page|sayfa|səhifə)?\s*\d+\s*\/\s*\d+$/i.test(text) ||
      (l.y > page.height * 0.94 && /^\d+$/.test(text))
    )
      continue
    const prev = rows.at(-1),
      gap = prev ? l.x - prev.x - prev.width : 0
    if (
      prev &&
      Math.abs(l.y - prev.y) < 1.6 &&
      gap > -2 &&
      gap < Math.min(l.size, prev.size) * 0.78 &&
      !isDate(text)
    ) {
      prev.text += (gap > l.size * 0.14 && !/^[,.;:]/.test(text) ? ' ' : '') + text
      prev.width = l.x + l.width - prev.x
    } else rows.push({ ...l, text })
  }
  return rows
}
export function columns(page: SourcePage) {
  const rows = rowsOf(page)
  const titles = rows.filter((r) => heading(r.text))
  // A solid side rail also separates columns when only one heading is recognized.
  const rail = page.features?.rail
  if (rail && titles.length) {
    const boundary = (page.width * (rail.side === 'left' ? rail.width : 100 - rail.width)) / 100
    const start = Math.min(...titles.map((r) => r.y)) - 2
    const body = rows.filter((r) => r.y >= start)
    const left = body.filter((r) => r.x < boundary),
      right = body.filter((r) => r.x >= boundary)
    if (
      left.length &&
      right.length &&
      left.filter((r) => r.x + r.width > boundary + 8).length < Math.max(1, body.length * 0.12)
    )
      return [rows.filter((r) => r.y < start), left, right]
  }
  if (titles.length < 2) return [rows]
  const left = Math.min(...titles.map((r) => r.x))
  const right = Math.min(...titles.filter((h) => h.x > left + 0.18 * page.width).map((r) => r.x))
  if (!Number.isFinite(right) || right > page.width * 0.8) return [rows]
  const start = Math.min(...titles.map((t) => t.y)) - 2
  const body = rows.filter((r) => r.y >= start)
  const boundary = right - 9
  // Centered titles in a single column must not split the body.
  if (body.filter((r) => r.x < boundary && r.x + r.width > right + 12).length > body.length * 0.13)
    return [rows]
  return [
    rows.filter((r) => r.y < start),
    body.filter((r) => r.x < boundary),
    body.filter((r) => r.x >= boundary),
  ]
}
export const identity = (rows: Row[], height: number) =>
  rows
    .filter(
      (r) =>
        r.y < height * 0.31 &&
        !heading(r.text) &&
        !/^(?:cv|resume|curriculum vitae|özgeçmiş)$/i.test(r.text) &&
        !/[@\d:\/]/.test(r.text) &&
        /^[\p{L}][\p{L} .,'’\-]{1,64}$/u.test(r.text),
    )
    .sort((a, b) => b.size - a.size)[0]
export function pageBreaks(pages: SourcePage[]) {
  let lastEmail = '',
    lastName = ''
  return pages.map((page, i) => {
    const rows = rowsOf(page)
    const address = rows
      .map((l) => l.text.match(email)?.[0])
      .find(Boolean)
      ?.toLowerCase()
    const name = identity(rows, page.height)
    const nextName = name && name.size >= 16 ? normalize(name.text) : ''
    const newName = !!lastName && !!nextName && nextName !== lastName
    const looksLikeStart =
      !!name &&
      name.y < page.height * 0.18 &&
      name.text.trim().includes(' ') &&
      rows.filter((r) => heading(r.text)).length >= 2
    const split =
      !!i &&
      ((!!address && !!lastEmail && address !== lastEmail) ||
        (newName && (looksLikeStart || (!!address && !lastEmail))))
    if (split) lastEmail = ''
    if (address) lastEmail = address
    if (nextName && (split || !lastName)) lastName = nextName
    return split
  })
}
function contact(cv: CV, line: string) {
  let text = line.replace(
    /^(?:e-?mail|tel(?:efon)?|phone|mobile|e-posta|adres|location|ünvan|linkedin|github|web(?:site)?)\s*:\s*/i,
    '',
  )
  const p = cv.profile
  const take = (key: 'email' | 'phone' | 'site' | 'linkedin', value?: string) => {
    if (!value || (p[key] && p[key] !== value)) return
    p[key] = value
    text = text.replace(value, '').replace(/^[|·•,\s]+|[\s|·•,]+$/g, '')
  }
  take('email', text.match(email)?.[0])
  const num = text.match(phone)?.[0]
  if (num && !isDate(num) && num.replace(/\D/g, '').length >= 8) take('phone', num)
  for (const link of text.match(new RegExp(url.source, 'ig')) || [])
    take(/linkedin\./i.test(link) ? 'linkedin' : 'site', link)
  if (
    !p.location &&
    text.length < 70 &&
    /^(?:[\p{L} .'-]+,\s*[\p{L} .'-]+|baku|bakı|istanbul|İstanbul|ankara|izmir|İzmir|london|berlin)$/iu.test(
      text,
    )
  ) {
    p.location = text
    text = ''
  }
  return text
}
const strip = (s: string) => s.replace(/^[•·▪●◦‣–—*-]\s*/u, '').trim()
function list(id: string, rows: Row[]) {
  const lines: { row: Row; text: string }[] = []
  for (const row of rows) {
    if (
      id === 'lang' &&
      /proficiency|native|fluent|intermediate|advanced|beginner|ana dil|bilingual|^[abc][12]$/i.test(row.text)
    ) {
      const match = lines.findLast(
        (l) => Math.abs(l.row.x - row.x) < 8 && row.y - l.row.y < 2 * row.size && row.y > l.row.y,
      )
      if (match) {
        match.text += (match.text.includes(' · ') ? ' ' : ' · ') + row.text
        continue
      }
    }
    const last = lines.at(-1)
    if (
      last &&
      id === 'interests' &&
      Math.abs(last.row.x - row.x) < 5 &&
      row.y - last.row.y < 1.5 * row.size &&
      !/^[•▪●-]/.test(row.text)
    ) {
      last.text += ' ' + row.text
      last.row = row
    } else lines.push({ row, text: strip(row.text) })
  }
  return lines
    .map((l) => l.text)
    .join('\n')
    .replace(/\s*[•▪●]\s*/g, '\n')
}
function positions(rows: Row[], s: Section) {
  let last: Row | undefined, title: Row | undefined
  const dates = rows.filter((r) => isDate(r.text))
  for (const row of rows) {
    let item = s.entries.at(-1)
    const distance = last ? row.y - last.y : 0
    const text = strip(row.text)
    if (!text) continue
    const date = isDate(text.replace(/,$/, ''))
    const paired = dates.some((r) => r.x > row.x && Math.abs(row.y - r.y) < 2)
    const newTitle =
      !!item &&
      !!title &&
      !date &&
      text === row.text &&
      (paired ||
        (row.size >= title.size * 0.96 &&
          (row.bold || distance > row.size * (item.text ? 1.9 : 2.15)) &&
          row.x <= title.x + 8 &&
          (item.text || item.org || item.date)))
    if (!item || newTitle) {
      item = entry()
      s.entries.push(item)
      title = undefined
    }
    if (date && !item.date) item.date = digits(text.replace(/,$/, ''))
    else if (!item.title) {
      item.title = text
      title = row
    } else if (last && Math.abs(last.y - row.y) < 2 && item.date && !item.text) {
      if (text !== item.org) item.org = [item.org, text].filter(Boolean).join(' · ')
    } else if (/^(?:https?:\/\/)?github\.com\/[\w-]+\/[\w.-]+$/i.test(text)) {
      item.text +=
        (item.text ? '\n' : '') + text.replace(/^(?:https?:\/\/)?github\.com\//i, 'https://github.com/')
    } else if (
      !item.org &&
      !item.text &&
      s.id !== 'projects' &&
      text.length < 90 &&
      text === row.text &&
      !/[.!?]$/.test(text) &&
      !/^achievements|^courses$/i.test(text)
    ) {
      item.org = text
    } else {
      const wrap =
        last &&
        distance > 0 &&
        distance < row.size * 1.61 &&
        Math.abs(row.x - last.x) < 3 &&
        text === row.text &&
        !/^(?:https?:\/\/|github\.com)/.test(last.text)
      item.text += (item.text ? (wrap ? ' ' : '\n') : '') + text
    }
    last = row
  }
}
export function parseCV(pages: SourcePage[], title: string) {
  const cv = blank('tr'),
    p = cv.profile
  cv.title = title
  if (!pages.length) return cv
  const all = pages.map((page, i) =>
    columns(page).map((rows) => rows.map((row) => ({ ...row, y: row.y + i * 10000 }))),
  )
  const first = all[0].flat()
  const name = identity(first, pages[0].height)
  p.photo = pages[0].photo || ''
  if (name) {
    const parts = name.text.trim().split(/\s+/)
    p.last = parts.length > 1 ? parts.pop()! : ''
    p.first = parts.join(' ')
  }
  const boxes = new Map<string, { s: Section; rows: Row[] }>()
  const get = (id: string, label?: string) => {
    let box = boxes.get(id)
    if (!box) {
      const s =
        cv.sections.find((s) => s.id === id) || section(id, label || '', id === 'projects' ? 'jobs' : 'list')
      box = { s, rows: [] }
      boxes.set(id, box)
    }
    if (label) box.s.title = label.replace(/[:\s]+$/, '')
    return box.rows
  }
  const english = first.some((r) =>
    /^(work experience|experience|education|skills|languages|personal projects)$/i.test(r.text),
  )
  const az = first.some((r) => /^(təhsil|bacarıqlar|iş təcrübəsi|dil bilikləri)$/iu.test(r.text))
  cv.language = english ? 'en' : az ? 'az' : 'tr'
  const labels = english
    ? ['Summary', 'Experience', 'Education', 'Skills', 'Languages', 'Certifications']
    : az
      ? ['Haqqımda', 'İş təcrübəsi', 'Təhsil', 'Bacarıqlar', 'Dillər', 'Sertifikatlar']
      : null
  if (labels)
    cv.sections.forEach((s, i) => {
      s.title = labels[i]
    })
  let active = '',
    bodyStarted = false
  const continuations: string[] = []
  for (const [i, page] of all.entries()) {
    const repeated =
      i > 0
        ? page.flat().find((r) => r.text === name?.text && r.y - i * 10000 < pages[i].height * 0.18)
        : undefined
    for (const [col, rows] of page.entries()) {
      if (col > 0) active = continuations[col] || ''
      for (const row of rows) {
        if (
          row === name ||
          (repeated && (row === repeated || (row.text === p.role && Math.abs(row.y - repeated.y) < 45))) ||
          /^(?:cv|resume|curriculum vitae|özgeçmiş)$/i.test(row.text)
        )
          continue
        const id = heading(row.text)
        if (id) {
          active = id === 'extras' ? 'extra-' + normalize(row.text) : id
          bodyStarted = true
          if (id !== 'contact') get(active, row.text)
          continue
        }
        if (!active || active === 'contact') {
          const text = contact(cv, row.text)
          if (!text) continue
          if (
            !p.role &&
            !bodyStarted &&
            !i &&
            name &&
            row.y > name.y &&
            text.length < 85 &&
            !/[.!?]$/.test(text)
          ) {
            p.role = text
          } else if (active === 'contact' && !p.location && text.length < 80) p.location = text
          else get('about').push({ ...row, text })
        } else get(active).push(row)
      }
      continuations[col] = active
    }
  }
  for (const { s, rows } of boxes.values()) {
    if (s.kind === 'list') s.text = list(s.id, rows)
    else if (s.kind === 'summary') s.text = rows.map((r) => r.text).join(' ')
    else positions(rows, s)
  }
  const ordered = [...boxes.values()].map((b) => b.s)
  if (all[0].length > 1 && ['lang', 'skills', 'cert', 'school'].includes(ordered[0]?.id)) {
    const priority = (s: Section) => ({ about: 1, jobs: 2, school: 3 })[s.id] || 4
    ordered.sort((a, b) => priority(a) - priority(b))
  }
  cv.sections = [...ordered, ...cv.sections.filter((s) => !ordered.includes(s))]
  if (first.length > 70) cv.density = 0.9
  return cv
}
export function variations(cv: CV, selected: Template[]) {
  const name = [cv.profile.first, cv.profile.last].filter(Boolean).join(' ') || cv.title
  return selected.map((template) => ({
    ...structuredClone(cv),
    id: uid(),
    template,
    color: '',
    updated: Date.now(),
    title: name.slice(0, 68) + ' · ' + templates.find((t) => t.id === template)!.name,
  }))
}
