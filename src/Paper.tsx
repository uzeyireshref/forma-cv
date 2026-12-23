import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { EnvelopeSimple } from '@phosphor-icons/react/dist/csr/EnvelopeSimple'
import { Phone } from '@phosphor-icons/react/dist/csr/Phone'
import { MapPin } from '@phosphor-icons/react/dist/csr/MapPin'
import { Globe } from '@phosphor-icons/react/dist/csr/Globe'
import { LinkedinLogo } from '@phosphor-icons/react/dist/csr/LinkedinLogo'
import { colorOf, fonts, hasContent, photoFree, type CV, type Section } from './model'
import './paper.css'

export const WIDTH = 793,
  HEIGHT = 1122
type Block = { id: string; part: ReactNode; keep?: boolean; style?: string }
type Columns = { main: Block[]; side: Block[] }
function chunks(line: string) {
  const parts = []
  let remaining = line.trim()
  while (remaining.length > 380) {
    const space = remaining.lastIndexOf(' ', 380),
      pos = space > 210 ? space : 380
    parts.push(remaining.slice(0, pos))
    remaining = remaining.slice(pos).trimStart()
  }
  if (remaining) parts.push(remaining)
  return parts
}
function blocks(s: Section, compact: boolean): Block[] {
  const out: Block[] = []
  const add = (part: ReactNode, style: string, keep = false) => out.push({ part, style, keep, id: s.id })
  if (!hasContent(s)) return out
  if (s.title) add(<h2>{s.title}</h2>, 'heading', true)
  if (s.kind === 'list' && !compact) {
    for (const line of chunks(
      s.text
        .split('\n')
        .map((t) => t.trim())
        .filter(Boolean)
        .join('   •   '),
    ))
      add(line, 'text')
  } else {
    for (const line of s.text.split('\n').flatMap(chunks)) add(line, s.kind === 'list' ? 'item' : 'text')
  }
  for (const e of s.entries) {
    const paras = e.text.split('\n').flatMap(chunks)
    if (e.title || e.org || e.date)
      add(
        <>
          <div className="jobline">
            {e.title && <h3>{e.title}</h3>}
            {e.date && <time>{e.date}</time>}
          </div>
          {e.org && <div className="org">{e.org}</div>}
        </>,
        'job',
        !!paras.length,
      )
    for (const [index, line] of paras.entries()) {
      if (/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(line))
        add(
          <a
            href={line}
            onClick={(e) => e.preventDefault()}
            style={{ color: 'var(--ink)', textDecoration: 'underline' }}
          >
            {line.slice(8)}
          </a>,
          'text',
        )
      else
        add(
          line,
          s.id === 'jobs' ? 'bullet' : 'text',
          /^https:\/\/github\.com\//.test(paras[index + 1] || ''),
        )
    }
  }
  return out
}
function layout(cv: CV): Columns {
  const { template: t, profile: p } = cv
  const dual = ['atlas', 'sage', 'studio', 'peak'].includes(t)
  const photo = !!p.photo && cv.photo && !photoFree(t) && <img src={p.photo} alt="" className="portrait" />
  const name = (
    <div className="who">
      <h1>
        {p.first}
        {p.first && p.last ? ' ' : ''}
        {p.last}
      </h1>
      {p.role && <div className="position">{p.role}</div>}
    </div>
  )
  const contact = [p.email, p.phone, p.location, p.site, p.linkedin]
    .map((v, i) => {
      const Icon = [EnvelopeSimple, Phone, MapPin, Globe, LinkedinLogo][i]
      return (
        v.trim() && (
          <span key={i}>
            {!photoFree(t) && <Icon size="1.15em" />}
            {v}
          </span>
        )
      )
    })
    .filter(Boolean)
  const info = contact.length > 0 && <div className="details">{contact}</div>
  const main: Block[] = [],
    side: Block[] = []
  if (dual) {
    if (photo) side.push({ id: 'person', part: photo, style: 'picture' })
    if (info)
      side.push({
        id: 'person',
        part: (
          <>
            <h2>
              {cv.sections.some((s) =>
                /^(?:education|skills|work experience|experience|languages)$/i.test(s.title),
              )
                ? 'Contact'
                : cv.sections.some((s) => /^(?:təhsil|bacarıqlar|iş təcrübəsi)$/iu.test(s.title))
                  ? 'Əlaqə'
                  : 'İletişim'}
            </h2>
            {info}
          </>
        ),
        style: 'contact',
      })
    if (t !== 'peak') main.push({ id: 'person', part: name, style: 'identity' })
  } else {
    main.push({
      id: 'person',
      part: (
        <>
          {photo}
          {name}
          {info}
        </>
      ),
      style: 'identity',
    })
  }
  for (const s of cv.sections) {
    const small = dual && (['lang', 'skills', 'cert'].includes(s.id) || (t === 'peak' && s.id === 'school'))
    const target = small ? side : main
    target.push(...blocks(s, small))
  }
  return { main, side }
}
function Page({ cv, cols, pick }: { cv: CV; cols: Columns; pick?: (id: string) => void }) {
  const style = {
    '--ink': colorOf(cv),
    '--cv-font': cv.font ? '"' + fonts[cv.font] + '"' : undefined,
    '--d': cv.density,
  } as CSSProperties
  const column = (key: keyof Columns) => (
    <div className={'column ' + key}>
      {cols[key].map((block, i) => (
        <div key={i} className={'block ' + block.style} data-part={block.id} onClick={() => pick?.(block.id)}>
          {block.part}
        </div>
      ))}
    </div>
  )
  return (
    <article className={'paper ' + cv.template} style={style}>
      {cv.template === 'peak' && (
        <div className="masthead block" onClick={() => pick?.('person')}>
          <h1>
            {cv.profile.first} {cv.profile.last}
          </h1>
          {cv.profile.role && <div className="position">{cv.profile.role}</div>}
        </div>
      )}
      {column('main')}
      {column('side')}
    </article>
  )
}
export function Thumb({ cv }: { cv: CV }) {
  return (
    <div className="thumb" aria-hidden="true">
      <Page cv={cv} cols={layout(cv)} />
    </div>
  )
}
function paginate(parent: HTMLElement, blocks: Block[]) {
  const pages: Block[][] = [[]]
  // Single-column templates deliberately hide an empty side column.
  if (!blocks.length) return { pages, overflow: false }
  const height = parent.clientHeight - 3
  const sizes = Array.from(parent.children, (c) => c.getBoundingClientRect().height)
  let used = 0,
    overflow = height <= 0
  blocks.forEach((b, i) => {
    let need = sizes[i]
    for (let j = i; blocks[j]?.keep && j + 1 < sizes.length; j++) need += sizes[j + 1]
    if (used > 0 && used + need > height) {
      pages.push([])
      used = 0
    }
    if (sizes[i] > height) overflow = true
    used += sizes[i]
    pages.at(-1)!.push(b)
  })
  return { pages, overflow }
}
export function Paper({
  cv,
  scale,
  pick,
  onCount,
}: {
  cv: CV
  scale: number
  pick: (id: string) => void
  onCount: (n: number, bad: boolean) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<Columns[]>([])
  useLayoutEffect(() => {
    let active = true
    const measure = () => {
      if (!active) return
      const all = layout(cv)
      const main = paginate(ref.current!.querySelector('.main')!, all.main)
      const side = paginate(ref.current!.querySelector('.side')!, all.side)
      const count = Math.max(main.pages.length, side.pages.length)
      setPages(
        Array.from({ length: count }, (_, i) => ({ main: main.pages[i] || [], side: side.pages[i] || [] })),
      )
      onCount(count, main.overflow || side.overflow)
    }
    measure()
    document.fonts.ready.then(measure)
    return () => {
      active = false
    }
  }, [cv, onCount])
  return (
    <>
      <div className="measure" aria-hidden="true" ref={ref}>
        <Page cv={cv} cols={layout(cv)} />
      </div>
      {pages.map((cols, i) => (
        <div className="sheet" key={i} style={{ width: scale * WIDTH, height: scale * HEIGHT }}>
          <div className="zoom" style={{ transform: 'scale(' + scale + ')' }}>
            <Page cv={cv} cols={cols} pick={pick} />
          </div>
        </div>
      ))}
    </>
  )
}
