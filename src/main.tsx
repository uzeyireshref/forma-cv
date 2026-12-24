import { lazy, Suspense, useEffect, useLayoutEffect, useCallback, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { StackSimple } from '@phosphor-icons/react/dist/csr/StackSimple'
import { FolderOpen } from '@phosphor-icons/react/dist/csr/FolderOpen'
import { Briefcase } from '@phosphor-icons/react/dist/csr/Briefcase'
import { ApplicationDialog } from './ApplicationDialog'
import { detached, freeze } from './applications'
import { CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown'
import { ArrowCounterClockwise } from '@phosphor-icons/react/dist/csr/ArrowCounterClockwise'
import { ArrowClockwise } from '@phosphor-icons/react/dist/csr/ArrowClockwise'
import { PencilSimple } from '@phosphor-icons/react/dist/csr/PencilSimple'
import { DownloadSimple } from '@phosphor-icons/react/dist/csr/DownloadSimple'
import { FilePdf } from '@phosphor-icons/react/dist/csr/FilePdf'
import { ListChecks } from '@phosphor-icons/react/dist/csr/ListChecks'
import { checkOutput, goToField, preparePrint, saveChecked } from './printCheck'
import type { Proof } from './preflight'
import './printReview.css'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { Minus } from '@phosphor-icons/react/dist/csr/Minus'
import { Plus } from '@phosphor-icons/react/dist/csr/Plus'
import { CornersOut } from '@phosphor-icons/react/dist/csr/CornersOut'
import { ArrowsOutLineHorizontal } from '@phosphor-icons/react/dist/csr/ArrowsOutLineHorizontal'
import { ArrowsDownUp } from '@phosphor-icons/react/dist/csr/ArrowsDownUp'
import { Eye } from '@phosphor-icons/react/dist/csr/Eye'
import { Check } from '@phosphor-icons/react/dist/csr/Check'
import { TextAlignLeft } from '@phosphor-icons/react/dist/csr/TextAlignLeft'
import { Palette } from '@phosphor-icons/react/dist/csr/Palette'
import { FilePlus } from '@phosphor-icons/react/dist/csr/FilePlus'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/manrope'
import '@fontsource-variable/source-serif-4'
import './app.css'
import { Home, type HomePage } from './Home'
import { blank, hasContent, type CV } from './model'
import { read, savePDF, archivedPDF, type Archive, type Library } from './storage'
import { Drafts, type SaveStatus } from './drafts'
import { choices, columnLabel, reorder, type Place } from './order'
import { InlineEditor, changeField, fieldValue, locateField, revealField, type Field } from './InlineEditor'
import { Paper, WIDTH, HEIGHT } from './Paper'
import { Editor, Design, Folder } from './Panels'
import { settings, initialZoom } from './preferences'
import { Assistant, AssistantDialog } from './AssistantButton'
import { eraseCV, recordUndo, type ChangeRef } from './memory'
const PdfEditor = lazy(() => import('./PdfEditor'))
const PrintReview = lazy(() => import('./PrintReview'))

function App({ initial }: { initial: Library }) {
  const [home, setHome] = useState<HomePage | undefined>('home')
  const [placeholder] = useState(blank)
  const [transfer, setTransfer] = useState<boolean | 'extract'>(false)
  const [jobReview, reviewJob] = useState(false)
  const [library, setLibrary] = useState(initial)
  const { docs, id } = library
  const cv = docs.find((x) => x.id === id) ?? placeholder
  const sent = cv.application?.sentAt
  const [applications, setApplications] = useState(false)
  const lastExport = useRef<Proof | undefined>(undefined)
  const [review, setReview] = useState<Proof>()
  const [warningCount, setWarningCount] = useState<number>()
  const active = useRef(cv)
  useLayoutEffect(() => {
    active.current = cv
    if (lastExport.current?.cv !== cv) lastExport.current = undefined
    setReview(undefined)
    setWarningCount(lastExport.current?.report.findings.length)
  }, [cv])
  const [undo, setUndo] = useState<CV[]>([]),
    [redo, setRedo] = useState<CV[]>([])
  const [inline, setInline] = useState<{ address: Field; original: CV; undo: CV[]; redo: CV[] }>()
  const [folder, setFolder] = useState(false),
    [open, setOpen] = useState('person'),
    [tab, setTab] = useState('edit')
  const [status, setStatus] = useState<SaveStatus>('Kaydedildi'),
    [msg, notify] = useState(''),
    [busy, setBusy] = useState(false)
  const [count, setCount] = useState(1),
    [bad, setBad] = useState(false),
    [zoom, setZoom] = useState<number | 'width'>(initialZoom),
    [wide, setWide] = useState(1),
    [fit, setFit] = useState(0.65)
  const [pdf, setPdf] = useState<File>()
  const [sorting, setSorting] = useState(false)
  const sortButton = useRef<HTMLButtonElement>(null)
  const edits = useRef(new WeakMap<CV, ChangeRef>())
  const file = useRef<HTMLInputElement>(null),
    area = useRef<HTMLDivElement>(null)
  const onCount = useCallback((n: number, err: boolean) => {
    setCount(n)
    setBad(err)
  }, [])
  const scale = zoom === 'width' ? wide : zoom || (sorting ? Math.max(fit, Math.min(wide, 0.9)) : fit)
  const [drafts] = useState(
    () =>
      new Drafts(initial, setStatus, (key) => {
        void eraseCV(key).catch(() => notify('Sohbet geçmişi silinemedi.'))
      }),
  )
  useLayoutEffect(() => {
    const close = window.forma?.onCloseRequest(async () => {
      await drafts.flush()
    })
    const prevent = (event: BeforeUnloadEvent) => {
      if (drafts.dirty) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    const hidden = () => {
      if (document.hidden) void drafts.flush()
    }
    window.addEventListener('beforeunload', prevent)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      close?.()
      window.removeEventListener('beforeunload', prevent)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [drafts])
  useLayoutEffect(() => {
    drafts.schedule(library)
  }, [drafts, library])
  useLayoutEffect(() => {
    window.forma?.pending(status !== 'Kaydedildi')
  }, [status])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => notify(''), 4200)
    return () => clearTimeout(t)
  }, [msg])
  useEffect(() => {
    if (!area.current) return
    const el = area.current
    const observer = new ResizeObserver(() => {
      if (el.clientWidth) {
        setWide(Math.max(0.3, Math.min((el.clientWidth - 46) / WIDTH, 1.8)))
        setFit(Math.max(0.3, Math.min((el.clientWidth - 46) / WIDTH, (el.clientHeight - 36) / HEIGHT, 1.18)))
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [pdf, tab, home])
  function choose(doc: CV) {
    setHome(undefined)
    if (home && doc === cv) {
      setZoom(initialZoom())
      return
    }
    setInline(undefined)
    lastExport.current = undefined
    setSorting(false)
    setLibrary({ docs: docs.some((d) => d.id === doc.id) ? docs : [...docs, doc], id: doc.id })
    setUndo([])
    setRedo([])
    setFolder(false)
    setZoom(initialZoom())
    pick('person')
    area.current?.scrollTo(0, 0)
  }
  function remove(key: string) {
    const rest = docs.filter((d) => d.id !== key)
    if (!rest.length) {
      setFolder(false)
      setHome('home')
    }
    setLibrary({ docs: rest, id: key === id ? rest[0]?.id || '' : id })
    if (key === id) {
      setInline(undefined)
      setSorting(false)
      setUndo([])
      setRedo([])
      pick('person')
    }
  }
  function replace(doc: CV, proof?: Proof) {
    const next = { ...doc, updated: Date.now() }
    if (proof && proof.cv === doc) lastExport.current = { ...proof, cv: next }
    setLibrary((prev) => ({
      ...prev,
      docs: prev.docs.map((d) => (d.id === doc.id ? next : d)),
    }))
  }
  function update(change: Partial<CV>, ref?: ChangeRef) {
    if (sent) return
    if (ref) edits.current.set(cv, ref)
    setUndo((prev) => [...prev.slice(-59), cv])
    setRedo([])
    replace({ ...cv, ...change })
  }
  function acceptLayout(proof: Proof) {
    if (sent || proof.cv.id !== cv.id || proof.report.findings.some((f) => f.block)) return
    setUndo((prev) => [...prev.slice(-59), cv])
    setRedo([])
    replace(proof.cv, proof)
    setReview(undefined)
    notify('Düzen uygulandı. Ctrl+Z ile geri alabilirsiniz.')
  }
  function go(back: boolean) {
    if (sent) return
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
  function editAt(section: string, target?: HTMLElement) {
    if (sent) return
    const selection = window.getSelection()
    if (
      selection &&
      !selection.isCollapsed &&
      selection.anchorNode &&
      area.current?.contains(selection.anchorNode)
    )
      return
    const address = target && locateField(section, target)
    if (!address) return pick(section)
    setOpen(section)
    setInline({ address, original: cv, undo, redo })
    requestAnimationFrame(() => revealField(address))
  }
  function stopSorting() {
    setSorting(false)
    sortButton.current?.focus({ preventScroll: true })
  }
  const place: Place = (item, to) => {
    const patch = reorder(cv, item, to)
    if (!patch) return
    update(patch)
    const result = choices({ ...cv, ...patch }, item)!
    const name = result.name.length > 38 ? result.name.slice(0, 37) + '…' : result.name
    notify(name + ' · ' + columnLabel(result.home) + ' · ' + (result.position + 1) + '. sıraya taşındı.')
  }
  function finishField(cancel: boolean) {
    if (!inline) return
    if (cancel && cv !== inline.original) {
      replace(inline.original)
      setUndo(inline.undo)
      setRedo(inline.redo)
    }
    setInline(undefined)
  }
  function nextField(direction: number) {
    if (!inline) return
    const { section, entry, field } = inline.address
    const fields = [...area.current!.querySelectorAll<HTMLElement>('.sheet [data-field]')]
    const matches = (el: HTMLElement) => {
      const block = el.closest<HTMLElement>('.block')!
      return block.dataset.part === section && block.dataset.entry === entry && el.dataset.field === field
    }
    const i = fields.findIndex(matches)
    if (i === -1) return finishField(false)
    let j = i + direction
    while (fields[j] && matches(fields[j])) j += direction
    const target = fields[j]
    if (!target) return finishField(false)
    editAt(target.closest<HTMLElement>('.block')!.dataset.part!, target)
  }
  async function saveApplications(nextDocs: CV[], active: string, message: string, archive?: Archive) {
    if (!(await drafts.flush())) throw Error('Taslağı kaydedip tekrar deneyin.')
    const next = { docs: nextDocs, id: active }
    await drafts.importLibrary(next, archive)
    setLibrary(next)
    if (next.docs.find((d) => d.id === active) !== cv) {
      setUndo([])
      setRedo([])
      setInline(undefined)
      setSorting(false)
      lastExport.current = undefined
      setZoom(initialZoom())
      pick('person')
      area.current?.scrollTo(0, 0)
    }
    setHome(undefined)
    setApplications(false)
    notify(message)
  }
  async function saveJob(next: CV[], active: string, message: string, review = false) {
    await saveApplications(next, active, message)
    reviewJob(review)
  }
  async function checked() {
    if (!area.current || active.current !== cv) throw Error('CV değişti. Yeniden kontrol edin.')
    if (lastExport.current?.cv === cv) return lastExport.current
    const el = area.current
    const result = await checkOutput(cv, el, bad)
    if (active.current !== cv || el !== area.current) throw Error('CV değişti. Yeniden kontrol edin.')
    lastExport.current = result
    setWarningCount(result.report.findings.length)
    return result
  }
  async function archive() {
    if (!window.forma?.renderPDF) throw Error('PDF sabitlemek için masaüstü uygulamasını kullanın.')
    if (bad || (!Object.values(cv.profile).some((v) => v.trim()) && !cv.sections.some(hasContent)))
      throw Error('PDF içeriğini ve sayfa taşmalarını kontrol edin.')
    const { bytes, report } = await checked()
    if (report.findings.some((f) => f.block)) throw Error('Önce PDF kontrolü ekranındaki engelleri giderin.')
    await saveApplications(
      docs.map((d) => (d.id === id ? freeze(d) : d)),
      id,
      'Gönderilen sürüm ve PDF sabitlendi.',
      { id, bytes },
    )
  }
  async function saveProof(proof: Proof) {
    try {
      setBusy(true)
      if (await saveChecked(proof, active.current)) {
        setReview(undefined)
        notify('PDF kaydedildi.')
      }
    } finally {
      setBusy(false)
    }
  }
  async function download(reviewOnly = false) {
    if (busy) return
    if (!sent && !Object.values(cv.profile).some((v) => v.trim()) && !cv.sections.some(hasContent)) {
      notify('PDF için önce CV içeriği ekleyin.')
      return
    }
    if (!sent && bad && !window.forma) {
      notify('Tek bir alan sayfayı aşıyor. Metni kısaltın veya yazıyı küçültün.')
      return
    }
    setBusy(true)
    try {
      await drafts.flush()
      if (!sent && window.forma) {
        const result = await checked()
        if (reviewOnly || result.report.findings.some((f) => f.block)) setReview(result)
        else await saveProof(result)
      } else {
        if (!sent && area.current) await preparePrint(area.current)
        if (await savePDF(cv.title, sent ? await archivedPDF(cv.id) : undefined)) notify('PDF kaydedildi.')
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : 'PDF kaydedilemedi. Dosya adını ve yazma iznini kontrol edin.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (home || pdf || folder || document.querySelector('dialog[open]') || !(e.ctrlKey || e.metaKey)) return
      const k = e.key.toLowerCase()
      if (k === 'z' || k === 'y') {
        if (inline) return
        e.preventDefault()
        go(k === 'z' && !e.shiftKey)
      }
      if (k === 's' && !e.shiftKey) {
        e.preventDefault()
        void drafts.flush().then((ok) => {
          if (ok) notify('Taslak kaydedildi.')
        })
      } else if (k === 'p' || k === 's') {
        e.preventDefault()
        void download()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function openPdf(file: File, importMode: boolean | 'extract' = false) {
    if (busy || !(await drafts.flush())) return
    setSorting(false)
    setTransfer(importMode)
    setPdf(file)
  }
  async function goHome() {
    if (busy || !(await drafts.flush())) return
    setInline(undefined)
    setSorting(false)
    setHome('home')
    notify('')
  }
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
          fromHome={!!home}
          importMode={transfer}
          close={() => setPdf(undefined)}
          logo={logo}
          create={async (variants, stay) => {
            const next = { docs: [...docs, ...variants], id: variants[0].id }
            await drafts.importLibrary(next)
            setLibrary(next)
            setUndo([])
            setRedo([])
            setZoom(initialZoom())
            setTab('edit')
            setOpen('person')
            setFolder(false)
            if (!stay) {
              setHome(undefined)
              setPdf(undefined)
              notify(variants.length + ' taslak CV’lerim’e eklendi.')
            }
          }}
        />
      </Suspense>
    )
  if (home)
    return (
      <Home
        page={home}
        navigate={setHome}
        logo={logo}
        docs={docs}
        current={id}
        saveJob={saveJob}
        choose={choose}
        remove={remove}
        rename={(doc, title) => {
          if (!doc.application?.sentAt) replace({ ...doc, title })
        }}
        openPdf={openPdf}
        status={status}
        retry={() => void drafts.flush()}
        notice={msg}
      />
    )
  return (
    <>
      <header className="toolbar">
        <button
          className="home-back"
          disabled={busy}
          aria-label="Ana sayfaya dön"
          title="Ana sayfaya dön"
          onClick={goHome}
        >
          {logo}
        </button>
        <button className="subtle folder" onClick={() => setFolder(true)}>
          <FolderOpen />
          CV’lerim
          <CaretDown size={14} />
        </button>
        {!sent && (
          <button
            className="link applications-open"
            disabled={busy}
            title={cv.application ? 'Başvuru ayrıntıları' : 'Başvuru hazırla'}
            onClick={() => {
              setSorting(false)
              setApplications(true)
            }}
          >
            <Briefcase />
            Başvuru
          </button>
        )}
        <i />
        <label className="title">
          <input
            aria-label="Belge adı"
            readOnly={!!sent}
            value={cv.title}
            maxLength={85}
            onChange={(e) => update({ title: e.target.value })}
            placeholder="Belge adı"
          />
          <PencilSimple />
        </label>
        <span className="status" role="status" hidden={status === 'Kayıt başarısız'}>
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
            if (f) void openPdf(f)
          }}
        />
        {!sent && <Assistant mode="cv" cv={cv} apply={update} restore={(value) => choose(detached(value))} />}
        {!sent && window.forma && (
          <button
            className="check-open"
            aria-label="PDF kontrolü"
            title={
              warningCount === undefined ? 'PDF ve ATS kontrolü' : 'PDF kontrolü · ' + warningCount + ' bulgu'
            }
            disabled={busy}
            onClick={() => void download(true)}
          >
            <ListChecks />
            <span>PDF kontrolü</span>
            {!!warningCount && <b>{warningCount}</b>}
          </button>
        )}
        <button className="primary" onClick={() => void download()} disabled={busy}>
          <DownloadSimple weight="bold" />
          {busy ? 'Hazırlanıyor…' : 'PDF indir'}
        </button>
      </header>
      {status === 'Kayıt başarısız' && (
        <div className="save-error screen-only" role="alert">
          <div>
            <strong>Taslak kaydedilemedi.</strong> Değişiklikler bellekte. Kapatmadan önce tekrar deneyin veya
            PDF indirin.
          </div>
          <button className="outline" onClick={() => void drafts.flush()}>
            Tekrar dene
          </button>
        </div>
      )}
      {!sent && (
        <nav className="tabs">
          {['edit', 'preview', 'design'].map((key, i) => (
            <button
              key={key}
              className={key === tab ? 'link' : ''}
              aria-pressed={key === tab}
              onClick={() => {
                setTab(key)
                if (key === 'preview') setZoom('width')
              }}
            >
              {[<TextAlignLeft />, <Eye />, <Palette />][i]}
              {['İçerik', 'Önizleme', 'Tasarım'][i]}
            </button>
          ))}
        </nav>
      )}
      <main className={'workspace ' + (sent ? 'archived' : tab)}>
        {sent && cv.application ? (
          <aside className="panel archive-panel">
            <span className="row">
              <CheckCircle weight="fill" />
              Gönderildi
            </span>
            <h2>{cv.application.company}</h2>
            <p>
              {cv.application.position} · {cv.application.language}
            </p>
            <small>{new Date(sent).toLocaleString('tr-TR')}</small>
            <h3>Ana CV</h3>
            <p>{cv.application.sourceTitle}</p>
            <small>{new Date(cv.application.sourceUpdated).toLocaleString('tr-TR')}</small>
            <p className="hint">Bu sürüm sabit. PDF indir ile arşivlenen dosyanın aynısını alabilirsiniz.</p>
            <button className="outline" onClick={() => choose(detached(cv))}>
              Düzenlenebilir kopya oluştur
            </button>
            {cv.application.posting && (
              <details>
                <summary>İlan metni</summary>
                <p>{cv.application.posting}</p>
              </details>
            )}
          </aside>
        ) : (
          <Editor {...{ cv, update, open, pick, notify, place }} />
        )}
        <section className={'stage' + (sorting ? ' sorting' : '')}>
          <div className="controls">
            <button
              type="button"
              className="sort-toggle"
              disabled={!!sent}
              aria-pressed={sorting}
              title={sorting ? 'Sıralamayı bitir (Esc)' : 'Bölümleri ve kayıtları sırala'}
              ref={sortButton}
              onClick={() => setSorting(!sorting)}
            >
              {sorting ? <Check weight="bold" /> : <ArrowsDownUp weight="bold" />}
              {sorting ? 'Bitti' : 'Sırala'}
            </button>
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
              <button
                className="icon"
                title="Genişliğe sığdır"
                aria-pressed={zoom === 'width'}
                onClick={() => setZoom('width')}
              >
                <ArrowsOutLineHorizontal />
              </button>
              <button className="icon" title="Sayfaya sığdır" onClick={() => setZoom(0)}>
                <CornersOut />
              </button>
            </div>
            <span>A4 · {count} sayfa</span>
          </div>
          {sorting && (
            <div id="sort-help" className="sort-help screen-only">
              Tutamacı sürükleyin veya tıklayıp konum seçin. ↑ ↓ ile taşıyın, Esc ile çıkın.
            </div>
          )}
          {(bad || (!Object.values(cv.profile).some(Boolean) && !cv.sections.some(hasContent))) && (
            <div className="screen-only notice">
              {bad ? 'Bir alan sayfaya sığmıyor. Metni kısaltın.' : 'Kişisel bilgilerinizi girerek başlayın.'}
            </div>
          )}
          <div className="canvas" ref={area}>
            <div className="sheets" inert={!!sent}>
              <Paper
                {...{ cv, scale, onCount }}
                pick={editAt}
                place={sorting ? place : undefined}
                stopSorting={stopSorting}
              />
              {inline && (
                <InlineEditor
                  address={inline.address}
                  value={fieldValue(cv, inline.address)}
                  change={(value) => {
                    const patch = changeField(cv, inline.address, value)
                    if (cv === inline.original) update(patch)
                    else replace({ ...cv, ...patch })
                  }}
                  finish={finishField}
                  next={nextField}
                />
              )}
            </div>
          </div>
        </section>
        {!sent && <Design {...{ cv, update }} />}
      </main>
      {folder && <Folder {...{ docs, cv, choose, remove }} close={() => setFolder(false)} />}
      {review && review.cv === cv && (
        <Suspense fallback={null}>
          <PrintReview
            proof={review}
            busy={busy}
            close={() => setReview(undefined)}
            save={() => saveProof(review)}
            go={(at) => {
              setReview(undefined)
              setSorting(false)
              pick(at.section)
              requestAnimationFrame(() => goToField(at))
            }}
            apply={acceptLayout}
          />
        </Suspense>
      )}
      {jobReview && !sent && (
        <Suspense fallback={null}>
          <AssistantDialog
            doc={{
              mode: 'cv',
              cv,
              intent: 'job',
              apply: update,
              restore: (value) => {
                reviewJob(false)
                choose(detached(value))
              },
            }}
            dismiss={() => reviewJob(false)}
          />
        </Suspense>
      )}
      {applications && (
        <ApplicationDialog
          cv={cv}
          docs={docs}
          close={() => setApplications(false)}
          commit={saveJob}
          archive={archive}
        />
      )}
      {msg && (
        <div className="toast" role="status">
          <span>{msg}</span>
          {msg === 'PDF kaydedildi.' && !!warningCount && !sent && (
            <button className="review-saved" onClick={() => void download(true)}>
              {warningCount} uyarıyı incele
            </button>
          )}
        </div>
      )}
    </>
  )
}
document.documentElement.dataset.theme = settings().theme
const root = createRoot(document.getElementById('root')!)
async function start() {
  root.render(<div className="loading">Taslaklar açılıyor…</div>)
  let stored: Library | undefined
  try {
    stored = await read()
  } catch {
    root.render(
      <div className="save-error" role="alert">
        <div>
          <strong>Taslaklar açılamadı.</strong> Diğer Forma CV pencerelerini kapatıp yeniden deneyin. Mevcut
          verilerin üzerine yazılmadı.
        </div>
        <button className="outline" onClick={() => void start()}>
          Tekrar dene
        </button>
      </div>,
    )
    return
  }
  root.render(<App initial={stored || { docs: [], id: '' }} />)
}
void start()
