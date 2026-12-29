"""A silent, 24-second stage study. No recording or song data is required."""
import json
from pathlib import Path

LOOKS = json.loads(Path(__file__).with_name('looks.json').read_text(encoding='utf8'))


def apply_look(project, name):
    for key, settings in LOOKS[name].items():
        project[key].update(settings)
    return project


def demo(project):
    apply_look(project, '星潮蓝 · 16:9')
    project.update(duration=24, pos=0, loop=[12, 18])
    project['stage'].update(bpm=120, fireDensity=75, coldDensity=68)
    project['config'].update(base=78, master=90)

    def light(at, bank, kind, power, hold=150, tail=540):
        project['events'].append(dict(id=len(project['events'])+1, at=at, bank=bank,
            type=kind, power=power, rise=160, hold=hold, fade=tail,
            count=4, interval=500, mute=False))

    def part(kind, at, dur, power, a='#146CFF', b='#FFFFFF'):
        project['parts'].append(dict(id=100+len(project['parts']), kind=kind,
            at=at, dur=dur, power=power, a=a, b=b, mute=False))

    light(2, 12, 'flash', 51)
    light(4, 3, 'flash', 64)
    light(6, 15, 'chase', 66)
    light(9, 12, 'flash', 62, 320)
    light(11, 15, 'dark', 75, 320, 390)
    light(12, 15, 'fan', 85, 650, 940)
    light(16, 15, 'chase', 64)
    light(20, 15, 'fan', 80, 300, 1100)
    part('stick', 0, 0, 66)
    part('stick', 5, 2, 87, '#52BFFF')
    part('stick', 11.5, .5, 100, '#FFFFFF')
    part('stick', 13.5, 2, 90, '#298AFF', '#DBF6FF')
    part('stick', 21, 3, 45, '#146CFF')
    part('cold', 12, 3.1, 80)
    part('fire', 12.2, 9, 95)
    part('paper', 16, 1.6, 100)
    return project
