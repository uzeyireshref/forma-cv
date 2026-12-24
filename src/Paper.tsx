import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { EnvelopeSimple } from '@phosphor-icons/react/dist/csr/EnvelopeSimple'
import { Phone } from '@phosphor-icons/react/dist/csr/Phone'
import { MapPin } from '@phosphor-icons/react/dist/csr/MapPin'
import { Globe } from '@phosphor-icons/react/dist/csr/Globe'
import { LinkedinLogo } from '@phosphor-icons/react/dist/csr/LinkedinLogo'
import {
  colorOf,
  columnOf,
  entryVisible,
  fonts,
  hasContent,
  photoFree,
  twoColumns,
  type CV,
  type Section,
} from './model'
import './paper.css'
import './extracted.css'
import { inkOn } from './layout'
import { SortLayer } from './SortLayer'
import type { Place } from './order'
import { contactHref } from './pdfLinks'

export const WIDTH = 793,
  HEIGHT = 1122
type Block = { id: string; part: ReactNode; keep?: boolean; style?: string; entry?: string }
type PickField = (id: string, target?: HTMLElement) => void
type Columns = { main: Block[]; side: Block[]; banner?: ReactNode }
function chunks(line: string) {
  if (contactHref('project', line)) return [line.trim()]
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
  let entry: string | undefined
  const add = (part: ReactNode, style: string, keep = false) =>
    out.push({ part, style, keep, id: s.id, entry })
  if (!hasContent(s)) return out
  if (s.title) add(<h2 data-field="title">{s.title}</h2>, 'heading', true)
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
    if (!entryVisible(e)) continue
    entry = e.id
    const paras = e.text.split('\n').flatMap(chunks)
    const orgLink = contactHref('project', e.org)
    if (e.title || e.org || e.date)
      add(
        <>
          <div className="jobline">
            {e.title && <h3 data-field="title">{e.title}</h3>}
            {e.date && <time data-field="date">{e.date}</time>}
          </div>
          {e.org && (
            <div className="org" data-field="org">
              {orgLink ? (
                <a
                  href={orgLink}
                  draggable={false}
                  onClick={(ev) => ev.preventDefault()}
                  style={{ color: 'inherit' }}
                >
                  {e.org}
                </a>
              ) : (
                e.org
              )}
            </div>
          )}
        </>,
        'job',
        !!paras.length,
      )
    for (const [index, line] of paras.entries()) {
      const href = contactHref('project', line)
      if (href)
        add(
          <a
            href={href}
            draggable={false}
            onClick={(e) => e.preventDefault()}
            style={{ color: 'var(--ink)', textDecoration: 'underline' }}
          >
            {line.replace(/^https:\/\/github\.com\//, 'github.com/')}
          </a>,
          'text',
        )
      else add(line, s.id === 'jobs' ? 'bullet' : 'text', !!contactHref('project', paras[index + 1] || ''))
    }
  }
  return out
}
function layout(cv: CV): Columns {
  const { template: t, profile: p } = cv
  const dual = twoColumns(t)
  const photo = !!p.photo && cv.photo && !photoFree(t) && <img src={p.photo} alt="" className="portrait" />
  const name = (
    <div className="who">
      <h1>
        {p.first && <span data-field="first">{p.first}</span>}
        {p.first && p.last ? ' ' : ''}
        {p.last && <span data-field="last">{p.last}</span>}
      </h1>
      {p.role && (
        <div className="position" data-field="role">
          {p.role}
        </div>
      )}
    </div>
  )
  const contact = [p.email, p.phone, p.location, p.site, p.linkedin]
    .map((v, i) => {
      const Icon = [EnvelopeSimple, Phone, MapPin, Globe, LinkedinLogo][i]
      const field = ['email', 'phone', 'location', 'site', 'linkedin'][i]
      const href = contactHref(field, v)
      return (
        v.trim() && (
          <span key={i} data-field={field}>
            {!photoFree(t) && <Icon size="1.15em" />}
            {href ? (
              <a href={href} draggable={false} onClick={(event) => event.preventDefault()}>
                {v}
              </a>
            ) : (
              v
            )}
          </span>
        )
      )
    })
    .filter(Boolean)
  const contactLabel =
    cv.language === 'en' ||
    cv.sections.some((s) => /^(?:education|skills|work experience|experience|languages)$/i.test(s.title))
      ? 'Contact'
      : cv.language === 'az' ||
          cv.sections.some((s) => /^(?:təhsil|bacarıqlar|iş təcrübəsi)$/iu.test(s.title))
        ? 'Əlaqə'
        : 'İletişim'
  const info = contact.length > 0 && <div className="details">{contact}</div>
  const main: Block[] = [],
    side: Block[] = []
  const l = cv.layout?.id === t ? cv.layout : undefined
  let banner: ReactNode
  if (l) {
    const inset = dual && l.portrait === 'side'
    const sideContact = dual && l.contactSide
    if (photo && inset) side.push({ id: 'person', part: photo, style: 'picture' })
    if (info && sideContact)
      side.push({
        id: 'person',
        part: (
          <>
            {l.contactHeading && <h2>{contactLabel}</h2>}
            {info}
          </>
        ),
        style: 'contact',
      })
    const identity = (
      <>
        {!inset && photo}
        {name}
        {!sideContact && info}
      </>
    )
    if (!dual || l.full) banner = identity
    else main.push({ id: 'person', part: identity, style: 'identity' })
  } else if (dual) {
    if (photo) side.push({ id: 'person', part: photo, style: 'picture' })
    if (info)
      side.push({
        id: 'person',
        part: (
          <>
            <h2>{contactLabel}</h2>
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
    const small = columnOf(cv, s.id) === 'side'
    const target = small ? side : main
    target.push(...blocks(s, small))
  }
  return { main, side, banner }
}
function Page({ cv, cols, pick }: { cv: CV; cols: Columns; pick?: PickField }) {
  const l = cv.layout?.id === cv.template ? cv.layout : undefined
  const primary = colorOf(cv)
  const accent = l ? inkOn('#ffffff', primary) : primary
  const style = {
    ...(l && {
      '--rail': l.width + '%',
      '--rail-fill': l.fill,
      '--rail-ink': inkOn(l.fill, '#25303b'),
      '--rail-title': inkOn(l.fill, primary),
      '--banner-fill': l.banner,
      '--banner-ink': inkOn(l.banner, primary),
      '--leading': l.leading,
      '--body': l.body + 'px',
      '--head': l.heading + 'px',
      '--name': l.nameSize + 'px',
      '--gap': l.margin + 'px',
      '--top-gap': l.top + 'px',
      '--portrait': l.portraitSize + 'px',
      '--round': l.round ? '50%' : '0',
    }),
    '--ink': accent,
    '--cv-font': cv.font ? '"' + fonts[cv.font] + '"' : undefined,
    '--d': cv.density,
  } as CSSProperties
  const column = (key: 'main' | 'side') => (
    <div className={'column ' + key}>
      {cols[key].map((block, i) => (
        <div
          key={i}
          className={'block ' + block.style}
          data-part={block.id}
          data-entry={block.entry}
          data-field={['text', 'bullet', 'item'].includes(block.style || '') ? 'text' : undefined}
          onClick={(event) => pick?.(block.id, event.target as HTMLElement)}
        >
          {block.part}
        </div>
      ))}
    </div>
  )
  return (
    <article
      lang={
        cv.sections.some((s) => /^(education|skills|work experience|experience|languages)$/i.test(s.title))
          ? 'en'
          : cv.language || 'tr'
      }
      className={
        'paper ' +
        (l
          ? [
              'extracted',
              'rail-' + l.side,
              'photo-' + l.portrait,
              cols.banner ? 'has-banner' : '',
              l.centered ? 'centered' : '',
              l.rule ? 'ruled' : '',
              l.upper ? 'uppercase' : '',
            ].join(' ')
          : cv.template) +
        (cv.compact ? ' compact-spacing' : '')
      }
      style={style}
    >
      {cols.banner && (
        <div
          className="block identity extracted-header"
          data-part="person"
          onClick={(event) => pick?.('person', event.target as HTMLElement)}
        >
          {cols.banner}
        </div>
      )}
      {cv.template === 'peak' && (
        <div
          className="masthead block"
          data-part="person"
          onClick={(event) => pick?.('person', event.target as HTMLElement)}
        >
          <h1>
            <span data-field="first">{cv.profile.first}</span>{' '}
            <span data-field="last">{cv.profile.last}</span>
          </h1>
          {cv.profile.role && (
            <div className="position" data-field="role">
              {cv.profile.role}
            </div>
          )}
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
  place,
  stopSorting,
}: {
  cv: CV
  scale: number
  pick: PickField
  onCount: (n: number, bad: boolean) => void
  place?: Place
  stopSorting?: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<Columns[]>([])
  const all = useMemo(() => layout(cv), [cv])
  useLayoutEffect(() => {
    let active = true
    const measure = () => {
      if (!active) return
      const main = paginate(ref.current!.querySelector('.main')!, all.main)
      const side = paginate(ref.current!.querySelector('.side')!, all.side)
      const count = Math.max(main.pages.length, side.pages.length)
      setPages(
        Array.from({ length: count }, (_, i) => ({
          main: main.pages[i] || [],
          side: side.pages[i] || [],
          banner: i === 0 ? all.banner : undefined,
        })),
      )
      onCount(
        count,
        main.overflow ||
          side.overflow ||
          (ref.current!.querySelector('.extracted-header')?.clientHeight || 0) > HEIGHT - 64,
      )
    }
    measure()
    if (document.fonts.status === 'loading') void document.fonts.ready.then(measure)
    return () => {
      active = false
    }
  }, [all, onCount])
  return (
    <>
      <div className="measure" aria-hidden="true" ref={ref}>
        <Page cv={cv} cols={all} />
      </div>
      {pages.map((cols, i) => (
        <div className="sheet" key={i} style={{ width: scale * WIDTH, height: scale * HEIGHT }}>
          <div className="zoom" style={{ transform: 'scale(' + scale + ')' }}>
            <Page cv={cv} cols={cols} pick={place ? undefined : pick} />
          </div>
        </div>
      ))}
      {place && stopSorting && (
        <SortLayer key={cv.id} cv={cv} place={place} stop={stopSorting} pages={pages} scale={scale} />
      )}
    </>
  )
}
