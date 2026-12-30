"""Copy only public source files into a new directory. Never overwrite a checkout."""
from pathlib import Path
from shutil import copy2
import argparse

ROOT = Path(__file__).resolve().parents[1]


def public_files():
    for entry in (ROOT / '.gitignore').read_text(encoding='utf-8-sig').splitlines():
        if entry.startswith('!/') and not entry.endswith('/'):
            rel = Path(entry[2:])
            src = ROOT / rel
            if rel.is_absolute() or '..' in rel.parts or not src.is_file() or src.resolve() != src:
                raise ValueError(f'缺失或无效的发布文件 {rel}')
            allowed = {'.py','.js','.html','.css','.svg','.frag','.cmd'}
            fixed = {'.gitignore','README.md','GUIDE.md','LICENSE.md','requirements.txt','荧光棒配色模板.txt',
                     'docs/custom-badge.png','docs/console.png','舞台引擎/presets/looks.json'}
            fixed.update(('desktop/main.cjs',
                          'tools/check_mixer.cjs',
                          'desktop/build.mjs',
                          'desktop/distribute.py',
                          'desktop/package.json',
                          'desktop/package-lock.json',
                          '.github/workflows/release.yml',
                          '.gitattributes',
                          'docs/rig.png',
                          'docs/stage-blue.png',
                          'docs/stage-pink.png',
                          'docs/project.png',
                          'docs/render.png',
                          'docs/edit.png',
                          'docs/preview.jpg',
                          'docs/preview.mp4'))
            if rel.suffix not in allowed and rel.as_posix() not in fixed:
                raise ValueError(f'需要单独确认文件用途 {rel}')
            yield rel


def main():
    cli = argparse.ArgumentParser(description='复制公开文件到全新目录。不会初始化或推送 Git 仓库。')
    cli.add_argument('output', type=Path)
    dest = cli.parse_args().output.resolve()
    if dest.is_relative_to(ROOT) or dest.exists():
        cli.error('请指定项目目录之外的全新文件夹。')
    files = list(public_files())
    if 'README.md' not in [str(p) for p in files]:
        cli.error('找不到公开文件清单。')
    dest.mkdir(parents=True)
    for rel in files:
        (dest / rel).parent.mkdir(parents=True, exist_ok=True)
        copy2(ROOT / rel, dest / rel)
    print(f'已复制 {len(files)} 个文件到 {dest}')


if __name__ == '__main__':
    main()
