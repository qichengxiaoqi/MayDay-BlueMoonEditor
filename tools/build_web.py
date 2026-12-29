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
    # Share the renderer with the product page without booting the editor.
    def function(src, name):
        start = src.index('function ' + name + '(')
        return src[start:src.index('\n}', start) + 2]
    tools = read('tools.js')
    timing = read('clips.js')
    helpers = [
        "let project; const groupKeys=['lf','rf','lt','rt'], sx=()=>1;",
        "const round=v=>Math.round(v*1000)/1000, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));",
        next(l for l in read('app.js').splitlines() if l.startswith('function duration(')),
        timing[timing.index('function sourceSpan('):timing.index('function cropTo(')],
        function(tools,'railPoints'), function(tools,'paperRail')
    ]
    site = ROOT / 'docs'
    (site/'stage.js').write_text('\n'.join([head, *helpers, read('webstage.js')]), encoding='utf8', newline='\n')
    online = html.replace('</head>', '<script src="concert.js"></script></head>')
    online = online.replace('width=device-width,initial-scale=1', 'width=1180')
    (site/'editor.html').write_text(online, encoding='utf8', newline='\n')
    dest = ROOT / 'web' / 'index.html'
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(html, encoding='utf-8', newline='\n')
    print('web/index.html', dest.stat().st_size, 'bytes')


if __name__ == '__main__':
    build()
