import { inspectOutput } from './inspectOutput'
import { preview } from './pdf'
import { analyze, type Source } from './preflight'
import type { CV } from './model'
self.onmessage = async ({ data }: { data: { bytes: Uint8Array; cv: CV; source: Source; page?: number } }) => {
  try {
    if (data.page !== undefined) {
      const { image } = await preview(data.bytes, data.page)
      self.postMessage({ image }, { transfer: [image.data.buffer] })
      return
    }
    const report = analyze(data.cv, data.source, await inspectOutput(data.bytes))
    self.postMessage({ report })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'PDF kontrol edilemedi.' })
  }
}
