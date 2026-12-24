import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import type { CV, Profile } from './model'

type Address = { section: string; entry?: string; field: string }
const labels: Record<string, string> = {
  first: 'Ad',
  last: 'Soyad',
  role: 'Mesleki unvan',
  email: 'E-posta',
  phone: 'Telefon',
  location: 'Konum',
  site: 'Web sitesi',
  linkedin: 'LinkedIn',
  title: 'Başlık',
  org: 'Kurum',
  date: 'Tarih',
  text: 'Metin',
}

export function locateField(section: string, target: HTMLElement) {
  const element = target.closest<HTMLElement>('[data-field]')
  const block = target.closest<HTMLElement>('.block')
  const parent = target.closest<HTMLElement>('.sheets')
  const field = element?.dataset.field
  if (!element || !block || !field || !labels[field] || !parent) return
  const box = element.getBoundingClientRect()
  const base = parent.getBoundingClientRect()
  const page = block.closest<HTMLElement>('.sheet')!.getBoundingClientRect()
  const width = Math.min(page.width, Math.max(field === 'text' ? 360 : 185, box.width + 25))
  const top = Math.max(0, Math.min(box.y - base.y - 9, base.height - (field === 'text' ? 164 : 65)))
  const left = Math.max(page.left - base.left, Math.min(box.x - base.x - 10, page.right - base.left - width))
  const fragments = []
  if (field === 'text') {
    for (const node of parent.querySelectorAll<HTMLElement>('.sheet [data-field="text"]')) {
      if (node.dataset.part === section && node.dataset.entry === block.dataset.entry) {
        fragments.push(node.querySelector('a')?.getAttribute('href') || node.textContent?.trim() || '')
      }
      if (node === element) break
    }
  }
  return {
    section,
    field,
    entry: block.dataset.entry,
    left,
    top,
    width,
    size: Math.max(15, Math.min(28, (parseFloat(getComputedStyle(element).fontSize) * page.width) / 793)),
    fragments,
  }
}
export type Field = NonNullable<ReturnType<typeof locateField>>

// Read the model, never the shortened link, joined list or paginated paragraph on screen.
export function fieldValue(cv: CV, { section, entry, field }: Address): string {
  if (section === 'person') return cv.profile[field as keyof Profile]
  const group = cv.sections.find((s) => s.id === section)
  if (!group) return ''
  if (!entry) return field === 'title' ? group.title : group.text
  const record = group.entries.find((e) => e.id === entry)
  return record?.[field as 'title' | 'org' | 'date' | 'text'] ?? ''
}
export function changeField(cv: CV, { section, entry, field }: Address, value: string): Partial<CV> {
  if (section === 'person') return { profile: { ...cv.profile, [field]: value } }
  return {
    sections: cv.sections.map((s) => {
      if (s.id !== section) return s
      if (!entry) return { ...s, [field]: value }
      return { ...s, entries: s.entries.map((e) => (e.id === entry ? { ...e, [field]: value } : e)) }
    }),
  }
}
export function revealField({ section, entry, field }: Address) {
  const panel = document.getElementById('form-' + section)
  const group = entry ? panel?.querySelector('[data-entry="' + CSS.escape(entry) + '"]') : panel
  group?.querySelector('[data-field="' + CSS.escape(field) + '"]')?.scrollIntoView({ block: 'center' })
}

export function InlineEditor({
  address,
  value,
  change,
  finish,
  next,
}: {
  address: Field
  value: string
  change: (value: string) => void
  finish: (cancel: boolean) => void
  next: (direction: number) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const multiline = address.field === 'text'
  useLayoutEffect(() => {
    const input = container.current!.querySelector('textarea,input') as HTMLTextAreaElement | HTMLInputElement
    input.focus({ preventScroll: true })
    if (multiline) {
      let start = 0,
        end = 0
      for (const fragment of address.fragments) {
        const pos = input.value.indexOf(fragment, end)
        if (pos === -1) {
          start = end = 0
          break
        }
        start = pos
        end = pos + fragment.length
      }
      input.setSelectionRange(start, end)
    } else input.select()
    input.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [address])
  function key(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' || (event.key === 'Enter' && (!multiline || event.ctrlKey || event.metaKey))) {
      event.preventDefault()
      finish(event.key === 'Escape')
    } else if (event.key === 'Tab') {
      event.preventDefault()
      next(event.shiftKey ? -1 : 1)
    }
  }
  const props = {
    value,
    'aria-label': 'Yerinde düzenle · ' + labels[address.field],
    'aria-describedby': 'inline-tip',
    onBlur: () => finish(false),
    onKeyDown: key,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      change(event.currentTarget.value),
    style: { fontSize: address.size },
  }
  return (
    <div
      ref={container}
      className="inline-editor screen-only"
      style={{ left: address.left, top: address.top, width: address.width }}
    >
      {multiline ? <textarea rows={5} {...props} /> : <input {...props} />}
      <span id="inline-tip">{multiline ? 'Ctrl+Enter' : 'Enter'} uygula · Esc iptal</span>
    </div>
  )
}
