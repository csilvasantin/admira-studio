#!/usr/bin/env python3
"""Build a reviewable extension ZIP; never installs or submits it."""
import argparse
import json
import re
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

parser = argparse.ArgumentParser()
parser.add_argument('output', type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1] / 'extensions/admira-studio-importer'
manifest = json.loads((root / 'manifest.json').read_text())
files = ['manifest.json', 'background.js', 'content.js', 'content.css', 'clip-marks.js', 'youtube-clip.js', 'media-link.js', 'shared.js', 'stock-size.js', 'panel-frame.js', 'youtube-search.js', 'project-formats.js', 'update-check.js', 'i18n.js', 'i18n-common.js', 'sidepanel.html', 'sidepanel.css', 'sidepanel.js', 'tag-manager.js', 'icons/admira.svg', *manifest['icons'].values()]
# Actualiza esta comprobación en cada versión nueva (README, «Publicar»).
assert manifest['manifest_version'] == 3 and manifest['version'] == '1.0.23', manifest['version']
# Todo lo que el manifest, el service worker y el panel cargan tiene que viajar en el ZIP.
referenced = {manifest['background']['service_worker'], manifest['side_panel']['default_path']}
for script in manifest.get('content_scripts', []):
    referenced.update(script.get('js', []) + script.get('css', []))
referenced.update(re.findall(r"'([\w.-]+\.js)'", re.search(r'importScripts\(([^)]*)\)', (root / 'background.js').read_text()).group(1)))
referenced.update(re.findall(r'<script src="([\w.-]+)"', (root / 'sidepanel.html').read_text()))
referenced.update(re.findall(r'<link rel="stylesheet" href="([\w.-]+)"', (root / 'sidepanel.html').read_text()))
referenced.update(re.findall(r'<img\b[^>]*\bsrc="([\w./-]+)"', (root / 'sidepanel.html').read_text()))
missing = sorted(referenced - set(files))
assert not missing, f'Faltan en el ZIP: {missing}'
assert len(files) == len(set(files))
assert all((root / name).is_file() and (root / name).resolve().is_relative_to(root) for name in files)
args.output.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(args.output, 'w', compression=ZIP_DEFLATED) as archive:
    for name in files:
        archive.write(root / name, name)
with ZipFile(args.output) as archive:
    assert archive.testzip() is None
    assert json.loads(archive.read('manifest.json')) == manifest
print(f'{manifest["name"]} {manifest["version"]}: {len(files)} archivos; ZIP verificado, sin instalar ni enviar.')
