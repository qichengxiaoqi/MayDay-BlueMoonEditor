"""Keep the desktop archives and the self-contained web editor separate from source/media."""
import sys
import json
import os
import re
import urllib.request
import tarfile
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SYSTEMS = {'win32': 'Windows', 'darwin': 'macOS', 'linux': 'Linux'}
ARCH = ('x64', 'arm64')


def name(platform, arch):
    suffix = 'tar.gz' if platform == 'linux' else 'zip'
    return f'BlueMoonEditor-{SYSTEMS[platform]}-{arch}.{suffix}'


def check():
    html = (ROOT / 'web/index.html').read_text('utf8')
    engine = ROOT / '舞台引擎'
    for path in [*engine.glob('*.js'), *engine.glob('*.css')]:
        src = path.read_text('utf-8-sig').replace('</script>', r'<\/script>')
        if src not in html:
            raise ValueError(f'Rebuild web/index.html with tools/build_web.py ({path.name})')
    if 'const stageSeed=' not in html or 'paperRail' not in html:
        raise ValueError('Missing demo')


def pack():
    out = ROOT / 'desktop/output'
    out.mkdir(exist_ok=True)
    for arch in ARCH:
        src = ROOT / 'desktop/dist' / f'BlueMoonEditor-{sys.platform}-{arch}'
        dest = out / name(sys.platform, arch)
        if sys.platform == 'darwin':
            app = src / 'BlueMoonEditor.app'
            if not (app / 'Contents/Resources/app.asar').exists():
                raise ValueError('Missing app')
            subprocess.run(['ditto', '-c', '-k', '--keepParent', app, dest], check=True)
        else:
            exe = 'BlueMoonEditor.exe' if sys.platform == 'win32' else 'BlueMoonEditor'
            if not (src / exe).exists() or not (src / 'resources/app.asar').exists():
                raise ValueError('Missing runtime')
            if sys.platform == 'linux':
                with tarfile.open(dest, 'w:gz', compresslevel=5) as archive:
                    archive.add(src, arcname='BlueMoonEditor')
            else:
                with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED, compresslevel=5) as archive:
                    for path in src.rglob('*'):
                        if path.is_file():
                            archive.write(path, Path('BlueMoonEditor') / path.relative_to(src))
        print(dest.name, dest.stat().st_size)


def verify():
    dest = ROOT / 'assets'
    expected = {name(p, a) for p in SYSTEMS for a in ARCH}
    if {p.name for p in dest.iterdir()} != expected:
        raise ValueError('Unexpected or missing release assets')
    for filename in expected:
        path = dest / filename
        if path.stat().st_size < 10_000_000:
            raise ValueError(filename)
        with (zipfile.ZipFile(path) if filename.endswith('.zip') else tarfile.open(path)) as f:
            names = f.namelist() if isinstance(f, zipfile.ZipFile) else f.getnames()
            if not any(n.endswith('/app.asar') for n in names):
                raise ValueError(filename)
    with zipfile.ZipFile(dest/'BlueMoonEditor-Web.zip','w',zipfile.ZIP_DEFLATED) as f:
        f.write(ROOT/'web/index.html', 'index.html')


def notes():
    # A runner can check out a tag as a detached commit without its annotation.
    repo, tag = os.environ['GITHUB_REPOSITORY'], os.environ['GITHUB_REF_NAME']
    if not re.fullmatch(r'v\d+\.\d+\.\d+', tag):
        raise ValueError('Invalid version')

    def api(path):
        req = urllib.request.Request(f'https://api.github.com/repos/{repo}/git/{path}')
        if os.getenv('GH_TOKEN'):
            req.add_header('Authorization', 'Bearer ' + os.environ['GH_TOKEN'])
        with urllib.request.urlopen(req, timeout=30) as response:
            return json.load(response)

    ref = api('ref/tags/' + tag)['object']
    if ref['type'] == 'tag':
        annotation = api('tags/' + ref['sha'])
        ref = annotation['object']
        message = annotation['message'].strip()
    else:
        message = subprocess.check_output(['git', 'log', '-1', '--format=%B'], encoding='utf8').strip()
    if not message or ref['type'] != 'commit' or ref['sha'] != os.environ['GITHUB_SHA']:
        raise ValueError('Missing release notes or mismatched commit')
    link = f'https://github.com/{repo}/blob/{tag}/README.md'
    Path('release.md').write_text(f'{message}\n\n[下载说明和图文教程]({link})\n', encoding='utf8')


if __name__ == '__main__':
    {'check': check, 'pack': pack, 'verify': verify, 'notes': notes}[sys.argv[1]]()
