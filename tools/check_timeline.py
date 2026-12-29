"""Regression checks for phase-preserving timeline edits. Uses silent fixtures only."""
from copy import deepcopy
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / '舞台引擎'))
from model import Show, check, default, write, read
from presets.demo import demo


def cut(p, group, key, at):
    e = next(x for x in p[group] if x['id'] == key)
    if group == 'parts':
        low, high = 0, e['dur'] + (3 if e['kind'] == 'paper' else 0)
    else:
        n = e['count'] - 1 if e['type'] in ('chase', 'repeat') else 0
        low = -e['rise'] / 1000
        high = (n * e['interval'] + e['hold'] + e['fade']) / 1000
        if e['type'] == 'fan':
            low -= .42
            high += 1.74
    low, high = e.get('crop', (low, high))
    origin = e['at'] - (low if 'crop' in e else 0)
    mid = round(at - origin, 3)
    assert low < mid < high
    v = dict(e, id=1+max(x['id'] for k in ('parts', 'events') for x in p[k]),
             at=at, crop=[mid, high])
    e.update(at=round(origin+low, 3), crop=[low, mid])
    p[group].append(v)
    return v['id']


def main():
    original = check(demo(default()))
    p = deepcopy(original)
    p['markers'] = [dict(at=6.375, label='起拍')]
    right = cut(p, 'events', 3, 6.375)
    cut(p, 'events', right, 7.1)
    cut(p, 'events', 6, 12.5)
    cut(p, 'parts', 105, 13.5)
    cut(p, 'parts', 106, 15)
    right = cut(p, 'parts', 107, 17)
    cut(p, 'parts', right, 18.5)
    with TemporaryDirectory() as tmp:
        path = Path(tmp)/'plan.json'
        write(path, p)
        p = read(path)
    assert p['markers'][0]['label'] == '起拍'
    a, b = Show(original), Show(p)
    for frame in range(720):
        t = frame/30
        assert a.values(t) == b.values(t), t
    invalid = deepcopy(p)
    invalid['events'][2]['crop'] = [5, -1]
    try:
        check(invalid)
    except ValueError:
        pass
    else:
        raise AssertionError('invalid crop accepted')
    print('PASS: markers, split twice, 720 lamp samples, invalid crop rejected')
    if '--render' in sys.argv:
        import encode
        for i in (180, 192, 208, 214, 360, 375, 404, 405, 406, 449, 450, 451,
                  509, 510, 511, 521, 554, 555, 556, 629):
            encode.st.show = a
            before = encode.frame(i)
            encode.st.show = b
            assert before == encode.frame(i), i
        print('PASS: 20 identical frames across lamp, emitter and paper flight splits')


if __name__ == '__main__':
    main()
