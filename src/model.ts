export const templates = [
  { id: 'atlas', name: 'Atlas', description: 'Modern · Fotoğraflı', color: '#214956' },
  { id: 'pure', name: 'Yalın', description: 'Tek sütun · ATS', color: '#282e39' },
  { id: 'mira', name: 'Mira', description: 'Editoryal · Yaratıcı', color: '#995946' },
  { id: 'navy', name: 'Kuzey', description: 'Kurumsal · Yönetici', color: '#243f68' },
  { id: 'classic', name: 'Klasik', description: 'Resmî · Akademik', color: '#25262b' },
  { id: 'sage', name: 'Ada', description: 'Sade · İki sütun', color: '#376656' },
  { id: 'studio', name: 'Stüdyo', description: 'Portfolyo · Tasarım', color: '#644678' },
  { id: 'axis', name: 'Eksen', description: 'Teknik · Zaman çizelgesi', color: '#275bb0' },
  { id: 'peak', name: 'Zirve', description: 'Monokrom · İki sütun', color: '#1e2125' },
  { id: 'focus', name: 'Odak', description: 'Yönetici · Fotoğrafsız', color: '#214777' },
] as const
export type Template = (typeof templates)[number]['id']
export type Column = 'main' | 'side'
export const twoColumns = (template: Template) => ['atlas', 'sage', 'studio', 'peak'].includes(template)
export const fonts = [
  'Şablon varsayılanı',
  'DM Sans Variable',
  'Manrope Variable',
  'Source Serif 4 Variable',
  'Noto Sans',
] as const
export type Entry = { id: string; title: string; org: string; date: string; text: string }
export type Section = {
  id: string
  title: string
  kind: 'jobs' | 'list' | 'summary'
  entries: Entry[]
  text: string
}
export type Profile = {
  first: string
  last: string
  role: string
  email: string
  phone: string
  location: string
  site: string
  linkedin: string
  photo: string
}
export type Job = { company: string; position: string; language: string; posting: string }
export type Application = Job & {
  sourceId: string
  sourceTitle: string
  sourceUpdated: number
  baseline: { profile: Profile; sections: Section[] }
  sentAt?: number
}
export type CV = {
  application?: Application
  id: string
  title: string
  profile: Profile
  sections: Section[]
  template: Template
  sectionColumns?: Partial<Record<Template, Record<string, Column>>>
  color: string
  font: number
  density: number
  compact?: boolean
  photo: boolean
  updated: number
}
export const uid = () => crypto.randomUUID()
export function entry(title = '', org = '', date = '', text = ''): Entry {
  return { id: uid(), title, org, date, text }
}
export function section(id: string, title: string, kind: Section['kind'] = 'jobs', text = ''): Section {
  return { id, title, kind, entries: [], text }
}
export function blank(): CV {
  return {
    id: uid(),
    title: 'Yeni özgeçmiş',
    updated: Date.now(),
    template: 'atlas',
    color: '',
    font: 0,
    density: 1,
    photo: true,
    profile: {
      first: '',
      last: '',
      role: '',
      email: '',
      phone: '',
      location: '',
      site: '',
      linkedin: '',
      photo: '',
    },
    sections: [
      section('about', 'Hakkımda', 'summary'),
      section('jobs', 'İş deneyimi'),
      section('school', 'Eğitim'),
      section('skills', 'Yetenekler', 'list'),
      section('lang', 'Diller', 'list'),
      section('cert', 'Sertifikalar'),
    ],
  }
}
export function sample() {
  const cv = blank()
  cv.title = 'Deniz Aydın - Özgeçmiş'
  cv.profile = {
    first: 'Deniz',
    last: 'Aydın',
    role: 'Kıdemli Ürün Tasarımcısı',
    email: 'deniz.aydin@example.com',
    phone: '+90 555 010 24 68',
    location: 'İstanbul, Türkiye',
    site: 'denizaydin.example',
    linkedin: '',
    photo: '/deniz.png',
  }
  const [about, jobs, school, skills, lang, cert] = cv.sections
  about.text =
    'Finans ve e-ticaret ürünlerinde 7 yıllık deneyime sahip bir ürün tasarımcısıyım. Kullanıcı araştırmalarından yola çıkarak karmaşık süreçleri sadeleştiriyor, erişilebilir arayüzler ve ölçeklenebilir tasarım sistemleri geliştiriyorum.'
  jobs.entries = [
    entry(
      'Kıdemli Ürün Tasarımcısı',
      'Pusula Finans',
      '2023 – Günümüz',
      'Mobil bankacılık deneyimini 12 kullanıcı görüşmesiyle yeniden tasarladım. Hesap açma süresini 6 dakikadan 4 dakikaya indirdik.\nÜç ürün ekibinin birlikte kullandığı 80 bileşenli tasarım sistemini kurdum.',
    ),
    entry(
      'Ürün Tasarımcısı',
      'Sepet Teknoloji',
      '2020 – 2023',
      'Web ve mobil ödeme akışlarını yeniden tasarladım. A/B testlerinde sepeti terk etme oranı %14 azaldı.\nAraştırma ekibiyle aylık kullanılabilirlik testleri yürüttüm.',
    ),
    entry(
      'Arayüz Tasarımcısı',
      'Form Stüdyo',
      '2018 – 2020',
      'Perakende ve eğitim sektörlerinde 10 markanın web sitesi ve mobil uygulamaları için arayüzler tasarladım.',
    ),
  ]
  school.entries = [
    entry('Görsel İletişim Tasarımı', 'İstanbul Bilgi Üniversitesi', '2014 – 2018', 'Lisans · Onur derecesi'),
  ]
  skills.text =
    'Ürün tasarımı\nKullanıcı araştırması\nEtkileşim tasarımı\nTasarım sistemleri\nPrototipleme\nFigma, FigJam, Framer'
  lang.text = 'Türkçe · Ana dil\nİngilizce · İleri (C1)\nAlmanca · Orta (B1)'
  cert.entries = [entry('UX Araştırmaları', 'Interaction Design Foundation', '2022')]
  return cv
}
export function columnOf(cv: CV, section: string): Column {
  if (!twoColumns(cv.template)) return 'main'
  const custom = cv.sectionColumns?.[cv.template]?.[section]
  if (custom === 'main' || custom === 'side') return custom
  return ['lang', 'skills', 'cert'].includes(section) || (cv.template === 'peak' && section === 'school')
    ? 'side'
    : 'main'
}
export const entryVisible = (e: Entry) => [e.title, e.org, e.text, e.date].some((t) => t.trim())
export const hasContent = (s: Section) => s.text.trim() || s.entries.some(entryVisible)
export const colorOf = (cv: CV) => cv.color || templates.find((t) => t.id === cv.template)!.color
export const photoFree = (id: Template) => ['pure', 'classic', 'peak', 'focus'].includes(id)
export function filePhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 15e6) {
      reject(Error('En fazla 15 MB boyutunda JPG, PNG veya WebP seçin.'))
      return
    }
    const img = new Image(),
      url = URL.createObjectURL(file)
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(Error('Fotoğraf açılamadı.'))
    }
    img.onload = () => {
      URL.revokeObjectURL(url)
      const canvas = document.createElement('canvas')
      const ratio = Math.min(1, 800 / Math.max(img.width, img.height))
      canvas.width = Math.max(1, Math.round(img.width * ratio))
      canvas.height = Math.max(1, Math.round(img.height * ratio))
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.9))
    }
    img.src = url
  })
}
