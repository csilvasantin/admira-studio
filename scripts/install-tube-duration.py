"""Add duration to Telegram imports on an idle Tube. Dry run by default."""
import argparse
import datetime
import pathlib
import shutil
import subprocess


def patch(src):
    marker = "const {measureVideo} = require('./tube-duration.cjs');"
    if marker in src:
        if 'await measureVideo(job.file)' not in src or 'payload.durationSeconds = seconds' not in src:
            raise ValueError('Incomplete duration installation')
        return src

    def once(old, new):
        nonlocal src
        if src.count(old) != 1:
            raise ValueError('Check anchor: ' + old[:60])
        src = src.replace(old, new)

    once("const http = require('http');", marker + "\nconst http = require('http');")
    once("    if (size > STOCK_PARTES_DESDE) {", """    if (fmt === 'video' && !isSunoImport) {
      const seconds = await measureVideo(job.file);
      if (seconds) payload.durationSeconds = seconds;
    }
    if (size > STOCK_PARTES_DESDE) {""")
    once("capabilities:{clip:true,montage:true,captions:true}",
         "capabilities:{clip:true,montage:true,captions:true,durationSeconds:true}")
    return src


def install(target, apply):
    helper = pathlib.Path(__file__).with_name('tube-duration.cjs')
    module = target.with_name(helper.name)
    source = target.read_text()
    patched = patch(source)
    subprocess.run(['node', '--check', str(helper)], check=True)
    subprocess.run(['node', '--check'], input=patched, text=True, check=True)
    if not apply:
        print('Duration patch verified')
        return
    if patched == source and module.exists() and module.read_bytes() == helper.read_bytes():
        print('Already installed')
        return
    for name in ('yt-dlp', 'ffmpeg', 'ffprobe'):
        if subprocess.run(['pgrep','-x',name], stdout=subprocess.DEVNULL).returncode != 1:
            raise SystemExit('Check pending jobs before installing')
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    if target.read_text() != source:
        raise SystemExit('Tube changed during preparation')
    for dest in (module, target):
        if dest.exists():
            shutil.copy2(dest, dest.with_name(dest.name + '.pre-duration-' + stamp))
        tmp = dest.with_name(dest.name + '.new-' + stamp)
        if dest == target:
            shutil.copy2(target, tmp)
            tmp.write_text(patched)
        else:
            shutil.copy2(helper, tmp)
        tmp.replace(dest)
    print('Backup .pre-duration-' + stamp)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', type=pathlib.Path)
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    install(args.file, args.apply)
