import { useCallback, useLayoutEffect, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from '@phosphor-icons/react/dist/csr/X'
import { Check } from '@phosphor-icons/react/dist/csr/Check'
import { StackSimple } from '@phosphor-icons/react/dist/csr/StackSimple'
import { Editor } from './Panels'
import { Compare } from './ApplicationDialog'
import { Paper, Thumb, WIDTH, HEIGHT } from './Paper'
import { hasContent, templates, type CV, type Template } from './model'
import { parseCV, pageBreaks, variations, type SourcePage } from './importCV'
import { preview, type Preview } from './pdf'
import './import.css'

function canvasFor(view: Preview, crop = false) {
  const canvas = document.createElement('canvas')
  const box = crop ? view.portrait : undefined
  const k = view.image.width / view.width
  canvas.width = box ? Math.round(box.width * k) : view.image.width
  canvas.height = box ? Math.round(box.height * k) : view.image.height
  canvas
    .getContext('2d')!
    .putImageData(view.image, -Math.round((box?.x || 0) * k), -Math.round((box?.y || 0) * k))
  return canvas
}
async function readPage(view: Preview, force: boolean): Promise<SourcePage> {
  const { width, height, lines } = view
  const page: SourcePage = {
    width,
    height,
    rows: lines,
    photo: view.portrait ? canvasFor(view, true).toDataURL('image/jpeg', 0.94) : '',
  }
  if (!force && lines.reduce((sum, l) => sum + l.text.trim().length, 0) > 12) return page
  try {
    const canvas = canvasFor(view)
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
    if (!png || !window.forma?.ocr) throw Error()
    const result = await window.forma.ocr(new Uint8Array(await png.arrayBuffer()))
    const k = width / canvas.width
    if (!result.length) throw Error()
    page.ocr = true
    page.rows = result.map((r) => ({
      text: r.text,
      x: r.x * k,
      y: r.y * k,
      width: r.width * k,
      size: r.size * k * 1.2,
    }))
  } catch {
    page.warning = lines.length
      ? 'OCR tamamlanamadı. PDF metni kullanıldı.'
      : 'Metin bulunamadı. Bilgileri elle ekleyin.'
  }
  return page
}
type Props = {
  bytes: Uint8Array
  view: Preview
  page: number
  name: string
  dirty: boolean
  close: () => void
  create: (docs: CV[]) => Promise<void>
}
function drafts(pages: SourcePage[], breaks: boolean[], name: string) {
  const groups: { start: number; end: number; cv: CV }[] = []
  let start = 0
  for (let i = 1; i <= pages.length; i++)
    if (i === pages.length || breaks[i]) {
      groups.push({ start, end: i, cv: parseCV(pages.slice(start, i), name.replace(/\.pdf$/i, '')) })
      start = i
    }
  return groups
}
export function ImportDialog({ bytes, view, page, name, dirty, close, create }: Props) {
  const dialog = useRef<HTMLDialogElement>(null),
    area = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<SourcePage[]>([]),
    [splits, setSplits] = useState<boolean[]>([])
  const [groups, setGroups] = useState<ReturnType<typeof drafts>>([]),
    [index, setIndex] = useState(0)
  const [progress, setProgress] = useState(''),
    [error, setError] = useState(''),
    [saving, setSaving] = useState(false)
  const [source, setSource] = useState(false),
    [open, setOpen] = useState('person'),
    [changed, setChanged] = useState(false)
  const [selected, select] = useState<Template[]>(['atlas']),
    [active, setActive] = useState<Template>('atlas')
  const [scale, setScale] = useState(0.5),
    [zoom, setZoom] = useState(false),
    [count, setCount] = useState(1),
    [bad, setBad] = useState(false)
  const onCount = useCallback((n: number, b: boolean) => {
    setCount(n)
    setBad(b)
  }, [])
  const [force, setForce] = useState(false)
  const current = groups[index],
    cv = current?.cv
  const template = templates.find((t) => t.id === active)!
  const ready = groups.length > 0 && !progress
  useLayoutEffect(() => {
    dialog.current!.showModal()
  }, [])
  useLayoutEffect(() => {
    if (!area.current) return
    const el = area.current
    const observer = new ResizeObserver(() =>
      setScale(Math.max(0.18, Math.min((el.clientWidth - 48) / WIDTH, (el.clientHeight - 35) / HEIGHT))),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [ready])
  useEffect(() => {
    let stop = false
    async function analyze() {
      const result: SourcePage[] = []
      for (let i = 0; i < view.count; i++) {
        if (stop) return
        setProgress('Sayfa ' + (i + 1) + ' / ' + view.count)
        await new Promise((r) => setTimeout(r, 12))
        const v = i === page ? view : await preview(bytes, i)
        if (stop) return
        if (force || !v.lines.length) setProgress('Metin tanıma · ' + (i + 1) + ' / ' + view.count)
        result.push(await readPage(v, force))
      }
      if (stop) return
      const breaks = pageBreaks(result)
      setGroups(drafts(result, breaks, name))
      setIndex(0)
      setChanged(false)
      setPages(result)
      setSplits(breaks)
      setProgress('')
    }
    void analyze().catch(() => {
      if (!stop) {
        setError('Analiz tamamlanamadı. PDF sayfalarını kontrol edin.')
        setProgress('')
      }
    })
    return () => {
      stop = true
    }
  }, [force])
  function canReset() {
    return !changed || confirm('Alanlarda yaptığınız değişiklikler sıfırlanacak. Devam edilsin mi?')
  }
  function cancel() {
    if (!saving && (!changed || confirm('Aktarımda yaptığınız düzeltmeler silinsin mi?'))) close()
  }
  function pick(id: string) {
    setSource(false)
    setOpen(id)
    if (id)
      requestAnimationFrame(() => document.getElementById('form-' + id)?.scrollIntoView({ block: 'start' }))
  }
  const [compare, setCompare] = useState(false)
  function toggle(id: Template) {
    setActive(id)
    select(selected.includes(id) ? selected.filter((t) => t !== id) : [...selected, id])
  }
  function split(i: number) {
    if (!canReset()) return
    const next = splits.map((v, j) => (i === j ? !v : v))
    setSplits(next)
    setGroups(drafts(pages, next, name))
    setChanged(false)
    setIndex(0)
    setOpen('person')
  }
  async function finish() {
    setSaving(true)
    try {
      await create(groups.flatMap((g) => variations(g.cv, selected)))
    } catch {
      setSaving(false)
      setError('Taslaklar kaydedilemedi. Depolama alanını kontrol edin.')
    }
  }
  const empty = groups.some(
    (g) =>
      !Object.entries(g.cv.profile).some(([k, v]) => k !== 'photo' && v.trim()) &&
      !g.cv.sections.some(hasContent),
  )
  const total = groups.length * selected.length
  return createPortal(
    <dialog
      ref={dialog}
      className="transfer"
      aria-label="Şablona aktar"
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
    >
      <header className="transfer-top">
        <h2>
          <StackSimple weight="fill" />
          Şablona aktar
        </h2>
        <span>
          {name} · {view.count} sayfa
        </span>
        {groups.length > 1 && (
          <select
            aria-label="İncelenen CV"
            value={index}
            onChange={(e) => {
              setIndex(+e.target.value)
              setOpen('person')
            }}
          >
            {groups.map((g, i) => (
              <option key={g.cv.id} value={i}>
                {i + 1}. CV · {g.cv.profile.first} {g.cv.profile.last} (s. {g.start + 1}
                {g.end > g.start + 1 ? '–' + g.end : ''})
              </option>
            ))}
          </select>
        )}
        <button title="Aktarımı kapat" className="icon" disabled={saving} onClick={cancel}>
          <X />
        </button>
      </header>
      {!ready ? (
        <div className="transfer-load" role="status">
          <h2>{error || 'CV bilgileri cihazda okunuyor…'}</h2>
          <p>{progress}</p>
          <button className="outline" onClick={cancel}>
            Vazgeç
          </button>
        </div>
      ) : (
        <>
          <section className="transfer-body">
            <div className="transfer-left">
              <nav className="transfer-tabs">
                <button aria-pressed={!source} onClick={() => setSource(false)}>
                  Bilgileri kontrol et
                </button>
                <button aria-pressed={source} onClick={() => setSource(true)}>
                  PDF metni ve sayfalar
                </button>
              </nav>
              {pages.some((p) => p.warning || p.ocr) && (
                <p className="transfer-warn" role="status">
                  {pages.some((p) => p.warning)
                    ? 'Bazı sayfalar okunamadı. PDF metnini kontrol edin.'
                    : 'OCR kullanıldı. Özellikle ad, tarih ve sayıları kontrol edin.'}
                </p>
              )}
              {source ? (
                <div className="transfer-text panel">
                  <p className="hint">
                    {view.count > 1
                      ? 'Aynı dosyadaki farklı CV’leri ayırmak için yeni CV’nin başladığı sayfayı işaretleyin. '
                      : ''}
                    Metin eksikse sayfaları görüntü olarak tekrar okuyabilirsiniz.
                  </p>
                  <button
                    className="outline"
                    onClick={() => {
                      if (canReset()) {
                        setError('')
                        setForce(!force)
                      }
                    }}
                  >
                    {force ? 'PDF metnine dön' : 'OCR ile tekrar oku'}
                  </button>
                  {pages.map((p, i) => (
                    <section key={i}>
                      <h3>
                        Sayfa {i + 1} {p.ocr ? '· OCR' : ''}
                      </h3>
                      {i > 0 && (
                        <label className="row">
                          <input type="checkbox" checked={splits[i]} onChange={() => split(i)} />
                          Bu sayfadan yeni CV başlat
                        </label>
                      )}
                      {p.warning && <p className="notice">{p.warning}</p>}
                      <p>{p.rows.map((r) => r.text).join('\n')}</p>
                    </section>
                  ))}
                </div>
              ) : (
                <Editor
                  key={cv.id}
                  cv={{ ...cv, template: active }}
                  open={open}
                  pick={pick}
                  notify={setError}
                  update={(part) => {
                    setGroups(groups.map((g, i) => (i === index ? { ...g, cv: { ...cv, ...part } } : g)))
                    setChanged(true)
                    setError('')
                  }}
                />
              )}
            </div>
            <section className="transfer-stage">
              <div className="row between">
                <b>
                  {template.name} · {count} sayfa{!selected.includes(active) ? ' · Seçili değil' : ''}
                </b>
                <button className="link" onClick={() => setCompare(!compare)}>
                  {compare ? 'Tek önizleme' : 'Karşılaştır'}
                </button>
                {!compare && (
                  <button className="link" onClick={() => setZoom(!zoom)}>
                    {zoom ? 'Sayfaya sığdır' : 'Yakınlaştır'}
                  </button>
                )}
              </div>
              {compare && <Compare cv={{ ...cv, template: active }} keep={false} />}
              <div className="transfer-paper" ref={area} hidden={compare}>
                <div className="sheets">
                  <Paper
                    cv={{ ...cv, template: active }}
                    scale={zoom ? Math.max(scale, 0.86) : scale}
                    pick={pick}
                    onCount={onCount}
                  />
                </div>
              </div>
              <div className="transfer-options">
                <div className="row between">
                  <b>Şablonlar · {selected.length} seçili</b>
                  <button
                    className="link"
                    onClick={() =>
                      select(selected.length === templates.length ? [] : templates.map((t) => t.id))
                    }
                  >
                    {selected.length === templates.length ? 'Seçimi kaldır' : 'Tümünü seç'}
                  </button>
                </div>
                <div className="transfer-tiles">
                  {templates.map((t) => (
                    <button
                      key={t.id}
                      aria-pressed={selected.includes(t.id)}
                      className={active === t.id ? 'previewing' : ''}
                      onClick={() => toggle(t.id)}
                      title={t.description}
                    >
                      <div className="tile">
                        <Thumb cv={{ ...cv, template: t.id }} />
                        {selected.includes(t.id) && <Check weight="bold" />}
                      </div>
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </section>
          <footer>
            <div>
              {error ? (
                <p role="alert" className="notice">
                  {error}
                </p>
              ) : empty ? (
                'Boş CV var. Bilgileri ekleyin veya sayfa ayrımını düzenleyin.'
              ) : bad ? (
                'Bir alan sayfaya sığmıyor. İçeriği kontrol edin.'
              ) : (
                <>
                  <b>
                    {groups.length} CV × {selected.length} şablon
                  </b>
                  <small>
                    {dirty
                      ? 'Taslaklar CV’lerim’e eklenir. PDF düzenleyici açık kalır.'
                      : 'Her seçim CV’lerim’e ayrı bir taslak olarak kaydedilir. Kaynak PDF korunur.'}
                  </small>
                </>
              )}
            </div>
            <button className="outline" disabled={saving} onClick={cancel}>
              Vazgeç
            </button>
            <button className="primary" disabled={saving || empty || !total} onClick={finish}>
              <Check />
              {saving ? 'Kaydediliyor…' : total ? total + ' CV oluştur' : 'Şablon seçin'}
            </button>
          </footer>
        </>
      )}
    </dialog>,
    document.body,
  )
}
