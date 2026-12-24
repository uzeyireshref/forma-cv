import { lines, modify, preview, type Line } from './pdf'
import { transformObjects } from './pdfObjects'
import type { ObjectEdit } from './pdfSelection'

self.onmessage = async ({
  data,
}: {
  data: { bytes: Uint8Array; page: number; line: Line; objects?: ObjectEdit }
}) => {
  try {
    if (data.objects) {
      const bytes = await transformObjects(data.bytes, data.page, data.objects, lines)
      const { image } = await preview(bytes, data.page)
      self.postMessage({ bytes, image }, { transfer: [bytes.buffer, image.data.buffer] })
      return
    }
    const result = await modify(data.bytes, data.page, data.line)
    self.postMessage({ bytes: result }, { transfer: [result.buffer] })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Taşıma doğrulanamadı.' })
  }
}
