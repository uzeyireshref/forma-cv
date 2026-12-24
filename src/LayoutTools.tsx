import { useState } from 'react'
import { reusable } from './layout'
import { saveLayouts } from './layoutLibrary'
import type { CV, Layout, PDFStyleId } from './model'

export function LayoutTools({
  cv,
  update,
  importing = false,
}: {
  cv: CV
  update: (partial: Partial<CV>) => void
  importing?: boolean
}) {
  const l = cv.layout!
  const [name, setName] = useState('')
  const [message, notify] = useState('')
  const [saving, showForm] = useState(false)
  function set(patch: Partial<Layout>) {
    const side = patch.side || l.side
    const id = ((side === 'none' ? 'pdf-' : 'dual-') + l.id.slice(l.id.indexOf('-') + 1)) as PDFStyleId
    const layout = { ...l, ...patch, id }
    update({ template: id, layout })
    notify('')
  }
  function range(
    label: string,
    key: 'width' | 'margin' | 'body' | 'heading' | 'nameSize' | 'top' | 'portraitSize',
    min: number,
    max: number,
  ) {
    return (
      <label>
        {label} · {l[key]}
        {key === 'width' ? '%' : ' px'}
        <input
          type="range"
          aria-label={label}
          value={l[key]}
          min={min}
          max={max}
          onChange={(e) => set({ [key]: +e.target.value })}
        />
      </label>
    )
  }
  function tick(
    key: 'upper' | 'rule' | 'round' | 'contactHeading' | 'centered' | 'full' | 'contactSide',
    label: string,
  ) {
    return (
      <label className="layout-tick">
        <input type="checkbox" checked={l[key]} onChange={(e) => set({ [key]: e.target.checked })} />
        {label}
      </label>
    )
  }
  return (
    <div className="layout-tools">
      {importing && (
        <label>
          Şablon adı
          <input maxLength={40} value={l.name} onChange={(e) => set({ name: e.target.value })} />
        </label>
      )}
      <label>
        Sayfa düzeni
        <select
          aria-label="Sayfa düzeni"
          value={l.side}
          onChange={(e) => set({ side: e.target.value as Layout['side'] })}
        >
          <option value="none">Tek sütun</option>
          <option value="left">Yan sütun solda</option>
          <option value="right">Yan sütun sağda</option>
        </select>
      </label>
      {l.side !== 'none' && (
        <>
          {range('Yan sütun genişliği', 'width', 20, 50)}
          <label className="layout-paint">
            Yan sütun rengi
            <input type="color" value={l.fill} onChange={(e) => set({ fill: e.target.value })} />
          </label>
          {tick('contactSide', 'İletişim yan sütunda')}
          {tick('full', 'Üst bilgi tam genişlikte')}
        </>
      )}
      {(l.side === 'none' || l.full) && (
        <label className="layout-paint">
          Üst bilgi rengi
          <input type="color" value={l.banner} onChange={(e) => set({ banner: e.target.value })} />
        </label>
      )}
      {importing && (
        <label className="layout-paint">
          Başlık rengi
          <input type="color" value={l.color} onChange={(e) => set({ color: e.target.value })} />
        </label>
      )}
      <details>
        <summary>Tipografi ve boşluklar</summary>
        {range('Metin', 'body', 11, 18)}
        <label>
          Satır aralığı
          <input
            type="range"
            min="1.15"
            max="1.8"
            step="0.05"
            value={l.leading || 1.4}
            onChange={(e) => set({ leading: +e.target.value })}
          />
        </label>
        {l.contactSide && l.side !== 'none' && tick('contactHeading', 'İletişim başlığı')}
        {range('Bölüm başlığı', 'heading', 12, 26)}
        {range('Ad ve soyad', 'nameSize', 21, 58)}
        {range('Kenar boşluğu', 'margin', 22, 68)}
        {range('Üst boşluk', 'top', 20, 78)}
        {tick('centered', 'İsmi ortala')}
        {tick('upper', 'Büyük harfli başlıklar')}
        {tick('rule', 'Başlık çizgileri')}
      </details>
      <details>
        <summary>Fotoğraf düzeni</summary>
        <label>
          Konum
          <select
            value={l.side === 'none' && l.portrait === 'side' ? 'left' : l.portrait}
            onChange={(e) => set({ portrait: e.target.value as Layout['portrait'] })}
          >
            <option value="left">İsmin solunda</option>
            <option value="right">İsmin sağında</option>
            {l.side !== 'none' && <option value="side">Yan sütunda</option>}
          </select>
        </label>
        {range('Fotoğraf boyutu', 'portraitSize', 62, 174)}
        {tick('round', 'Yuvarlak fotoğraf')}
      </details>
      {!importing &&
        (saving ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!name.trim()) return
              try {
                const item = reusable(cv, name)
                saveLayouts([item])
                notify('Şablonlar’a eklendi.')
                showForm(false)
              } catch {
                notify('Şablon kaydedilemedi. Depolama alanını kontrol edin.')
              }
            }}
          >
            <label>
              Şablon adı
              <input
                required
                autoFocus
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <small>Yalnız tasarım kaydedilir.</small>
            <div className="row between">
              <button type="button" className="link" onClick={() => showForm(false)}>
                Vazgeç
              </button>
              <button disabled={!name.trim()} className="primary">
                Kaydet
              </button>
            </div>
          </form>
        ) : (
          <button
            className="outline"
            onClick={() => {
              setName(l.name + ' (kopya)')
              notify('')
              showForm(true)
            }}
          >
            Şablon olarak kaydet
          </button>
        ))}
      {message && <small role="status">{message}</small>}
    </div>
  )
}
