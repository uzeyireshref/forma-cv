"""Measure the isolated PDF object trials. This never reads user documents."""
from pathlib import Path
import sys
import json
sys.path.insert(0, str(Path('tmp/python').resolve()))
import pypdfium2 as pdfium
from PIL import ImageChops, ImageDraw

directory = Path('tmp/photo-study')
study = json.loads((directory / 'study.json').read_text(encoding='utf8'))


def render(path):
    document = pdfium.PdfDocument(str(path))
    page = document[0]
    image = page.render(scale=2).to_pil().convert('RGB').copy()
    page.close()
    document.close()
    return image


results = []
for trial in study['trials']:
    name = trial['name']
    old = render(directory / (name + '-source.pdf'))
    new = render(directory / (name + '-moved.pdf'))
    x1, y1, x2, y2 = trial['bounds']
    box = (round(x1 * 2), round(old.height - y2 * 2), round(x2 * 2), round(old.height - y1 * 2))
    shifted = tuple(v + trial['dx'] * 2 if i % 2 == 0 else v for i, v in enumerate(box))
    original = old.crop(box)
    moved = new.crop(shifted)
    change = ImageChops.difference(original, moved)
    red, green, blue = change.split()
    mask = ImageChops.lighter(red, ImageChops.lighter(green, blue))
    pixels = mask.width * mask.height - mask.histogram()[0]
    if name.startswith('atlas'):
        ring = sum(1 for row in range(mask.height) for col in range(mask.width)
                   if mask.getpixel((col, row)) and abs(((col+0.5-120)**2 + (row+0.5-120)**2)**0.5-120) < 2)
        print(name, 'within 2 pixels of circle edge', ring)
    if name == 'group':
        old.crop((40, 135, 1040, 475)).save(directory/'group-before.png')
        new.crop((40, 135, 1040, 475)).save(directory/'group-after.png')
    outside = ImageChops.difference(old, new)
    draw = ImageDraw.Draw(outside)
    for x, y, right, bottom in [box, shifted]:
        draw.rectangle((x-2, y-2, right+2, bottom+2), fill='black')
    original.save(directory / (name+'-crop-source.png'))
    moved.save(directory / (name+'-crop-moved.png'))
    result = dict(name=name, pixels=pixels, total=change.width*change.height,
                  changed_outside=outside.getbbox(), link_before=trial['linkBefore'], link_after=trial['linkAfter'])
    print(result)
    results.append(result)
(directory / 'results.json').write_text(json.dumps(results, indent=2), encoding='utf8')
