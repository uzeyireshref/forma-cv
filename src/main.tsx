import { lazy, Suspense, useEffect, useCallback, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { StackSimple } from '@phosphor-icons/react/dist/csr/StackSimple'
import { FolderOpen } from '@phosphor-icons/react/dist/csr/FolderOpen'
import { CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown'
import { ArrowCounterClockwise } from '@phosphor-icons/react/dist/csr/ArrowCounterClockwise'
import { ArrowClockwise } from '@phosphor-icons/react/dist/csr/ArrowClockwise'
import { PencilSimple } from '@phosphor-icons/react/dist/csr/PencilSimple'
import { DownloadSimple } from '@phosphor-icons/react/dist/csr/DownloadSimple'
import { FilePdf } from '@phosphor-icons/react/dist/csr/FilePdf'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { Minus } from '@phosphor-icons/react/dist/csr/Minus'
import { Plus } from '@phosphor-icons/react/dist/csr/Plus'
import { CornersOut } from '@phosphor-icons/react/dist/csr/CornersOut'
import { Eye } from '@phosphor-icons/react/dist/csr/Eye'
import { TextAlignLeft } from '@phosphor-icons/react/dist/csr/TextAlignLeft'
import { Palette } from '@phosphor-icons/react/dist/csr/Palette'
import { FilePlus } from '@phosphor-icons/react/dist/csr/FilePlus'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/manrope'
import '@fontsource-variable/source-serif-4'
import './app.css'
import { blank, filePhoto, hasContent, sample, type CV } from './model'
import { read, write, savePDF, type Library } from './storage'
import { Paper, WIDTH, HEIGHT } from './Paper'
import { Editor, Design, Folder } from './Panels'
import { Assistant } from './Assistant'
import { eraseCV, recordUndo, type ChangeRef } from './memory'
const PdfEditor = lazy(() => import('./PdfEditor'))

function App({ initial, failed }: { initial: Library; failed: boolean }) {
  const [library, setLibrary] = useState(initial)
  const { docs, id } = library
  const cv = docs.find((x) => x.id === id)!
  const [undo, setUndo] = useState<CV[]>([]),
    [redo, setRedo] = useState<CV[]>([])
  const [folder, setFolder] = useState(false),
    [open, setOpen] = useState('person'),
    [tab, setTab] = useState('edit')
  const [status, setStatus] = useState('Kaydediliyor'),
    [msg, notify] = useState(''),
    [busy, setBusy] = useState(false)
  const [count, setCount] = useState(1),
    [bad, setBad] = useState(false),
    [zoom, setZoom] = useState(0),
    [fit, setFit] = useState(0.65)
  const [pdf, setPdf] = useState<File>()
  const edits = useRef(new WeakMap<CV, ChangeRef>())
  const file = useRef<HTMLInputElement>(null),
    area = useRef<HTMLDivElement>(null)
  const onCount = useCallback((n: number, err: boolean) => {
    setCount(n)
    setBad(err)
  }, [])
  const scale = zoom || fit
  useEffect(() => {
    if (failed) {
      setStatus('Depolama açılamadı')
      return
    }
    let active = true
    setStatus('Kaydediliyor')
    write(library)
      .then(() => {
        if (active) setStatus('Kaydedildi')
      })
      .catch(() => {
        if (active) setStatus('Kayıt başarısız')
      })
    return () => {
      active = false
    }
  }, [library])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => notify(''), 4200)
    return () => clearTimeout(t)
  }, [msg])
  useEffect(() => {
    if (!area.current) return
    const el = area.current
    const observer = new ResizeObserver(() => {
      if (el.clientWidth)
        setFit(Math.max(0.3, Math.min((el.clientWidth - 46) / WIDTH, (el.clientHeight - 36) / HEIGHT, 1.18)))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [pdf, tab])
  function choose(doc: CV) {
    setLibrary({ docs: docs.some((d) => d.id === doc.id) ? docs : [...docs, doc], id: doc.id })
    setUndo([])
    setRedo([])
    setFolder(false)
    setZoom(0)
    pick('person')
    area.current?.scrollTo(0, 0)
  }
  function remove(key: string) {
    void eraseCV(key).catch(() => notify('Sohbet geçmişi silinemedi.'))
    const rest = docs.filter((d) => d.id !== key)
    if (!rest.length) rest.push(blank())
    setLibrary({ docs: rest, id: key === id ? rest[0].id : id })
    if (key === id) {
      setUndo([])
      setRedo([])
      pick('person')
    }
  }
  function replace(doc: CV) {
    setLibrary((prev) => ({
      ...prev,
      docs: prev.docs.map((d) => (d.id === doc.id ? { ...doc, updated: Date.now() } : d)),
    }))
  }
  function update(change: Partial<CV>, ref?: ChangeRef) {
    if (ref) edits.current.set(cv, ref)
    setUndo((prev) => [...prev.slice(-59), cv])
    setRedo([])
    replace({ ...cv, ...change })
  }
  function go(back: boolean) {
    const list = back ? undo : redo
    if (!list.length) return
    const ref = edits.current.get(list.at(-1)!)
    if (ref) {
      edits.current.set(cv, ref)
      void recordUndo(ref, back).catch(() => notify('Geçmiş kaydedilemedi.'))
    }
    replace(list.at(-1)!)
    if (back) {
      setUndo(list.slice(0, -1))
      setRedo([...redo, cv])
    } else {
      setRedo(list.slice(0, -1))
      setUndo([...undo, cv])
    }
  }
  function pick(key: string) {
    setOpen(key)
    setTab('edit')
    if (key)
      requestAnimationFrame(() => document.getElementById('form-' + key)?.scrollIntoView({ block: 'start' }))
  }
  async function download() {
    if (busy) return
    if (!Object.values(cv.profile).some((v) => v.trim()) && !cv.sections.some(hasContent)) {
      notify('PDF için önce CV içeriği ekleyin.')
      return
    }
    if (bad) {
      notify('Tek bir alan sayfayı aşıyor. Metni kısaltın veya yazıyı küçültün.')
      return
    }
    setBusy(true)
    try {
      await document.fonts.ready
      await Promise.all(
        [...document.querySelectorAll<HTMLImageElement>('.sheet img')].map((img) => img.decode()),
      )
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      if (await savePDF(cv.title)) notify('PDF kaydedildi.')
    } catch {
      notify('PDF kaydedilemedi. Dosya adını ve yazma iznini kontrol edin.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (pdf || folder || document.querySelector('dialog[open]') || !(e.ctrlKey || e.metaKey)) return
      const k = e.key.toLowerCase()
      if (k === 'z' || k === 'y') {
        e.preventDefault()
        go(k === 'z' && !e.shiftKey)
      }
      if (k === 'p' || k === 's') {
        e.preventDefault()
        void download()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const logo = (
    <div className="brand">
      <span>
        <StackSimple weight="fill" />
      </span>
      Forma <b>CV</b>
    </div>
  )
  if (pdf)
    return (
      <Suspense fallback={<div className="loading">PDF araçları yükleniyor…</div>}>
        <PdfEditor
          file={pdf}
          close={() => setPdf(undefined)}
          logo={logo}
          create={async (variants, stay) => {
            const next = { docs: [...docs, ...variants], id: variants[0].id }
            await write(next)
            setLibrary(next)
            setUndo([])
            setRedo([])
            setZoom(0)
            setTab('edit')
            setOpen('person')
            setFolder(false)
            if (!stay) {
              setPdf(undefined)
              notify(variants.length + ' taslak CV’lerim’e eklendi.')
            }
          }}
        />
      </Suspense>
    )
  return (
    <>
      <header className="toolbar">
        {logo}
        <button className="subtle folder" onClick={() => setFolder(true)}>
          <FolderOpen />
          CV’lerim
          <CaretDown size={14} />
        </button>
        <i />
        <label className="title">
          <input
            aria-label="Belge adı"
            value={cv.title}
            maxLength={85}
            onChange={(e) => update({ title: e.target.value })}
            placeholder="Belge adı"
          />
          <PencilSimple />
        </label>
        <span className={'status ' + (status.startsWith('Kayded') ? '' : 'err')}>
          {status === 'Kaydedildi' && <CheckCircle weight="fill" />}
          {status}
        </span>
        <div className="end row tight">
          <button className="icon" onClick={() => go(true)} disabled={!undo.length} title="Geri al (Ctrl+Z)">
            <ArrowCounterClockwise />
          </button>
          <button className="icon" onClick={() => go(false)} disabled={!redo.length} title="Yinele (Ctrl+Y)">
            <ArrowClockwise />
          </button>
        </div>
        <i />
        <button title="Boş CV oluştur" className="icon new" onClick={() => choose(blank())}>
          <FilePlus />
        </button>
        <button className="outline" onClick={() => file.current?.click()}>
          <FilePdf />
          PDF aç
        </button>
        <input
          hidden
          ref={file}
          type="file"
          accept="application/pdf,.pdf"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) setPdf(f)
          }}
        />
        <Assistant mode="cv" cv={cv} apply={update} />
        <button className="primary" onClick={download} disabled={busy}>
          <DownloadSimple weight="bold" />
          {busy ? 'Hazırlanıyor…' : 'PDF indir'}
        </button>
      </header>
      <nav className="tabs">
        {['edit', 'preview', 'design'].map((key, i) => (
          <button key={key} className={key === tab ? 'link' : ''} onClick={() => setTab(key)}>
            {[<TextAlignLeft />, <Eye />, <Palette />][i]}
            {['İçerik', 'Önizleme', 'Tasarım'][i]}
          </button>
        ))}
      </nav>
      <main className={'workspace ' + tab}>
        <Editor {...{ cv, update, open, pick, notify }} />
        <section className="stage">
          <div className="controls">
            <span className="row">
              <Eye />
              Önizleme
            </span>
            <div className="row zoomBar">
              <button
                className="icon"
                title="Uzaklaştır"
                disabled={scale <= 0.3}
                onClick={() => setZoom(Math.max(0.3, scale - 0.1))}
              >
                <Minus />
              </button>
              <button className="percent" title="Gerçek boyut" onClick={() => setZoom(1)}>
                %{Math.round(scale * 100)}
              </button>
              <button
                className="icon"
                title="Yakınlaştır"
                disabled={scale >= 1.8}
                onClick={() => setZoom(Math.min(1.8, scale + 0.1))}
              >
                <Plus />
              </button>
              <i />
              <button className="icon" title="Sayfaya sığdır" onClick={() => setZoom(0)}>
                <CornersOut />
              </button>
            </div>
            <span>A4 · {count} sayfa</span>
          </div>
          {(bad || (!Object.values(cv.profile).some(Boolean) && !cv.sections.some(hasContent))) && (
            <div className="screen-only notice">
              {bad ? 'Bir alan sayfaya sığmıyor. Metni kısaltın.' : 'Kişisel bilgilerinizi girerek başlayın.'}
            </div>
          )}
          <div className="canvas" ref={area}>
            <div className="sheets">
              <Paper {...{ cv, scale, pick, onCount }} />
            </div>
          </div>
        </section>
        <Design {...{ cv, update }} />
      </main>
      {folder && <Folder {...{ docs, cv, choose, remove }} close={() => setFolder(false)} />}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </>
  )
}
async function start() {
  const root = createRoot(document.getElementById('root')!)
  const first = sample()
  let failed = false
  const stored = await read().catch(() => {
    failed = true
    return undefined
  })
  if (!stored) {
    try {
      const image = await (await fetch(first.profile.photo)).blob()
      first.profile.photo = await filePhoto(new File([image], 'deniz.png', { type: 'image/png' }))
    } catch {
      /* Use the bundled portrait when the browser cannot encode the sample. */
    }
  }
  const initial = stored || { docs: [first], id: first.id }
  root.render(<App initial={initial} failed={failed} />)
}
void start()
