import type { Line, Preview } from './pdf'
import { entry, section, uid, type CV } from './model'

export type Repo = { id: string; private: boolean; language: string; summary: string }
export type Project = Repo & { title: string }
export type ProjectBox = {
  left: number
  top: number
  right: number
  bottom: number
  heading: string
  lines: Line[]
}
export type ProjectLine = Line & { href?: string }
export const githubId = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/(?!\.{1,2}$)[a-zA-Z0-9._-]{1,100}$/
export function githubSource(prompt: string) {
  const match = prompt.match(
    /(?:^|[\s([<])(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9-]{1,39}(?:\/[\w.-]{1,100})?)(?=[?#/\s),>\].!]|$)/i,
  )
  return match?.[1].replace(/\.+$/, '') || ''
}
export function suggested(repos: Repo[], input: string, prompt: string) {
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  const body = key(prompt.replace(/https?:\/\/github.com\/[^/\s]+/gi, ''))
  const words = prompt.toLowerCase().match(/[a-z0-9]{5,}/g) || []
  const candidates = repos
    .map((r) => {
      const name = r.id.split('/')[1]
      const at = body.indexOf(key(name))
      const hint = words.find((w) => name.toLowerCase().split(/[-_.]/).includes(w))
      return {
        id: r.id,
        at:
          r.id.toLowerCase() === input.toLowerCase()
            ? 0
            : at >= 0 && name.length > 2
              ? at
              : hint
                ? body.indexOf(hint)
                : -1,
      }
    })
    .filter((r) => r.at >= 0)
  return candidates
    .sort((a, b) => a.at - b.at)
    .slice(0, 6)
    .map((r) => r.id)
}
export function projectTitle(s: string) {
  return /^(?:(?:personal|selected|key|featured|academic|professional|software|side)?projects|(?:kişisel|seçili|yazılım)?projeler(?:im)?|(?:şəxsi)?layihələr(?:im)?)$/u.test(
    s
      .replace(/İ/g, 'i')
      .toLowerCase()
      .replace(/[\s:|.-]/g, ''),
  )
}
export function findProjects(view: Preview): ProjectBox | undefined {
  const heads = view.lines.filter((l) => projectTitle(l.text))
  if (heads.length !== 1 || view.rotated) return
  const header = heads[0]
  const next = view.lines.find(
    (l) =>
      l.y > header.y + header.size * 1.5 &&
      Math.abs(l.x - header.x) < 9 &&
      l.size >= header.size * 0.9 &&
      ((l.color === header.color && l.bold === header.bold && l.text.toUpperCase() === l.text) ||
        /^(?:languages?|skills?|interests?|certificates?|certifications?|education|work experience|experience|references|diller|yetenekler|ilgi alanları|eğitim|sertifikalar|referanslar|deneyim)$/i.test(
          l.text.trim(),
        )),
  )
  const top = header.y + Math.max(3, header.size * 0.29),
    left = header.x - 1.4
  const bottom = next ? next.y - next.size - 6 : view.height - 24
  const near = view.lines.filter((l) => l.y > top && l.y < bottom && l.x >= left)
  const otherColumn = view.lines.filter(
    (l) =>
      l.x > header.x + view.width * 0.33 &&
      l.y >= top - header.size * 2 &&
      l.y < bottom &&
      l.size >= header.size * 0.93 &&
      l.text === l.text.toUpperCase() &&
      l.text.length > 3,
  )
  const bound = Math.min(view.width - 12, ...otherColumn.map((l) => l.x - 12))
  const lines = near.filter((l) => l.x < bound)
  if (!lines.length || bottom - top < 42 || lines.some((l) => l.x + l.width > bound + 3)) return
  const right = Math.min(bound, Math.max(...lines.map((l) => l.x + l.width + 1), header.x + header.width))
  if (right - left < 105) return
  // Only use a trailing section without a next header if there is no competing heading.
  if (
    !next &&
    lines.some((l) => l.size >= header.size * 0.94 && l.text.length > 3 && l.text.toUpperCase() === l.text)
  )
    return
  return { left, top, bottom, right, heading: header.text, lines }
}
export function projectDetails(items: Project[], changes: Record<string, unknown>[]) {
  const data = changes[0]?.items
  if (
    changes.length !== 1 ||
    changes[0]?.op !== 'projects' ||
    !Array.isArray(data) ||
    data.length !== items.length
  )
    throw Error('Öneri seçilen proje listesiyle eşleşmedi. Başlık ve açıklamaları kontrol edin.')
  return items.map((item) => {
    const row = data.find((r) => r?.id === item.id)
    if (
      !row ||
      typeof row.title !== 'string' ||
      typeof row.description !== 'string' ||
      !row.title.trim() ||
      !row.description.trim() ||
      row.title.length > 90 ||
      row.description.length > 600 ||
      /https?:\/\/|github\.com\/|\0/i.test(row.title + ' ' + row.description)
    )
      throw Error('Geçersiz proje başlığı veya açıklaması. Doğrulanmış bağlantıları Forma CV ekler.')
    return { ...item, title: row.title.trim(), summary: row.description.trim() }
  })
}
export function projectCV(base: CV, scope: string, projects: Project[], heading: string) {
  const result = structuredClone(base)
  const target =
    scope === 'all'
      ? result.sections.find((s) => projectTitle(s.title))
      : result.sections.find((s) => s.id === scope && projectTitle(s.title))
  if (!target && scope !== 'all') throw Error('Projeler veya Tüm CV alanını seçin.')
  const dest = target ?? section(uid(), heading)
  dest.kind = 'jobs'
  dest.text = ''
  dest.entries = projects.map((p) =>
    entry(
      p.title + (p.private ? ' (Private)' : ''),
      '',
      '',
      p.summary.trim() + '\nhttps://github.com/' + p.id,
    ),
  )
  if (!target) result.sections.push(dest)
  return result
}
export async function layoutProjects(box: ProjectBox, projects: Project[]): Promise<ProjectLine[]> {
  if (
    !projects.length ||
    projects.length > 6 ||
    projects.some((r) => !githubId.test(r.id) || !r.title.trim() || !r.summary.trim())
  )
    throw Error('Her proje için bir başlık ve açıklama girin.')
  const canvas = document.createElement('canvas').getContext('2d')!
  await Promise.all([400, 700].map((w) => document.fonts.load(w + ' 20px "Noto Sans"')))
  const left = box.left + 1.4,
    width = box.right - left - 2,
    height = box.bottom - box.top
  canvas.fontKerning = 'none'
  for (let size = Math.min(10, Math.max(8.4, Math.round((width / 30) * 5) / 5)); size >= 7.1; size -= 0.2) {
    const body = +size.toFixed(1),
      link = +(body * 0.96).toFixed(1),
      title = +(body * 1.2).toFixed(1)
    function measure(s: string, pt: number, bold = false) {
      canvas.font = (bold ? '700' : '400') + ' 100px "Noto Sans"'
      return (canvas.measureText(s).width * pt) / 100
    }
    function wrap(s: string) {
      const rows: string[] = []
      let last = ''
      for (const word of s.trim().split(/\s+/)) {
        const line = last ? last + ' ' + word : word
        if (last && measure(line, body) > width - 3) {
          rows.push(last)
          last = word
        } else last = line
      }
      return [...rows, last]
    }
    const groups = projects.map((p) => ({
      title: p.title.trim() + (p.private ? ' (Private)' : ''),
      url: 'github.com/' + p.id,
      rows: wrap(p.summary),
    }))
    if (
      groups.some(
        (g) =>
          measure(g.title, title, true) > width ||
          measure(g.url, link) > width ||
          g.rows.some((s) => measure(s, body) > width),
      )
    )
      continue
    const lineHeight = body * 1.22
    const total = groups.reduce((sum, g) => sum + title * 1.14 + g.rows.length * lineHeight + link * 1.35, 0)
    const gap = Math.min(body * 1.45, (height - total - 4) / Math.max(groups.length - 1, 1))
    if (total + 4 > height || (gap < body * 0.6 && groups.length > 1)) continue
    const out: ProjectLine[] = []
    let y = box.top + Math.min(5, (height - total) * 0.1)
    const add = (text: string, pt: number, color: string, bold = false, href?: string) => {
      out.push({
        x: left,
        y: +y.toFixed(2),
        width: measure(text, pt, bold),
        ids: [],
        size: pt,
        bold,
        color,
        text,
        href,
      })
    }
    for (const g of groups) {
      y += title * 0.93
      add(g.title, title, '#172335', true)
      y += title * 0.21
      for (const row of g.rows) {
        y += lineHeight
        add(row, body, '#1c2530')
      }
      y += link * 1.25
      add(g.url, link, '#00745d', false, 'https://' + g.url)
      y += gap + link * 0.1
    }
    return out
  }
  throw Error('Projeler ayrılan alana sığmadı. Açıklamaları kısaltın veya daha az proje seçin.')
}
