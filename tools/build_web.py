"""Bundle the shared UI, portable renderer, generated texture and public presets."""
import base64
from io import BytesIO
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
ENGINE = ROOT / '舞台引擎'
sys.path.insert(0, str(ENGINE))
from PIL import Image
import model
from presets.demo import LOOKS, demo
from scene.lunar import albedo


def data_uri(mime, raw):
    return 'data:' + mime + ';base64,' + base64.b64encode(raw).decode('ascii')


def build():
    def read(name):
        return (ENGINE / name).read_text(encoding='utf-8-sig')

    # No access to the user's library, autosaves, recordings or legacy cues.
    tex = BytesIO()
    Image.fromarray(albedo()).resize((1024, 512)).convert('L').save(tex, 'PNG')
    seed = dict(blank=model.default(), demo=demo(model.default()), looks=LOOKS,
                moon=data_uri('image/png', tex.getvalue()), sky=read('scene/sky.frag'))
    head = 'const stageSeed=' + json.dumps(seed, ensure_ascii=False, separators=(',', ':')) + ';'
    scripts = [head, read('webstage.js'), read('browser.js')]
    html = read('index.html').replace('five.svg', data_uri('image/svg+xml', (ENGINE/'five.svg').read_bytes()))
    html = re.sub(r'<link rel="stylesheet" href="([\w.]+)">',
                  lambda m: '<style>\n' + read(m[1]) + '\n</style>', html)
    scripts.extend(read(js) for js in re.findall(r'<script src="([\w.]+)"></script>', html))
    html = re.sub(r'<script src="[\w.]+"></script>', '', html)
    html = html.replace('</body>', ''.join('<script>\n' + s.replace('</script>', r'<\/script>') +
                                              '\n</script>\n' for s in scripts) + '</body>')
    dest = ROOT / 'web' / 'index.html'
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(html, encoding='utf-8', newline='\n')
    print('web/index.html', dest.stat().st_size, 'bytes')


if __name__ == '__main__':
    build()
