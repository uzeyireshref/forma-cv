import { useRef, useState, useEffect, memo, type ReactNode } from 'react'
import { User } from '@phosphor-icons/react/dist/csr/User'
import { Plus } from '@phosphor-icons/react/dist/csr/Plus'
import { Trash } from '@phosphor-icons/react/dist/csr/Trash'
import { ArrowUp } from '@phosphor-icons/react/dist/csr/ArrowUp'
import { ArrowDown } from '@phosphor-icons/react/dist/csr/ArrowDown'
import { GraduationCap } from '@phosphor-icons/react/dist/csr/GraduationCap'
import { Briefcase } from '@phosphor-icons/react/dist/csr/Briefcase'
import { TextAlignLeft } from '@phosphor-icons/react/dist/csr/TextAlignLeft'
import { Translate } from '@phosphor-icons/react/dist/csr/Translate'
import { Medal } from '@phosphor-icons/react/dist/csr/Medal'
import { Star } from '@phosphor-icons/react/dist/csr/Star'
import { Camera } from '@phosphor-icons/react/dist/csr/Camera'
import { Columns } from '@phosphor-icons/react/dist/csr/Columns'
import { Check } from '@phosphor-icons/react/dist/csr/Check'
import { CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown'
import { CaretUp } from '@phosphor-icons/react/dist/csr/CaretUp'
import { Rows } from '@phosphor-icons/react/dist/csr/Rows'
import { Files } from '@phosphor-icons/react/dist/csr/Files'
import { Palette } from '@phosphor-icons/react/dist/csr/Palette'
import { EnvelopeSimple } from '@phosphor-icons/react/dist/csr/EnvelopeSimple'
import { Phone } from '@phosphor-icons/react/dist/csr/Phone'
import { MapPin } from '@phosphor-icons/react/dist/csr/MapPin'
import { Globe } from '@phosphor-icons/react/dist/csr/Globe'
import { LinkedinLogo } from '@phosphor-icons/react/dist/csr/LinkedinLogo'
import { ImageSquare } from '@phosphor-icons/react/dist/csr/ImageSquare'
import { Swatches } from '@phosphor-icons/react/dist/csr/Swatches'
import { X } from '@phosphor-icons/react/dist/csr/X'
import { Copy } from '@phosphor-icons/react/dist/csr/Copy'
import { FilePlus } from '@phosphor-icons/react/dist/csr/FilePlus'
import { NotePencil } from '@phosphor-icons/react/dist/csr/NotePencil'
import { ArrowsOutSimple } from '@phosphor-icons/react/dist/csr/ArrowsOutSimple'
import {
  colorOf,
  entry,
  filePhoto,
  fonts,
  photoFree,
  section,
  sample,
  templates,
  layoutStyle,
  type Style,
  uid,
  blank,
  type CV,
  type Profile,
  type Section,
} from './model'
import { LayoutTools } from './LayoutTools'
import { availableLayouts } from './layoutLibrary'
import { withLayout } from './layout'
import { Thumb } from './Paper'
import { detached } from './applications'
import { adjacent, choices, reorder, type Item, type Place } from './order'
export function Modal({
  close,
  title,
  children,
  large = false,
}: {
  close: () => void
  title: string
  children: ReactNode
  large?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className={large ? 'large' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <button className="icon" aria-label="Kapat" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Folder({
  docs,
  cv,
  choose,
  remove,
  close,
}: {
  docs: CV[]
  cv: CV
  choose: (d: CV) => void
  remove: (id: string) => void
  close: () => void
}) {
  const [confirm, setConfirm] = useState('')
  return (
    <Modal close={close} title="CV’lerim">
      <div className="row wrap">
        <button className="primary" onClick={() => choose(blank())}>
          <FilePlus />
          Boş CV oluştur
        </button>
        <button className="outline" onClick={() => choose(sample())}>
          <Files />
          Örnek CV oluştur
        </button>
      </div>
      <p className="hint">Taslaklar yalnızca bu cihazda saklanır.</p>
      {[...docs]
        .sort((a, b) => b.updated - a.updated)
        .map((d) => (
          <div className="doc" key={d.id}>
            <button className="left" onClick={() => choose(d)}>
              <NotePencil />
              <span>
                {d.title || 'İsimsiz CV'}
                <small>
                  {d.profile.first} {d.profile.last} · {new Date(d.updated).toLocaleDateString('tr-TR')}
                  {d.application
                    ? (d.application.sentAt ? ' · Gönderildi' : ' · Başvuru') + ' · ' + d.application.language
                    : docs.some((x) => x.application?.sourceId === d.id)
                      ? ' · Ana CV'
                      : ''}
                </small>
              </span>
              {cv.id === d.id && <Check />}
            </button>
            {confirm === d.id ? (
              <>
                <button
                  className="danger"
                  onClick={() => {
                    remove(d.id)
                    setConfirm('')
                  }}
                >
                  Kalıcı sil
                </button>
                <button className="icon" onClick={() => setConfirm('')} aria-label="Vazgeç">
                  <X />
                </button>
              </>
            ) : (
              <>
                <button className="icon" title="Kopyala" onClick={() => choose(detached(d))}>
                  <Copy />
                </button>
                <button className="icon" title="Taslağı sil" onClick={() => setConfirm(d.id)}>
                  <Trash />
                </button>
              </>
            )}
          </div>
        ))}
    </Modal>
  )
}
type Edit = { cv: CV; update: (change: Partial<CV>) => void }
function Order({ cv, item, place, remove }: { cv: CV; item: Item; place: Place; remove?: () => void }) {
  const options = choices(cv, item)
  const slots = options?.lanes.find((l) => l.column === options.home)?.slots
  function shift(delta: number) {
    const to = adjacent(cv, item, delta)
    if (to) place(item, to)
  }
  return (
    <div className="row tight">
      <button className="icon" title="Yukarı taşı" disabled={!options?.position} onClick={() => shift(-1)}>
        <ArrowUp />
      </button>
      <button
        className="icon"
        title="Aşağı taşı"
        disabled={!options || !slots?.[options.position + 1]}
        onClick={() => shift(1)}
      >
        <ArrowDown />
      </button>
      {remove && (
        <button className="icon danger" title="Sil" onClick={remove}>
          <Trash />
        </button>
      )}
    </div>
  )
}
function Personal({ cv, update, notify }: Edit & { notify: (s: string) => void }) {
  const ref = useRef<HTMLInputElement>(null),
    p = cv.profile
  const field = (key: keyof Profile, label: string, placeholder: string, icon?: ReactNode) => (
    <label>
      {label}
      <span className="field">
        {icon}
        <input
          data-field={key}
          value={p[key]}
          placeholder={placeholder}
          onChange={(e) => update({ profile: { ...p, [key]: e.target.value } })}
        />
      </span>
    </label>
  )
  return (
    <div className="form">
      <div className="row photo-row">
        <button
          className="avatar"
          data-field="photo"
          aria-label="Fotoğraf yükle"
          onClick={() => ref.current?.click()}
        >
          {p.photo ? <img alt="" src={p.photo} /> : <User />}
          <span>
            <Camera weight="fill" />
          </span>
        </button>
        <input
          hidden
          type="file"
          ref={ref}
          accept="image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file)
              try {
                update({ profile: { ...p, photo: await filePhoto(file) }, photo: true })
              } catch (e) {
                notify(String(e))
              }
          }}
        />
        <div>
          <button className="link" onClick={() => ref.current?.click()}>
            {p.photo ? 'Fotoğrafı değiştir' : 'Fotoğraf ekle'}
          </button>
          <small>JPG, PNG veya WebP · 15 MB</small>
        </div>
        {p.photo && (
          <button
            className="icon danger end"
            title="Fotoğrafı kaldır"
            onClick={() => update({ profile: { ...p, photo: '' } })}
          >
            <Trash />
          </button>
        )}
      </div>
      <div className="pair">
        {field('first', 'Ad', 'Adınız')}
        {field('last', 'Soyad', 'Soyadınız')}
      </div>
      {field('role', 'Mesleki unvan', 'Örn. Ürün tasarımcısı')}
      {field('email', 'E-posta', 'adiniz@example.com', <EnvelopeSimple />)}
      {field('phone', 'Telefon', '+90 …', <Phone />)}
      {field('location', 'Konum', 'Şehir, ülke', <MapPin />)}
      {field('site', 'Web sitesi', 'Portfolyo veya web sitesi', <Globe />)}
      {field('linkedin', 'LinkedIn', 'linkedin.com/in/…', <LinkedinLogo />)}
    </div>
  )
}
const icons: Record<string, typeof User> = {
  person: User,
  about: TextAlignLeft,
  jobs: Briefcase,
  school: GraduationCap,
  skills: Star,
  lang: Translate,
  cert: Medal,
}
export function Editor({
  cv,
  update,
  open,
  pick,
  notify,
  place = (item, to) => {
    const patch = reorder(cv, item, to)
    if (patch) update(patch)
  },
}: Edit & { open: string; pick: (s: string) => void; notify: (s: string) => void; place?: Place }) {
  function accordion(id: string, title: string, content: ReactNode, count = 0) {
    const Icon = icons[id] || Rows,
      active = open === id
    return (
      <section key={id} id={'form-' + id} className={active ? 'active' : ''}>
        <button className="fold" aria-expanded={active} onClick={() => pick(active ? '' : id)}>
          <Icon />
          {title || 'Yeni bölüm'}
          {count > 0 && <small>{count}</small>}
          {active ? <CaretUp className="end" /> : <CaretDown className="end" />}
        </button>
        {active && content}
      </section>
    )
  }
  function panel(s: Section) {
    const patch = (a: Partial<Section>) =>
      update({ sections: cv.sections.map((x) => (x.id === s.id ? { ...x, ...a } : x)) })
    const labels =
      s.id === 'school'
        ? ['Bölüm / Derece', 'Okul']
        : s.id === 'jobs'
          ? ['Pozisyon', 'Şirket']
          : ['Başlık', 'Kurum / Bağlantı']
    return accordion(
      s.id,
      s.title,
      <div className="form">
        <div className="row">
          <label className="grow">
            Bölüm başlığı
            <input data-field="title" value={s.title} onChange={(e) => patch({ title: e.target.value })} />
          </label>
          <Order
            cv={cv}
            item={{ section: s.id }}
            place={place}
            remove={
              !icons[s.id] ? () => update({ sections: cv.sections.filter((x) => x.id !== s.id) }) : undefined
            }
          />
        </div>
        {s.kind !== 'jobs' ? (
          <label>
            {s.kind === 'list' ? 'Her satıra bir öğe yazın' : 'Kısa mesleki özet'}
            <textarea
              data-field="text"
              rows={8}
              value={s.text}
              onChange={(e) => patch({ text: e.target.value })}
            />
          </label>
        ) : (
          <>
            {s.entries.map((e, j) => {
              const change = (key: string, v: string) =>
                patch({ entries: s.entries.map((x) => (x.id === e.id ? { ...e, [key]: v } : x)) })
              return (
                <div key={e.id} className="entry form" data-entry={e.id}>
                  <div className="row between">
                    <b>Kayıt {j + 1}</b>
                    <Order
                      cv={cv}
                      item={{ section: s.id, entry: e.id }}
                      place={place}
                      remove={() => patch({ entries: s.entries.filter((x) => x.id !== e.id) })}
                    />
                  </div>
                  <label>
                    {labels[0]}
                    <input
                      data-field="title"
                      value={e.title}
                      onChange={(ev) => change('title', ev.target.value)}
                    />
                  </label>
                  <label>
                    {labels[1]}
                    <input data-field="org" value={e.org} onChange={(ev) => change('org', ev.target.value)} />
                  </label>
                  <label>
                    Tarih
                    <input
                      placeholder="2022 – Günümüz"
                      data-field="date"
                      value={e.date}
                      onChange={(ev) => change('date', ev.target.value)}
                    />
                  </label>
                  <label>
                    Açıklama
                    <textarea
                      data-field="text"
                      rows={4}
                      placeholder={s.id === 'jobs' ? 'Her satıra bir görev veya somut sonuç yazın.' : ''}
                      value={e.text}
                      onChange={(ev) => change('text', ev.target.value)}
                    />
                  </label>
                </div>
              )
            })}
            <button className="outline" onClick={() => patch({ entries: [...s.entries, entry()] })}>
              <Plus />
              Kayıt ekle
            </button>
          </>
        )}
      </div>,
      s.entries.length,
    )
  }
  return (
    <aside className="panel editor">
      <header>
        <h2>CV içeriği</h2>
        <button
          className="link"
          onClick={() => {
            const next = section(uid(), 'Yeni bölüm')
            update({ sections: [...cv.sections, next] })
            pick(next.id)
          }}
        >
          <Plus />
          Bölüm ekle
        </button>
      </header>
      {accordion('person', 'Kişisel bilgiler', <Personal {...{ cv, update, notify }} />)}
      {cv.sections.map(panel)}
    </aside>
  )
}
const mini = sample()
const Mini = memo(({ id, layout }: { id: CV['template']; layout?: CV['layout'] }) => (
  <Thumb cv={layout ? withLayout(mini, layout) : { ...mini, template: id }} />
))
const palette = ['#214956', '#243f68', '#376656', '#995946', '#644678', '#282e39']
export function Design({ cv, update }: Edit) {
  const [gallery, setGallery] = useState(false)
  const custom = cv.layout && cv.layout.id === cv.template
  const styles: Style[] = [
    ...(cv.layout ? [layoutStyle(cv.layout)] : []),
    ...availableLayouts()
      .filter((l) => l.id !== cv.layout?.id)
      .map(layoutStyle),
    ...templates,
  ]
  function cards(big = false) {
    return (
      <div className={'gallery' + (big ? ' big' : '')}>
        {styles.map((t) => (
          <button
            key={t.id}
            className={'choice ' + (cv.template === t.id ? 'selected' : '')}
            aria-pressed={cv.template === t.id}
            title={t.description}
            onClick={() => {
              if (t.layout) {
                if (cv.template !== t.id) update(withLayout(cv, t.layout))
              } else update({ template: t.id, color: '', font: 0 })
              setGallery(false)
            }}
          >
            <div className="tile">
              <Mini id={t.id} layout={t.layout} />
              {cv.template === t.id && (
                <span className="check">
                  <Check weight="bold" />
                </span>
              )}
            </div>
            <strong>{t.name}</strong>
            {big && <small>{t.description}</small>}
          </button>
        ))}
      </div>
    )
  }
  return (
    <aside className="panel design">
      <header>
        <h2>
          <Palette />
          Tasarım
        </h2>
      </header>
      <div className="designGroup">
        <h3>
          <Swatches />
          Tema rengi
        </h3>
        <div className="colors">
          {palette.map((c, i) => (
            <button
              key={c}
              className={colorOf(cv) === c ? 'swatch chosen' : 'swatch'}
              style={{ background: c }}
              aria-label={['Petrol', 'Lacivert', 'Orman', 'Kiremit', 'Erik', 'Antrasit'][i]}
              onClick={() => update({ color: c })}
            >
              {colorOf(cv) === c && <Check weight="bold" />}
            </button>
          ))}
          <label className="custom" title="Özel renk">
            <Plus />
            <input
              type="color"
              aria-label="Özel renk"
              value={colorOf(cv)}
              onChange={(e) => update({ color: e.target.value })}
            />
          </label>
        </div>
        <label>
          Yazı tipi
          <select value={cv.font} onChange={(e) => update({ font: +e.target.value })}>
            {fonts.map((f, i) => (
              <option key={i} value={i}>
                {f.replace(' Variable', '')}
              </option>
            ))}
          </select>
        </label>
        <label>
          Metin boyutu
          <select value={cv.density} onChange={(e) => update({ density: +e.target.value })}>
            <option value=".9">Küçük</option>
            <option value="1">Normal</option>
            <option value="1.1">Büyük</option>
          </select>
        </label>
        <div className="row between">
          <h3>Dar aralık</h3>
          <button
            role="switch"
            aria-label="Dar aralık"
            aria-checked={!!cv.compact}
            onClick={() => update({ compact: !cv.compact })}
          />
        </div>
        <div className="row between">
          <h3>
            <ImageSquare />
            Fotoğraf
          </h3>
          <button
            role="switch"
            aria-label="Fotoğrafı göster"
            disabled={!cv.profile.photo || photoFree(cv.template)}
            aria-checked={cv.photo && !!cv.profile.photo && !photoFree(cv.template)}
            onClick={() => update({ photo: !cv.photo })}
          />
        </div>
        {photoFree(cv.template) && <small>Bu şablon fotoğrafsızdır.</small>}
      </div>
      {custom && (
        <details className="editor-layout" open>
          <summary>PDF tasarımı</summary>
          <LayoutTools key={cv.id} cv={cv} update={update} />
        </details>
      )}
      <div className="templateTitle row between">
        <h3>
          <Columns />
          Şablonlar
        </h3>
        <button onClick={() => setGallery(true)} className="link">
          <ArrowsOutSimple />
          Tümü
        </button>
      </div>
      {cards()}
      {gallery && (
        <Modal title="Şablon seçin" large close={() => setGallery(false)}>
          {cards(true)}
        </Modal>
      )}
    </aside>
  )
}
