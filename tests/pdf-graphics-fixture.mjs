import { PDFDocument, PDFString, rgb } from 'pdf-lib'
import { readFile } from 'node:fs/promises'

export async function example(group, quad = false) {
  const portrait = await readFile('public/deniz.png')
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([600, 400])
  const src = group ? await PDFDocument.create() : pdf
  const base = group ? src.addPage([150, 130]) : page
  const image = await src.embedPng(portrait)
  const x = group ? 5 : 40,
    y = group ? 35 : 220
  base.drawImage(image, { x, y, width: 90, height: 90 })
  if (group) {
    base.drawRectangle({
      x: 1,
      y: 31,
      width: 98,
      height: 98,
      borderWidth: 1,
      borderColor: rgb(0, 0.4, 0.5),
    })
    base.drawText('PROJECT', { x: 10, y: 10, size: 15 })
    await src.flush()
    const embedded = await pdf.embedPage(base)
    page.drawPage(embedded, { x: 40, y: 180 })
    page.drawPage(embedded, { x: 370, y: 180 })
    const ann = pdf.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [50, 185, 135, 207],
      Border: [0, 0, 0],
      ...(quad ? { QuadPoints: [50, 207, 135, 207, 50, 185, 135, 185] } : {}),
      A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.org/project') },
    })
    page.node.addAnnot(pdf.context.register(ann))
  }
  page.drawText('Control', { x: 25, y: 55, size: 12 })
  return new Uint8Array(await pdf.save())
}
