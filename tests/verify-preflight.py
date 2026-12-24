"""Verify the PDF saved by tests/preflight.mjs and the ten template exports offline."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path('tmp/python').resolve()))
import pypdfium2 as pdfium
from pypdf import PdfReader


def check(path, expected):
    reader = PdfReader(path)
    assert len(reader.pages) == 1, path
    page = reader.pages[0]
    areas = {}
    for item in page.get('/Annots', []):
        annot = item.get_object()
        if annot.get('/Subtype') != '/Link':
            continue
        target = annot['/A']['/URI']
        rect = tuple(map(float,annot['/Rect']))
        x1,y1,x2,y2 = rect
        assert 0<=x1<x2<=float(page.mediabox.width)
        assert 0<=y1<y2<=float(page.mediabox.height)
        areas.setdefault(target,[]).append(rect)
    assert set(areas) == set(expected), (path,areas)
    doc = pdfium.PdfDocument(str(path))
    page = doc[0]
    text = page.get_textpage()
    for target, label in expected.items():
        covered = []
        for bounds in areas[target]:
            covered.append(text.get_text_bounded(*bounds))
        assert label in ''.join(''.join(covered).split()), (path, target, covered)
    if len(expected)==3:
        page.render(scale=1.3).to_pil().save('tmp/preflight-proof.png')
    text.close()
    page.close()
    doc.close()
    print(path.name, len(expected), 'targets and text regions verified')


sample = {'mailto:deniz.aydin@example.com':'deniz.aydin@example.com','https://denizaydin.example/':'denizaydin.example'}
check(Path('tmp/preflight-reviewed.pdf'),{**sample,'https://linkedin.com/in/deniz-test':'linkedin.com/in/deniz-test'})
check(Path('output/pdf/Atlas.pdf'),sample)
for name in ['pure','mira','navy','classic','sage','studio','axis','peak','focus']:
    check(Path('tmp/pdfs')/(name+'.pdf'),sample)
