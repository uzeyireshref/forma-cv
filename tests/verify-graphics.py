"""Run after tests/pdf-selection.mjs. Cross-check saved copies at 144 dpi."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path('tmp/python').resolve()))
from PIL import ImageChops, ImageDraw
from pypdf import PdfReader
import pypdfium2 as pdfium
import pypdfium2.raw as raw

root = Path('tmp/graphics-check')


def render(path, index, kind):
    doc = pdfium.PdfDocument(str(path))
    page = doc[index]
    image = page.render(scale=2).to_pil().convert('RGB').copy()
    boxes = []
    if index == 0:
        for obj in page.get_objects(filter=[kind], max_depth=1):
            x1, y1, x2, y2 = obj.get_bounds()
            boxes.append((x1, page.get_height()-y2, x2, page.get_height()-y1))
    page.close()
    doc.close()
    return image, boxes


def check(source, result, kind, dx, dy, factor):
    original, changed = PdfReader(source), PdfReader(result)
    assert len(original.pages) == len(changed.pages)
    for i, (a, b) in enumerate(zip(original.pages, changed.pages)):
        assert ''.join(a.extract_text().split()) == ''.join(b.extract_text().split()), (source, i, 'text')
        left, old = render(source, i, kind)
        right, new = render(result, i, kind)
        assert left.size == right.size
        diff = ImageChops.difference(left, right)
        if i == 0:
            assert diff.getbbox() and len(old) == len(new) > 0
            x, y, r, bottom = old[0]
            expected = (x+dx, y+dy, x+dx+(r-x)*factor, y+dy+(bottom-y)*factor)
            assert all(abs(u-v)<0.02 for u,v in zip(expected,new[0])), (source, old, new)
            assert old[1:] == new[1:]
            draw = ImageDraw.Draw(diff)
            for x1, y1, x2, y2 in (old[0], new[0]):
                draw.rectangle((round(x1*2)-3, round(y1*2)-3, round(x2*2)+3, round(y2*2)+3),fill='black')
        assert not diff.getbbox(), (source,i,diff.getbbox())
    print(source.name, len(original.pages), 'pages OK')


for name in ['atlas','mira','navy','sage','studio','axis','long']:
    source = Path('output/pdf/Atlas.pdf') if name == 'atlas' else Path('tmp/pdfs') / (name+'.pdf')
    check(source,root/(name+'.pdf'),raw.FPDF_PAGEOBJ_IMAGE,5,0,.85)

check(root/'form-source.pdf',root/'form-result.pdf',raw.FPDF_PAGEOBJ_FORM,110,4,.8)
annotation = PdfReader(root/'form-result.pdf').pages[0]['/Annots'][0].get_object()
assert annotation['/A']['/URI'] == 'https://example.org/project'
for name, expected in [('/Rect',[158,206,226,223.6]),('/QuadPoints',[158,223.6,226,223.6,158,206,226,206])]:
    assert len(annotation[name]) == len(expected)
    assert all(abs(u-v)<.01 for u,v in zip(annotation[name],expected)), (name, annotation[name])
print('Text, geometry, visible changes, untouched page regions and URI coordinates verified')
