import {
  Suspense,
  lazy,
  memo,
  useMemo,
  useCallback,
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { GearSix } from '@phosphor-icons/react/dist/csr/GearSix'
import { Sparkle } from '@phosphor-icons/react/dist/csr/Sparkle'
import { Briefcase } from '@phosphor-icons/react/dist/csr/Briefcase'
import './settings.css'
import type { UpdateState } from './storage'
import { ApplicationDialog } from './ApplicationDialog'
import { AssistantDialog } from './AssistantButton'
import { eraseCV } from './memory'
import { House } from '@phosphor-icons/react/dist/csr/House'
import { FolderOpen } from '@phosphor-icons/react/dist/csr/FolderOpen'
import { SquaresFour } from '@phosphor-icons/react/dist/csr/SquaresFour'
import { Star } from '@phosphor-icons/react/dist/csr/Star'
import { MagnifyingGlass } from '@phosphor-icons/react/dist/csr/MagnifyingGlass'
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { ArrowLeft } from '@phosphor-icons/react/dist/csr/ArrowLeft'
import { Plus } from '@phosphor-icons/react/dist/csr/Plus'
import { FilePdf } from '@phosphor-icons/react/dist/csr/FilePdf'
import { FileText } from '@phosphor-icons/react/dist/csr/FileText'
import { Copy } from '@phosphor-icons/react/dist/csr/Copy'
import { Trash } from '@phosphor-icons/react/dist/csr/Trash'
import { PencilSimple } from '@phosphor-icons/react/dist/csr/PencilSimple'
import { Question } from '@phosphor-icons/react/dist/csr/Question'
import { HardDrive } from '@phosphor-icons/react/dist/csr/HardDrive'
import { X } from '@phosphor-icons/react/dist/csr/X'
import { Eye } from '@phosphor-icons/react/dist/csr/Eye'
import { NotePencil } from '@phosphor-icons/react/dist/csr/NotePencil'
import { Swap } from '@phosphor-icons/react/dist/csr/Swap'
import { ArrowUpRight } from '@phosphor-icons/react/dist/csr/ArrowUpRight'
import {
  blank,
  sample,
  filePhoto,
  templates,
  photoFree,
  twoColumns,
  styleOf,
  layoutStyle,
  type Style,
  type Template,
  type CV,
} from './model'
import { detached, design } from './applications'
import { Thumb, Paper, WIDTH, HEIGHT } from './Paper'
import { Modal } from './Panels'
import type { SaveStatus } from './drafts'
import './home.css'

const SettingsDialog = lazy(() => import('./SettingsDialog').then((m) => ({ default: m.SettingsDialog })))
const pages = { home: 'Ana sayfa', library: 'CV’lerim', templates: 'Şablonlar', stars: 'Yıldızlılar' }
export type HomePage = keyof typeof pages
type Props = {
  page: HomePage
  navigate: (page: HomePage) => void
  logo: ReactNode
  docs: CV[]
  current: string
  choose: (cv: CV) => void
  remove: (id: string) => void
  rename: (doc: CV, title: string) => void
  saveJob: (docs: CV[], id: string, message: string, review?: boolean) => Promise<void>
  openPdf: (file: File, transfer: boolean | 'extract') => Promise<void>
  status: SaveStatus
  retry: () => void
  notice: string
}
import { availableLayouts, removeLayout } from './layoutLibrary'
import { withLayout } from './layout'
const filters = ['Tümü', 'Fotoğraflı', 'Fotoğrafsız', 'Tek sütun', 'İki sütun']
const featured: Template[] = ['atlas', 'mira', 'pure', 'navy', 'sage']
const starKey = 'forma.home.stars.v1'
const date = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const title = (doc: CV) => doc.title.trim() || 'İsimsiz CV'
function readStars(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(starKey) || '[]')
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}
function fold(s: string) {
  return s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i').trim()
}
function tags(id: Template) {
  return [photoFree(id) ? filters[2] : filters[1], twoColumns(id) ? filters[4] : filters[3]]
}
const Preview = memo(function Preview({ source, id }: { source: CV; id: Template }) {
  return (
    <div className="home-preview" inert>
      <Thumb cv={design(source, id, false)} />
    </div>
  )
})
function DocumentPreview({ doc, id }: { doc: CV; id: Template }) {
  const frame = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  const [index, show] = useState(0)
  const [total, setTotal] = useState(1)
  const [overflow, setOverflow] = useState(false)
  const preview = useMemo(() => design(doc, id, false), [doc, id])
  const counted = useCallback((n: number, bad: boolean) => {
    setTotal(n)
    setOverflow(bad)
    show((current) => Math.min(current, n - 1))
  }, [])
  useLayoutEffect(() => {
    const el = frame.current!
    const resize = () => setScale(el.clientWidth / WIDTH)
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()
    return () => observer.disconnect()
  }, [])
  return (
    <div className="style-book">
      <div className="home-preview" ref={frame} inert>
        {scale > 0 && (
          <div style={{ position: 'relative', top: -index * HEIGHT * scale }}>
            <Paper cv={preview} scale={scale} pick={() => {}} onCount={counted} />
          </div>
        )}
      </div>
      {total > 1 && (
        <div className="row between">
          <button
            className="icon"
            disabled={!index}
            aria-label="Önceki sayfa"
            onClick={() => show(index - 1)}
          >
            <ArrowLeft />
          </button>
          <span aria-live="polite">
            Sayfa {index + 1} / {total}
          </span>
          <button
            className="icon"
            aria-label="Sonraki sayfa"
            disabled={index === total - 1}
            onClick={() => show(index + 1)}
          >
            <ArrowRight />
          </button>
        </div>
      )}
      {overflow && (
        <small role="alert">Bir alan sayfaya sığmıyor. Oluşturduktan sonra düzeni kontrol et.</small>
      )}
    </div>
  )
}
function StylePicker({
  style,
  docs,
  example,
  choose,
  close,
  next,
  star,
}: {
  style: Style
  docs: CV[]
  example: CV
  choose: Props['choose']
  close: () => void
  next: (delta: number) => void
  star: ReactNode
}) {
  const [selected, select] = useState('')
  const doc = docs.find((d) => d.id === selected)
  const [customName, setCustomName] = useState<string>()
  const name = (doc ? title(doc).slice(0, 82 - style.name.length) + ' · ' : 'Yeni CV · ') + style.name
  function start() {
    const copy = doc ? detached(doc) : blank()
    choose({
      ...(style.layout ? withLayout(copy, style.layout) : design(copy, style.id, false)),
      title: (customName?.trim() || name).slice(0, 85),
    })
  }
  return (
    <Modal title="Şablon önizlemesi" close={close} large>
      <div className="style-review">
        <div className="style-paper">
          <button className="icon" aria-label="Önceki şablon" onClick={() => next(-1)}>
            <ArrowLeft />
          </button>
          {doc ? (
            <DocumentPreview
              key={doc.id + style.id}
              doc={style.layout ? withLayout(doc, style.layout) : doc}
              id={style.id}
            />
          ) : (
            <Preview id={style.id} source={style.layout ? withLayout(example, style.layout) : example} />
          )}
          <button className="icon" aria-label="Sonraki şablon" onClick={() => next(1)}>
            <ArrowRight />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            start()
          }}
        >
          <div>
            <div className="row between">
              <h2>{style.name}</h2>
              {star}
            </div>
            <p>
              {style.description} ·{' '}
              {tags(style.id)
                .filter((t) => !style.description.includes(t))
                .join(' · ')}
            </p>
          </div>
          <label>
            CV bilgileri
            <select aria-label="CV bilgileri" value={selected} onChange={(e) => select(e.target.value)}>
              <option value="">Boş başla</option>
              {docs.length > 0 && (
                <optgroup label="Mevcut CV’den kopyala">
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {title(d)}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <label>
            Yeni belgenin adı
            <input
              value={customName ?? name.slice(0, 85)}
              onChange={(e) => setCustomName(e.target.value)}
              maxLength={85}
            />
          </label>
          <p>
            {doc
              ? 'Bilgiler ayrı bir taslağa kopyalanır. Kaynak belge korunur.'
              : 'Önizlemede örnek bilgiler var. Yeni CV kendi bilgilerin için boş açılır.'}
          </p>
          <button type="submit" className="primary">
            Bu şablonla oluştur <ArrowRight />
          </button>
        </form>
      </div>
    </Modal>
  )
}
export function Home({
  page,
  navigate,
  logo,
  docs,
  current,
  choose,
  remove,
  rename,
  openPdf,
  saveJob,
  status,
  retry,
  notice,
}: Props) {
  const [preferences, showPreferences] = useState(false)
  const [update, setUpdate] = useState<UpdateState>()
  useEffect(() => {
    const desktop = window.forma
    if (!desktop?.onUpdate) return
    const unsubscribe = desktop.onUpdate(setUpdate)
    void desktop.update('status').then(setUpdate)
    return unsubscribe
  }, [])
  const [creator, startCreator] = useState<CV>()
  const approved = useRef<CV | undefined>(undefined)
  const [job, showJob] = useState(false)
  const [example] = useState(sample)
  const [saved, refresh] = useState(availableLayouts)
  const catalogStyles = useMemo<Style[]>(() => [...saved.map(layoutStyle), ...templates], [saved])
  const [stars, setStars] = useState(() =>
    readStars().filter((key) => key.startsWith('template/') || docs.some((doc) => doc.id === key)),
  )
  const [query, search] = useState('')
  const [filter, setFilter] = useState(filters[0])
  const [scope, setScope] = useState('Tümü')
  const [selected, select] = useState<Style>()
  const [help, setHelp] = useState(false)
  const [change, setChange] = useState<{ doc: CV; mode: 'delete' | 'rename' }>()
  const [dragging, setDragging] = useState(false)
  const [dropped, setDropped] = useState<File>()
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const input = useRef<HTMLInputElement>(null),
    file = useRef<HTMLInputElement>(null),
    content = useRef<HTMLElement>(null)
  const transfer = useRef<boolean | 'extract'>(false)
  const term = fold(query)
  const searching = !!term
  const home = page === 'home' && !searching
  const library = page === 'library' && !searching
  const catalog = page === 'templates' && !searching
  const starred = page === 'stars' && !searching
  const ordered = [...docs].sort((a, b) => b.updated - a.updated)
  const master =
    ordered.find((d) => !d.application && d.id === current) || ordered.find((d) => !d.application)
  const recent = [
    ...ordered.filter((d) => d.id === current),
    ...ordered.filter((d) => d.id !== current),
  ].slice(0, 3)
  const matches = ordered.filter((d) => {
    if (starred) return stars.includes(d.id)
    if (library && scope === 'Ana CV’ler' && d.application) return false
    if (library && scope === 'Başvurular' && !d.application) return false
    if (library && scope === 'Gönderilenler' && !d.application?.sentAt) return false
    return (
      !term ||
      fold(
        [
          d.title,
          d.profile.first,
          d.profile.last,
          d.profile.role,
          d.application?.position,
          d.application?.company,
          d.application?.language,
          styleOf(d).name,
        ].join(' '),
      ).includes(term)
    )
  })
  const styles: Style[] = home
    ? featured.map((id) => templates.find((t) => t.id === id)!)
    : catalogStyles.filter((s) => {
        if (starred) return stars.includes('template/' + s.id)
        if (catalog && filter !== filters[0] && !tags(s.id).includes(filter)) return false
        return !term || fold([s.name, s.description, ...tags(s.id)].join(' ')).includes(term)
      })
  const list = home ? recent : matches
  const carousel = catalog ? styles : catalogStyles
  function go(to: HomePage) {
    search('')
    setFilter(filters[0])
    setScope('Tümü')
    setError('')
    navigate(to)
    content.current?.scrollTo(0, 0)
  }
  function fileDialog(importMode: boolean | 'extract') {
    transfer.current = importMode
    file.current?.click()
  }
  function load(file: File, importMode?: boolean | 'extract') {
    if (!/\.pdf$/i.test(file.name) || file.size > 35000000 || !file.size) {
      setError('35 MB veya daha küçük, içi boş olmayan bir PDF dosyası seçin.')
      return
    }
    setError('')
    if (importMode === undefined) setDropped(file)
    else {
      setDropped(undefined)
      void openPdf(file, importMode)
    }
  }
  function star(key: string, name: string) {
    const active = stars.includes(key)
    const label = active ? 'Yıldızdan kaldır' : 'Yıldızla'
    return (
      <button
        type="button"
        className="icon home-star"
        title={label}
        aria-label={name + ' · ' + label}
        aria-pressed={active}
        onClick={() => {
          const next = active ? stars.filter((x) => x !== key) : [...stars, key]
          setStars(next)
          try {
            localStorage.setItem(starKey, JSON.stringify(next))
          } catch {
            setError('Yıldızlar yalnız bu oturumda tutulacak.')
          }
        }}
      >
        <Star weight={active ? 'fill' : 'regular'} />
      </button>
    )
  }
  async function demo() {
    setCreating(true)
    const doc = sample()
    try {
      const image = await (await fetch(doc.profile.photo)).blob()
      doc.profile.photo = await filePhoto(new File([image], 'deniz.png', { type: 'image/png' }))
    } catch {
      /* Use the bundled portrait if re-encoding fails. */
    }
    choose(doc)
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]') || creating) return
      if (e.key === 'Escape' && query) {
        search('')
        return
      }
      if (!e.ctrlKey && !e.metaKey) return
      switch (e.key.toLowerCase()) {
        case 'k':
        case 'f':
          e.preventDefault()
          input.current?.focus()
          input.current?.select()
          break
        case 'n':
          e.preventDefault()
          choose(blank())
          break
        case 'o':
          e.preventDefault()
          fileDialog(false)
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const empty = library
    ? 'Henüz bir CV oluşturmadın.'
    : starred
      ? 'Bir CV veya şablondaki yıldızı seçerek buraya ekleyebilirsin.'
      : 'Eşleşme bulunamadı. Başka bir ad, unvan veya şirket dene.'
  function segment(options: string[], value: string, set: (v: string) => void) {
    return (
      <div className="home-filters">
        {options.map((item) => (
          <button key={item} aria-pressed={value === item} onClick={() => set(item)}>
            {item}
          </button>
        ))}
      </div>
    )
  }
  return (
    <div
      className="home-shell"
      inert={creating}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) setDragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        if (document.querySelector('dialog[open]')) return
        if (e.dataTransfer.files.length !== 1) {
          setError('Tek seferde bir PDF bırakın.')
          return
        }
        load(e.dataTransfer.files[0])
      }}
    >
      <aside className="home-rail">
        {logo}
        <nav aria-label="Ana menü">
          {(
            [
              ['home', House],
              ['library', FolderOpen],
              ['templates', SquaresFour],
              ['stars', Star],
            ] as const
          ).map(([key, Icon]) => (
            <button
              key={key}
              onClick={() => go(key)}
              aria-current={page === key && !searching ? 'page' : undefined}
            >
              <Icon weight={page === key && !searching ? 'fill' : 'regular'} />
              {pages[key]}
            </button>
          ))}
        </nav>
        <div className="rail-bottom">
          <button onClick={() => showPreferences(true)}>
            <GearSix />
            Ayarlar
            {(update?.status === 'ready' || update?.status === 'portable') && (
              <small className="update-badge">Yeni sürüm</small>
            )}
          </button>
          <button onClick={demo}>
            <NotePencil />
            Örnek CV aç
          </button>
          <button onClick={() => setHelp(true)}>
            <Question />
            Yardım ve kısayollar
          </button>
          <div className="local-status">
            <HardDrive />
            <span>{status === 'Kaydedildi' ? 'Bu cihazda kayıtlı' : status}</span>
          </div>
        </div>
      </aside>
      <main ref={content} className="home-body">
        <div className="home-inner">
          <header className="home-top">
            <h1>{searching ? 'Arama sonuçları' : pages[page]}</h1>
            <div className="home-search">
              <MagnifyingGlass />
              <input
                ref={input}
                aria-label="CV ve şablon ara"
                placeholder="CV ve şablon ara"
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  content.current?.scrollTo(0, 0)
                }}
              />
              {query ? (
                <button
                  className="icon"
                  aria-label="Aramayı temizle"
                  onClick={() => {
                    search('')
                    input.current?.focus()
                  }}
                >
                  <X />
                </button>
              ) : (
                <kbd>Ctrl K</kbd>
              )}
            </div>
            {!home && (
              <button className="primary" onClick={() => choose(blank())}>
                <Plus weight="bold" />
                Yeni CV
              </button>
            )}
          </header>
          <input
            hidden
            type="file"
            aria-label="PDF seç"
            ref={file}
            accept=".pdf,application/pdf"
            onChange={(e) => {
              const pdf = e.target.files?.[0]
              e.target.value = ''
              if (pdf) load(pdf, transfer.current)
            }}
          />
          {status === 'Kayıt başarısız' && (
            <div role="alert" className="home-alert">
              Kayıt başarısız. Değişikliklerin bellekte.
              <button className="outline" onClick={retry}>
                Tekrar dene
              </button>
            </div>
          )}
          {error && (
            <div role="alert" className="home-alert">
              {error}
              <button className="icon" aria-label="Uyarıyı kapat" onClick={() => setError('')}>
                <X />
              </button>
            </div>
          )}
          {home && (
            <section className="home-launch" aria-label="Başlangıç">
              <div className="home-new">
                <div className="home-art" aria-hidden="true">
                  <Preview source={example} id="mira" />
                  <Preview source={example} id="atlas" />
                </div>
                <h2>Yeni CV oluştur</h2>
                <p>
                  {window.forma?.chat
                    ? 'Kendin yaz veya sohbet ederek başla.'
                    : 'Boş bir sayfayla başla veya bir şablon seç.'}
                </p>
                <div className="row wrap">
                  <button className="primary" onClick={() => choose(blank())}>
                    <Plus weight="bold" />
                    Boş CV oluştur
                  </button>
                  <button className="outline" onClick={() => go('templates')}>
                    Şablon seç
                    <ArrowRight />
                  </button>
                </div>
                {window.forma?.chat && (
                  <button
                    className="link home-ai"
                    onClick={() => {
                      approved.current = undefined
                      startCreator({ ...blank(), title: 'AI ile CV' })
                    }}
                  >
                    <Sparkle weight="fill" />
                    AI ile CV oluştur
                  </button>
                )}
              </div>
              <div className="home-pdf">
                <div className="pdf-heading">
                  <span>
                    <FilePdf weight="duotone" />
                  </span>
                  <h2>PDF ile çalış</h2>
                </div>
                <p>Dosyanı buraya sürükle veya bir işlem seç.</p>
                <button onClick={() => fileDialog(false)}>
                  <NotePencil />
                  PDF düzenle
                  <ArrowUpRight className="end" />
                </button>
                <button onClick={() => fileDialog(true)}>
                  <Swap />
                  Şablona aktar
                  <ArrowUpRight className="end" />
                </button>
                <button onClick={() => fileDialog('extract')}>
                  <SquaresFour />
                  PDF’den şablon çıkar
                  <ArrowUpRight className="end" />
                </button>
              </div>
            </section>
          )}
          {library && segment(['Tümü', 'Ana CV’ler', 'Başvurular', 'Gönderilenler'], scope, setScope)}
          {catalog && (
            <>
              {segment(filters, filter, setFilter)}
              <div className="home-heading layout-add">
                <button className="link" onClick={() => fileDialog('extract')}>
                  <FilePdf />
                  PDF’den şablon çıkar
                </button>
              </div>
            </>
          )}
          {!catalog && list.length > 0 && (
            <section className="home-recent">
              {(!library || master) && (
                <div className="home-heading">
                  <h2>{home ? 'Son çalışmalar' : 'CV’ler'}</h2>
                  <div className="row">
                    {(home || library) && master && (
                      <button className="link" onClick={() => showJob(true)}>
                        <Briefcase />
                        İlana özel CV
                      </button>
                    )}
                    {home && (
                      <button className="link" onClick={() => go('library')}>
                        Tüm CV’ler <ArrowRight />
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="home-docs">
                {list.map((doc) => {
                  const style = styleOf(doc)
                  const name = title(doc)
                  return (
                    <div className="home-doc" key={doc.id}>
                      <button
                        className="home-open"
                        data-current={doc.id === current || undefined}
                        onClick={() => choose(doc)}
                      >
                        <span style={{ color: style?.color }}>
                          <FileText weight="duotone" />
                        </span>
                        <div>
                          <b>{name}</b>
                          <small>
                            {[
                              style?.name,
                              doc.application?.sentAt ? 'Gönderildi' : doc.application ? 'Başvuru' : '',
                              home && doc.id === current ? 'Son açılan' : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                        </div>
                        <time>{date.format(new Date(doc.updated))}</time>
                      </button>
                      {star(doc.id, name)}
                      <button
                        className="icon"
                        title="Kopya oluştur"
                        aria-label={name + ' · Kopya oluştur'}
                        onClick={() => choose(detached(doc))}
                      >
                        <Copy />
                      </button>
                      {!home && (
                        <>
                          <button
                            className="icon"
                            title="Yeniden adlandır"
                            aria-label={name + ' · Yeniden adlandır'}
                            disabled={!!doc.application?.sentAt}
                            onClick={() => setChange({ doc, mode: 'rename' })}
                          >
                            <PencilSimple />
                          </button>
                          <button
                            className="icon home-delete"
                            title="Sil"
                            aria-label={name + ' · Sil'}
                            onClick={() => setChange({ doc, mode: 'delete' })}
                          >
                            <Trash />
                          </button>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )}
          {!library && styles.length > 0 && (
            <section className="home-gallery">
              {!catalog && (
                <div className="home-heading">
                  <h2>{home ? 'Öne çıkan şablonlar' : 'Şablonlar'}</h2>
                  {home && (
                    <button className="link" onClick={() => go('templates')}>
                      Tüm şablonlar <ArrowRight />
                    </button>
                  )}
                </div>
              )}
              <div className={'style-list' + (home ? ' featured' : '')}>
                {styles.map((style) => (
                  <div className="style-card" key={style.id}>
                    <button
                      className="style-open"
                      aria-label={style.name + ' şablonunu incele'}
                      onClick={() => select(style)}
                    >
                      <div className="style-tile" style={{ backgroundColor: style.color + '11' }}>
                        <Preview
                          source={style.layout ? withLayout(example, style.layout) : example}
                          id={style.id}
                        />
                        <span>
                          <Eye />
                          İncele
                        </span>
                      </div>
                      <b>{style.name}</b>
                      <small>{style.description}</small>
                    </button>
                    {star('template/' + style.id, style.name)}
                  </div>
                ))}
              </div>
            </section>
          )}
          {((library && !list.length) || ((starred || searching) && !list.length && !styles.length)) && (
            <div className="home-empty">
              {starred ? <Star /> : searching ? <MagnifyingGlass /> : <FolderOpen />}
              <p>{library && docs.length ? 'Bu grupta kayıt yok.' : empty}</p>
              <button className="link" onClick={() => go(searching ? 'home' : 'templates')}>
                {searching ? 'Ana sayfaya dön' : 'Şablonlara göz at'}
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
      </main>
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
      {dragging && (
        <div className="home-drop">
          <FilePdf />
          PDF dosyanı buraya bırak
        </div>
      )}
      {preferences && (
        <Suspense fallback={null}>
          <SettingsDialog update={update} close={() => showPreferences(false)} />
        </Suspense>
      )}
      {job && master && (
        <ApplicationDialog fromHome cv={master} docs={docs} commit={saveJob} close={() => showJob(false)} />
      )}
      {creator && (
        <Suspense fallback={<div className="toast">Asistan açılıyor…</div>}>
          <AssistantDialog
            doc={{
              mode: 'cv',
              intent: 'create',
              cv: creator,
              restore: (value) => choose(detached(value)),
              apply: (value) => {
                const name = [value.profile.first, value.profile.last].filter(Boolean).join(' ')
                approved.current = {
                  ...value,
                  updated: Date.now(),
                  title: (name || value.profile.role || 'AI ile CV').slice(0, 85),
                }
              },
            }}
            dismiss={(conversation) => {
              startCreator(undefined)
              if (approved.current) choose(approved.current)
              else if (conversation) choose({ ...creator, title: 'Sohbet taslağı' })
              else void eraseCV(creator.id).catch(() => setError('Sohbet temizlenemedi.'))
            }}
          />
        </Suspense>
      )}
      {dropped && (
        <Modal title="PDF ile çalış" close={() => setDropped(undefined)}>
          <p className="home-filename">{dropped.name}</p>
          <div className="home-file-choice">
            <button onClick={() => load(dropped, false)}>
              <NotePencil />
              <span>
                PDF düzenle<small>Mevcut sayfada metinleri ve nesneleri düzenle.</small>
              </span>
            </button>
            <button onClick={() => load(dropped, true)}>
              <Swap />
              <span>
                Şablona aktar<small>Bilgileri incele ve yeni taslaklar oluştur.</small>
              </span>
            </button>
            <button onClick={() => load(dropped, 'extract')}>
              <SquaresFour />
              <span>
                PDF’den şablon çıkar<small>Sayfa düzenini tanı ve düzenlenebilir bir taslak oluştur.</small>
              </span>
            </button>
          </div>
        </Modal>
      )}
      {selected && (
        <StylePicker
          style={selected}
          example={example}
          docs={ordered}
          choose={choose}
          close={() => select(undefined)}
          star={
            <div className="row">
              {' '}
              {selected.layout && (
                <button
                  type="button"
                  className="icon"
                  title="Şablonu sil"
                  onClick={() => {
                    if (
                      !selected.layout ||
                      !confirm('Şablon silinsin mi? Bu tasarımla oluşturduğunuz CV’ler korunur.')
                    )
                      return
                    try {
                      removeLayout(selected.layout.id)
                      refresh(availableLayouts())
                      select(undefined)
                    } catch {
                      setError('Şablon silinemedi.')
                    }
                  }}
                >
                  <Trash />
                </button>
              )}
              {star('template/' + selected.id, selected.name)}
            </div>
          }
          next={(delta) =>
            select(
              carousel[
                (carousel.findIndex((s) => s.id === selected.id) + delta + carousel.length) % carousel.length
              ],
            )
          }
        />
      )}
      {change && (
        <Modal
          title={change.mode === 'delete' ? 'CV kalıcı olarak silinsin mi?' : 'Yeniden adlandır'}
          close={() => setChange(undefined)}
        >
          {change.mode === 'delete' ? (
            <>
              <p className="home-filename">{title(change.doc)}</p>
              <p>Bu CV, varsa arşivlenmiş PDF’si, sohbetleri ve sürümleri silinir. Bu işlem geri alınamaz.</p>
              <div className="home-actions">
                <button className="outline" onClick={() => setChange(undefined)}>
                  Vazgeç
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    remove(change.doc.id)
                    setChange(undefined)
                  }}
                >
                  Kalıcı sil
                </button>
              </div>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const name = String(new FormData(e.currentTarget).get('name')).trim()
                if (name) {
                  rename(change.doc, name)
                  setChange(undefined)
                }
              }}
            >
              <label>
                Belge adı
                <input
                  autoFocus
                  required
                  pattern=".*\S.*"
                  name="name"
                  maxLength={85}
                  defaultValue={change.doc.title}
                />
              </label>
              <div className="home-actions">
                <button type="button" className="outline" onClick={() => setChange(undefined)}>
                  Vazgeç
                </button>
                <button className="primary">Kaydet</button>
              </div>
            </form>
          )}
        </Modal>
      )}
      {help && (
        <Modal title="Yardım ve kısayollar" close={() => setHelp(false)}>
          <div className="home-help">
            <p>
              Şablonu inceleyip boş bir CV oluşturabilir veya mevcut CV’ndeki bilgileri yeni bir tasarıma
              kopyalayabilirsin.
            </p>
            <p>
              PDF’nin düzenini korumak için <b>PDF düzenle</b> seçeneğini kullan. Yeni taslaklar için{' '}
              <b>Şablona aktar</b> seçeneğini kullan.
            </p>
            <p>
              Düzenleyicide Forma CV logosuna tıklayarak ana sayfaya dön. Taslaklar bu cihazda otomatik
              kaydedilir.
            </p>
            {['Ctrl + N', 'Ctrl + O', 'Ctrl + K', 'Esc'].map((key, i) => (
              <div className="row between" key={key}>
                {
                  [
                    'Boş CV oluştur',
                    'PDF düzenle',
                    'CV ve şablon ara',
                    'Aramayı temizle veya pencereyi kapat',
                  ][i]
                }
                <kbd>{key}</kbd>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
