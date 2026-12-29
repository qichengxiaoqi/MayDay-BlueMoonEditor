"""Local smoke check. All fixtures and output live in a temporary directory."""
import sys
import tempfile
from pathlib import Path
import subprocess

import cv2
import numpy as np
from PIL import Image

sys.dont_write_bytecode = True
ENGINE = Path(__file__).resolve().parents[1] / '舞台引擎'
sys.path.insert(0, str(ENGINE))
from encode import st, frame, export, codec_options
from model import Show, default, check, write, read, lib
from presets.demo import LOOKS, apply_look, demo


def sample(project, second=1):
    st.show = Show(check(project))
    buf = frame(round(second * 30))
    return np.frombuffer(buf, np.uint8).reshape(1080, st.show.width, 3)


def check_mark(directory):
    p = default()
    assert p['stage']['crownScale'] == 70
    assert len(LOOKS) == 3
    for name in LOOKS:
        sample(apply_look(default(), name))
    # The old schema has no size or icon reference.
    old = default()
    del old['stage']['crownScale'], old['stage']['badge']
    assert check(old)['stage']['crownScale'] == 100
    for fmt in (0, 1):
        p = default()
        g = p['stage']
        g.update(format=fmt, logo=0, mx=868, my=425)
        base = sample(p)
        center = round(g['mx'] * st.show.sx)
        widths = []
        for pct in [25, 50, 70, 100, 135, 180]:
            g.update(crownScale=pct, logo=1)
            delta = np.abs(sample(p).astype(int) - base)
            ys, xs = np.nonzero(delta.max(axis=2) > 48)
            assert abs((int(xs.min()) + int(xs.max())) / 2 - center) < 2
            assert max(abs(xs-center)) < g['mr']
            widths.append(int(np.ptp(xs)) + 1)
            # The upper opening faces right and the lower opening faces left.
            if pct == 100:
                r = .385 * g['mr']
                lit = lambda x, y: delta[round(g['my']+y*r), round(center+x*r)].max() > 48
                assert lit(0, -.82) and lit(0, -.18) and lit(0, .82)
                assert lit(-.5, -.5) and not lit(.5, -.5)
                assert lit(.54, .3) and not lit(-.5, .3)
        assert all(a < b for a, b in zip(widths, widths[1:]))
        print('Five widths', st.show.width, widths)
        for ty in ['PNG', 'WEBP']:
            # A 2:1 RGBA fixture. Transparent edges, a hole and two opacity levels.
            raw = np.zeros((120, 240, 4), np.uint8)
            raw[8:112, 8:232] = (255, 65, 34, 255)
            raw[8:112, 120:232, 3] = 128
            raw[40:80, 95:145] = (0, 0, 0, 0)
            source = Path(tempfile.mkdtemp(dir=directory)) / 'input.bin'
            Image.fromarray(raw).save(source, ty, lossless=True)
            meta = lib.ingest(source, 'demo.' + ty.lower(), 'badge')
            g.update(badge=meta['id'], crownScale=100)
            write(directory/'check.json', p)
            stored = read(directory/'check.json')
            assert stored['stage']['badge'] == meta['id']
            picture = sample(stored)
            cy = g['my']
            assert np.array_equal(picture[cy, center], base[cy, center])
            left, right = center-64, center+64
            assert abs(int(picture[cy, left, 0])-255) < 3
            expected = (base[cy, right].astype(float)+[255, 65, 34])/2
            assert np.max(np.abs(picture[cy, right]-expected)) < 3
            assert np.array_equal(picture[cy+78, center], base[cy+78, center])
            assert np.array_equal(picture[cy, center+130], base[cy, center+130])
            g.update(logo=0)
            assert np.array_equal(sample(p), base)
            g.update(logo=1, badge='builtin')
            assert not np.array_equal(sample(p), picture)
        print('PNG / WebP alpha and aspect OK')
    for alpha in [0, 255]:
        source = Path(tempfile.mkdtemp(dir=directory)) / 'input.bin'
        Image.new('RGBA', (32, 32), (16, 16, 16, alpha)).save(source, 'PNG')
        try:
            lib.ingest(source, 'invalid.png', 'badge')
        except ValueError:
            continue
        raise AssertionError('Invalid alpha accepted')


def check_paper():
    p = demo(default())
    g = p['stage']
    g.update(paperColors=6, particles=0, stars=0, crowd=0)
    for count in range(1, 9):
        g['paperCount'] = count
        for scale in (1, .75):
            pts = st.paper_data(g, 0, 1.6, 100, scale)
            assert len(pts) == count and np.allclose(pts[:, 1], g['paperY'])
            assert np.isclose(pts[:, 0].mean(), 960)
            assert np.allclose(np.diff(pts[:, 0]), 19.2*g['paperWidth']*scale/max(count-1, 1))
    g.update(paper=0, fire=0)
    base, end = sample(p, 17), sample(p, 21)
    g['fire'] = 100
    shells = sample(p, 17)
    y, x = np.ogrid[:1080, :1920]
    disk = (x-g['mx'])**2 + (y-g['my'])**2 < (.85*g['mr'])**2
    assert not np.array_equal(shells, base)
    assert np.array_equal(shells[disk], base[disk])
    g.update(paper=100, fire=0)
    rect = sample(p, 17)
    assert not np.array_equal(rect[disk], base[disk])
    g['paperShape'] = 1
    assert not np.array_equal(sample(p, 17), rect)
    assert np.array_equal(sample(p, 21), end)
    print('PASS: paper rail, shapes, layer occlusion and decay')


def check_video(directory):
    p = demo(default())
    assert p['song'] == 'silent' and len(p['events']) == 8 and len(p['parts']) == 8
    print('H.264', codec_options(False)[1])
    for fmt, size in [(2, (1280, 720)), (3, (960, 720))]:
        p['stage']['format'] = fmt
        src = directory / 'show.json'
        dst = directory / f'sample{fmt}.mp4'
        write(src, p)
        export(src, 17, 17.5, dst)
        video = cv2.VideoCapture(str(dst))
        assert video.isOpened() and video.get(cv2.CAP_PROP_FPS) == 30
        n = 0
        while True:
            ok, image = video.read()
            if not ok:
                break
            assert image.shape[1::-1] == size
            n += 1
        video.release()
        assert n == 15
        info = subprocess.run([lib.ffmpeg(), '-hide_banner', '-i', str(dst), '-f', 'null', '-'],
                              capture_output=True, check=True)
        assert b'Audio:' not in info.stderr
        print('Decoded', size, n, 'frames, silent')


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Please run with assertions enabled.')
    with tempfile.TemporaryDirectory(prefix='stage-check-') as tmp:
        directory = Path(tmp)
        lib.ASSETS = directory
        check_mark(directory)
        check_paper()
        check_video(directory)
        print('All checks passed.')
