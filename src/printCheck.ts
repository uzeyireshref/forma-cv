import { filePhoto, photoFree, type CV } from './model'
import type { Address, Proof, Rect, Report, Segment, Source } from './preflight'
import { savePDF } from './storage'

function pageFields(paper: HTMLElement) {
  const page = paper.getBoundingClientRect()
  const rect = (b: DOMRect): Rect => ({
    left: (b.left - page.left) / page.width,
    top: (b.top - page.top) / page.height,
    right: (b.right - page.left) / page.width,
    bottom: (b.bottom - page.top) / page.height,
  })
  const fields: Segment[] = []
  for (const node of paper.querySelectorAll<HTMLElement>('[data-field]')) {
    const block = node.closest<HTMLElement>('.block')!
    const text = node.textContent?.trim()
    if (!text) continue
    const at = { section: block.dataset.part!, entry: block.dataset.entry, field: node.dataset.field! }
    const heading = block.classList.contains('heading')
    const anchor = node.querySelector('a')
    const range = document.createRange()
    range.selectNodeContents(anchor ?? node)
    const hit = [...range.getClientRects()].filter((b) => b.width > 0 && b.height > 0).map(rect)
    const box = rect(node.getBoundingClientRect())
    const overflow = [...hit, box].some(
      (r) => r.left < -0.001 || r.right > 1.001 || r.top < -0.001 || r.bottom > 1.001,
    )
    const orphan = heading && !block.nextElementSibling
    fields.push({
      at,
      text,
      rect: box,
      overflow,
      orphan,
      heading,
      href: anchor?.getAttribute('href') ?? undefined,
      hit,
    })
  }
  return fields
}
export function runWorker<T>(data: unknown, signal?: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    const worker = new Worker(new URL('./preflightWorker.ts', import.meta.url), { type: 'module' })
    function end() {
      worker.terminate()
      signal?.removeEventListener('abort', cancel)
    }
    function cancel() {
      end()
      reject(Error('İşlem iptal edildi.'))
    }
    if (signal?.aborted) return cancel()
    signal?.addEventListener('abort', cancel, { once: true })
    worker.onmessage = ({ data }) => {
      end()
      if (data.error) reject(Error(data.error))
      else resolve(data.image ?? data.report)
    }
    worker.onerror = () => {
      end()
      reject(Error('PDF denetimi başlatılamadı.'))
    }
    try {
      worker.postMessage(data)
    } catch (e) {
      end()
      reject(e)
    }
  })
}
export async function preparePrint(root: HTMLElement) {
  await document.fonts.ready
  await Promise.all([...root.querySelectorAll<HTMLImageElement>('.sheet img')].map((img) => img.decode()))
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
}
let example: Promise<string> | undefined
async function samplePhoto(cv: CV) {
  if (!cv.photo || !cv.profile.photo || photoFree(cv.template)) return ''
  if (cv.profile.photo === '/deniz.png') return '/deniz.png'
  // Initial drafts store the encoded sample just like a user photo.
  example ??= fetch('/deniz.png')
    .then((r) => r.blob())
    .then((b) => filePhoto(new File([b], 'deniz.png', { type: 'image/png' })))
    .catch(() => '')
  return cv.profile.photo === (await example) ? '/deniz.png' : ''
}
export async function checkOutput(
  cv: CV,
  root: HTMLElement,
  bad: boolean,
  signal?: AbortSignal,
): Promise<Proof> {
  if (!window.forma) throw Error('PDF kontrolü için Forma CV masaüstü uygulamasını açın.')
  await preparePrint(root)
  if (!root.isConnected || signal?.aborted) throw Error('CV değişti. Yeniden kontrol edin.')
  const pages = [...root.querySelectorAll<HTMLElement>('.sheet .paper')].map(pageFields)
  if (!pages.length) throw Error('Baskı önizlemesi bulunamadı.')
  const source: Source = { pages, overflow: bad }
  const bytes = new Uint8Array(await window.forma.renderPDF())
  const report = await runWorker<Report>(
    {
      cv: { ...cv, application: undefined, profile: { ...cv.profile, photo: await samplePhoto(cv) } },
      source,
      bytes,
    },
    signal,
  )
  return { cv, report, bytes }
}
export function goToField(at: Address) {
  const panel = document.getElementById('form-' + at.section)
  const group = at.entry ? panel?.querySelector('[data-entry="' + CSS.escape(at.entry) + '"]') : panel
  const element =
    group?.querySelector<HTMLElement>('[data-field="' + CSS.escape(at.field) + '"]') ??
    group?.querySelector<HTMLElement>('button,input,textarea')
  element?.scrollIntoView({ block: 'center' })
  element?.focus({ preventScroll: true })
}
export async function saveChecked(proof: Proof, current: CV) {
  if (current !== proof.cv) throw Error('CV değişti. Yeniden kontrol edin.')
  if (proof.report.findings.some((f) => f.block)) throw Error('Kaydetmeden önce engelleri giderin.')
  return savePDF(current.title, proof.bytes)
}
