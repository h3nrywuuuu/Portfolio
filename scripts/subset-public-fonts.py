"""Subset the published Alibaba faces without touching the Studio fonts."""
import json
from hashlib import sha256
from io import BytesIO
import re
import sys
from pathlib import Path

if Path('.performance/python').exists():
    sys.path.append(str(Path('.performance/python').resolve()))

from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(sys.argv[1])
fonts = root / 'assets/fonts'
css_file = fonts / 'alibaba-puhuiti.css'
if not css_file.exists():
    sys.exit(0)

def strings(value):
    if isinstance(value, str) and not value.startswith(('data:', './assets/', 'http:', 'https:')):
        yield value
    elif isinstance(value, dict):
        for item in value.values():
            yield from strings(item)
    elif isinstance(value, list):
        for item in value:
            yield from strings(item)

content = json.loads((root / 'content.json').read_text(encoding='utf-8'))
chars = set(''.join(strings(content)))
for path in [root / 'index.html', *root.glob('*.js')]:
    chars.update(path.read_text(encoding='utf-8'))
codepoints = set(range(32, 256)) | {ord(char) for char in chars}

def subset_face(match):
    source = fonts / match[1]
    font = TTFont(source, recalcTimestamp=False)
    options = subset.Options()
    options.layout_features = ['*']
    keep = subset.Subsetter(options=options)
    keep.populate(unicodes=codepoints)
    keep.subset(font)
    output = BytesIO()
    font.save(output)
    font.close()
    data = output.getvalue()
    name = source.stem + '-public-' + sha256(data).hexdigest()[:12] + '.woff2'
    (fonts / name).write_bytes(data)
    return "url('./" + name + "')"

css = css_file.read_text(encoding='utf-8')
css_file.write_text(re.sub(r"url\('\./([^']+\.woff2)'\)", subset_face, css), encoding='utf-8')
