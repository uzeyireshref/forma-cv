"""Run after tests/pdf-objects.mjs. Compare original and saved copies at 144 dpi."""
from pathlib import Path
import json
import sys

sys.path.insert(0, str(Path('tmp/python').resolve()))
from PIL import ImageChops, ImageDraw
from pypdf import PdfReader
import pypdfium2 as pdfium


def render(path, index):
    doc = pdfium.PdfDocument(str(path))
    page = doc[index]
    image = page.render(scale=2).to_pil().convert('RGB').copy()
    page.close()
    doc.close()
    return image


def contents(page):
    text = ''.join(page.extract_text().split())
    fonts = page['/Resources']['/Font'].get_object()
    return text, sorted(str(obj.get_object().get('/BaseFont')) for obj in fonts.values())


root = Path('tmp/pdf-motion')
cases = json.loads((root / 'cases.json').read_text(encoding='utf-8'))
assert len(cases) == 11
for case in cases:
    title = case['name']
    source, moved = Path(case['path']), root / (title + '.pdf')
    a, b = PdfReader(source), PdfReader(moved)
    assert len(a.pages) == len(b.pages), title
    for i, (old, new) in enumerate(zip(a.pages, b.pages)):
        assert contents(old) == contents(new), (title, i, 'text or fonts')
        left, right = render(source, i), render(moved, i)
        assert left.size == right.size, (title, i, 'page dimensions')
        diff = ImageChops.difference(left, right)
        if i == 0:
            assert diff.getbbox(), (title, 'no visible movement')
            box = case['box']
            draw = ImageDraw.Draw(diff)
            for offset in (0, 12):
                draw.rectangle((
                    round((box['left'] + offset) * 2) - 3, round(box['top'] * 2) - 3,
                    round((box['right'] + offset) * 2) + 3, round(box['bottom'] * 2) + 3,
                ), fill='black')
        assert diff.getbbox() is None, (title, i, diff.getbbox())
    print(title, len(a.pages), 'OK')

annot = PdfReader(root / 'quad.pdf').pages[0]['/Annots'][1].get_object()
assert annot['/A']['/URI'] == 'https://example.org/resume'
assert list(annot['/Rect']) == [51, 576, 117, 594]
assert list(annot['/QuadPoints']) == [51, 594, 117, 594, 51, 576, 117, 576]
print('All text, fonts, page pixels outside the move and URI coordinates verified')
