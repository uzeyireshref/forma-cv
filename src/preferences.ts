export const languages = {
  tr: {
    name: 'Türkçe',
    titles: ['Hakkımda', 'İş deneyimi', 'Eğitim', 'Yetenekler', 'Diller', 'Sertifikalar'],
  },
  en: {
    name: 'İngilizce',
    titles: ['Summary', 'Experience', 'Education', 'Skills', 'Languages', 'Certifications'],
  },
  az: {
    name: 'Azerbaycanca',
    titles: ['Haqqımda', 'İş təcrübəsi', 'Təhsil', 'Bacarıqlar', 'Dillər', 'Sertifikatlar'],
  },
} as const
export type Settings = {
  language: keyof typeof languages
  theme: 'sea' | 'blue' | 'clay'
  zoom: 'page' | 'width'
  delay: 400 | 1200 | 0
  logging: boolean
  snapshots: boolean
  shareHistory: boolean
}
const key = 'forma.preferences.v1'
const initial: Settings = {
  language: 'tr',
  theme: 'sea',
  zoom: 'page',
  delay: 400,
  logging: true,
  snapshots: true,
  shareHistory: true,
}
let stored: string | null | undefined
let cached = initial
export function settings(): Settings {
  try {
    const raw = localStorage.getItem(key)
    if (raw === stored) return cached
    const data = JSON.parse(raw || '{}')
    const result = { ...initial }
    if (['tr', 'en', 'az'].includes(data.language)) result.language = data.language
    if (['sea', 'blue', 'clay'].includes(data.theme)) result.theme = data.theme
    if (data.zoom === 'width') result.zoom = 'width'
    if ([0, 400, 1200].includes(data.delay)) result.delay = data.delay
    for (const k of ['logging', 'snapshots', 'shareHistory'] as const)
      if (typeof data[k] === 'boolean') result[k] = data[k]
    stored = raw
    cached = result
    return cached
  } catch {
    return { ...initial }
  }
}
export function saveSettings(data: Settings) {
  localStorage.setItem(key, JSON.stringify(data))
  document.documentElement.dataset.theme = data.theme
}
export const initialZoom = () => (settings().zoom === 'width' ? ('width' as const) : 0)
