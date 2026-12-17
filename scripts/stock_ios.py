"""Variantes de vídeo para el player nativo. Preparación sin credenciales y publicación separada."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
import urllib.parse

PUBLIC = 'https://stock.admira.store/stock/'
MANIFEST = 'ios-h264-v1.json'
CHECKED = 'ios-scan-v1.json'
MAX_SOURCE = 1024 ** 3
MAX_COPY = 300 * 1024 ** 2
UA = 'AdmiraStudio/1.0'
ID = re.compile(r'[A-Za-z0-9_-]{1,100}')
OUT = Path(os.environ.get('STUDIO_VIDEO_OUTPUT', 'ios-work'))
MEDIA_OPTIONS = ['-v', 'error', '-protocol_whitelist', 'file', '-format_whitelist', 'mov,matroska,webm']


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


http = urllib.request.build_opener(NoRedirect)


def request(url, method='GET', data=None, headers=None, missing=False):
    req = urllib.request.Request(url, data=data, method=method, headers={'User-Agent': UA, **(headers or {})})
    try:
        return http.open(req, timeout=180)
    except urllib.error.HTTPError as error:
        if missing and error.code == 404:
            error.close()
            return None
        raise


def index():
    with request(PUBLIC + 'index.json') as res:
        rows = json.load(res)['items']
    videos = {}
    for item in rows:
        key, ext, size = item.get('id'), item.get('ext'), item.get('size')
        if (item.get('type') not in ('video', 'animation') or not ID.fullmatch(key or '') or
                ext not in ('mp4', 'webm', 'mov') or not isinstance(size, int) or size <= 0 or
                item.get('assetKey') != f'stock/{key}/asset.{ext}'):
            continue
        videos[key] = item
    if not videos:
        raise ValueError('Índice de vídeos vacío')
    return videos


def fingerprint(item):
    sha = item.get('contentHash') or ''
    return f"{item['ext']}-{item['size']}-{sha}"


def get_info(path):
    data = json.loads(subprocess.check_output(
        ['ffprobe', *MEDIA_OPTIONS, '-show_streams', '-show_format', '-of', 'json', str(path)],
        timeout=60, stderr=subprocess.PIPE))
    video = next(t for t in data['streams'] if t['codec_type'] == 'video'
                 and not t.get('disposition', {}).get('attached_pic'))
    audio = next((t for t in data['streams'] if t['codec_type'] == 'audio'), None)
    duration = float(data['format']['duration'])
    if not math.isfinite(duration) or duration <= 0 or video.get('width', 0) <= 0 or video.get('height', 0) <= 0:
        raise ValueError('Formato incompleto')
    return video, audio, duration


def compatible(ext, v, a):
    video_ok = (v['codec_name'] == 'h264' and v.get('pix_fmt') in ('yuv420p', 'yuvj420p') or
                v['codec_name'] == 'hevc' and v.get('codec_tag_string') == 'hvc1')
    return ext in ('mp4', 'mov') and video_ok and (not a or a['codec_name'] in ('aac', 'mp3', 'alac'))


def convert(src, dst, info):
    v, a, duration = info
    # Límite del flujo de Studio de 300 MiB por variante. Reservamos margen para el audio y el contenedor.
    budget = min(8000, int(0.90 * MAX_COPY * 8 / 1000 / (duration + 2)) - (128 if a else 0))
    if budget < 120:
        raise ValueError('La duración exige subida multipart')
    w, h = (1920, 1080) if v['width'] >= v['height'] else (1080, 1920)
    # autorotate aplica la matriz de giro antes del filtro.
    if any(abs(s.get('rotation', 0)) % 180 == 90 for s in v.get('side_data_list', [])):
        w, h = h, w
    scale = f"scale='min(iw,{w})':'min(ih,{h})':force_original_aspect_ratio=decrease:force_divisible_by=2"
    audio = ['-an'] if not a else ['-map', f"0:{a['index']}", '-c:a', 'aac', '-ac', '2', '-b:a', '128k']
    subprocess.run(['ffmpeg', '-nostdin', '-xerror', *MEDIA_OPTIONS, '-i', str(src),
                    '-map', f"0:{v['index']}", '-map_metadata', '-1', '-map_chapters', '-1',
                    '-vf', scale, '-fpsmax', '30', '-c:v', 'libx264', '-preset', 'veryfast',
                    '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level:v', '4.1', '-crf', '20',
                    '-maxrate', f'{budget}k', '-bufsize', f'{2*budget}k', *audio,
                    '-movflags', '+faststart', str(dst)], timeout=1500, check=True)


def validate(dst, source):
    v, a, seconds = get_info(dst)
    _, original_audio, duration = source
    if (v['codec_name'] != 'h264' or v.get('pix_fmt') != 'yuv420p' or
            bool(a) != bool(original_audio) or (a and a['codec_name'] != 'aac') or
            abs(duration - seconds) > max(0.5, 0.001 * duration)):
        raise ValueError('La variante no coincide con la fuente')
    subprocess.run(['ffmpeg', '-nostdin', '-xerror', *MEDIA_OPTIONS, '-i', str(dst),
                    '-map', '0:v:0', '-map', '0:a:0?', '-f', 'null', '-'], timeout=720, check=True)


def fetch_file(url, dst, size, sha=None):
    if not 0 < size <= MAX_SOURCE:
        raise ValueError('Tamaño fuera de límite')
    digest = hashlib.sha256()
    with request(url) as r, dst.open('xb') as f:
        if r.status != 200 or int(r.headers['Content-Length']) != size:
            raise ValueError('Tamaño inesperado en Stock')
        while chunk := r.read(1024 ** 2):
            f.write(chunk)
            digest.update(chunk)
    if dst.stat().st_size != size or (sha and digest.hexdigest() != sha):
        raise ValueError('Fichero incompleto o sustituido')


def inspect(item, directory):
    key, ext = item['id'], item['ext']
    src, dst = directory / ('asset.' + ext), directory / 'asset-h264.mp4'
    fetch_file(PUBLIC + f"{key}/asset.{ext}?v={item['size']}", src, item['size'], item.get('contentHash'))
    info = get_info(src)
    if compatible(ext, *info[:2]):
        return {'result': 'original'}
    with_url = PUBLIC + key + '/asset-h264.mp4'
    existing = request(with_url, 'HEAD', missing=True)
    if existing is not None:
        with existing:
            size = int(existing.headers['Content-Length'])
        fetch_file(with_url, dst, size)
    else:
        convert(src, dst, info)
        if dst.stat().st_size > MAX_COPY:
            raise ValueError('La variante supera 300 MiB')
    validate(dst, info)
    with dst.open('rb') as f:
        result = {'result': 'existing' if existing is not None else 'new', 'bytes': dst.stat().st_size,
                  'md5': hashlib.file_digest(f, 'md5').hexdigest()}
    if existing is None:
        shutil.move(dst, OUT / (key + '.mp4'))
    return result


def read_map(name, origin=False):
    r = r2(name) if origin else request(PUBLIC + name, missing=True)
    if r is None:
        if name == CHECKED:
            return {}
        raise RuntimeError('No se pudo leer el manifiesto activo')
    with r:
        doc = json.load(r)
    if doc.get('version') != 1 or not isinstance(doc.get('items'), dict):
        raise ValueError('Índice de compatibilidad inválido')
    return doc['items']


def todo(items, checked, now, only=None):
    if only:
        if only not in items:
            raise ValueError('El identificador no corresponde a un vídeo de Stock')
        return [items[only]]
    pending = []
    for key, item in items.items():
        prev = checked.get(key, {})
        if prev.get('fingerprint') != fingerprint(item) or prev.get('retry', math.inf) <= now:
            pending.append(item)
    return sorted(pending, key=lambda it: it.get('createdAt', ''), reverse=True)


def prepare(only):
    OUT.mkdir(exist_ok=True)
    start = time.monotonic()
    work = todo(index(), read_map(CHECKED), time.time(), only)
    batch = {}
    print(f'{len(work)} pendientes', flush=True)
    for item in work[:10]:
        key = item['id']
        try:
            with tempfile.TemporaryDirectory() as tmp:
                change = inspect(item, Path(tmp))
        except Exception as exc:
            print(f'{key}: {type(exc).__name__} {str(exc)[:155]}', flush=True)
            change = {'result': 'retry'}
        batch[key] = dict(change, fingerprint=fingerprint(item))
        print(key, change['result'], flush=True)
        if time.monotonic() - start > 540 or sum(c['result'] == 'new' for c in batch.values()) >= 3:
            break
    (OUT / 'plan.json').write_text(json.dumps(batch))
    if os.getenv('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as f:
            print('changes=' + ('yes' if batch else 'no'), file=f)


PUBLISHER = 'https://admira-studio-stock-ios.csilvasantin.workers.dev/'
PART = 32 * 1024 ** 2


def identity():
    url = os.environ['ACTIONS_ID_TOKEN_REQUEST_URL'] + '&audience=urn%3Aadmira-studio%3Astock-ios'
    with request(url, headers={'Authorization': 'Bearer ' + os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']}) as r:
        return json.load(r)['value']


def r2(name, data=None, video=False, query=None):
    if video:
        if not re.fullmatch(r'[A-Za-z0-9_-]{1,100}/asset-h264\.mp4', name):
            raise ValueError('Ruta de publicación inválida')
    elif name not in (MANIFEST, CHECKED):
        raise ValueError('Ruta de índice inválida')
    path = name + ('?' + urllib.parse.urlencode(query) if query else '')
    headers = {'Authorization': 'Bearer ' + identity(), 'Content-Type': 'video/mp4' if video else 'application/json'}
    return request(PUBLISHER + path, 'GET' if data is None else 'PUT', data, headers, missing=data is None)


def upload(path, file, item):
    args = {'ext': item['ext'], 'size': item['size']}
    if file.stat().st_size <= PART:
        with r2(path, file.read_bytes(), True, args):
            return
    with r2(path, b'', True, {**args, 'action': 'begin'}) as res:
        uid = json.load(res)['upload']
    parts = []
    try:
        with file.open('rb') as f:
            while data := f.read(PART):
                q = {'action': 'part', 'upload': uid, 'n': len(parts) + 1}
                with r2(path, data, True, q) as res:
                    parts.append(json.load(res))
        with r2(path, json.dumps(parts).encode(), True, {'action':'finish', 'upload':uid}):
            pass
    except Exception:
        with r2(path, b'', True, {'action':'abort', 'upload':uid}):
            pass
        raise


def save_map(name, data):
    blob = json.dumps({'version': 1, 'items': data}, separators=(',', ':')).encode()
    with r2(name, blob) as r:
        if not 200 <= r.status < 300:
            raise ValueError('Error al escribir índice')


def ensure_copy(key, record, item):
    path = key + '/asset-h264.mp4'
    obj = request(PUBLIC + path, 'HEAD', missing=True)
    if obj is None and record['result'] == 'new':
        file = OUT / (key + '.mp4')
        if file.is_symlink() or not 0 < file.stat().st_size == record['bytes'] <= MAX_COPY:
            raise ValueError('Copia de tamaño inválido')
        with file.open('rb') as f:
            if hashlib.file_digest(f, 'md5').hexdigest() != record['md5']:
                raise ValueError('La copia local ha cambiado')
        upload(path, file, item)
        obj = request(PUBLIC + path + '?v=' + str(record['bytes']), 'HEAD')
    if obj is None:
        raise ValueError('Variante ausente')
    with obj:
        etag = obj.headers.get('ETag', '').strip('"')
        if '-' in etag:
            # ETag de una subida por partes. Verificar el fichero entero.
            with request(PUBLIC + path + '?v=' + str(record['bytes'])) as res:
                digest = hashlib.md5()
                while chunk := res.read(1024 ** 2):
                    digest.update(chunk)
                etag = digest.hexdigest()
        if (int(obj.headers['Content-Length']) != record['bytes'] or
                etag != record['md5']):
            raise ValueError('La variante remota es distinta, se conserva')


def publish():
    batch = json.loads((OUT / 'plan.json').read_text())
    if not batch:
        return
    videos = index()
    copies, checked = read_map(MANIFEST, True), read_map(CHECKED, True)
    failed = []
    for key, rec in batch.items():
        item = videos.get(key)
        if not item or rec['fingerprint'] != fingerprint(item):
            print('Omitido por cambio de fuente', key)
            continue
        previous = checked.get(key, {})
        checked[key] = {'fingerprint': fingerprint(item)}
        try:
            if rec['result'] in ('new', 'existing'):
                if key in copies and (copies[key]['sourceBytes'] != item['size'] or
                                      previous.get('fingerprint', fingerprint(item)) != fingerprint(item)):
                    raise ValueError('Otra fuente ya tiene una variante bajo este nombre')
                ensure_copy(key, rec, item)
                copies[key] = {'ext': item['ext'], 'sourceBytes': item['size'], 'bytes': rec['bytes']}
            elif rec['result'] == 'original':
                copies.pop(key, None)
            else:
                raise ValueError('Revisar el paso de conversión')
        except Exception as exc:
            print(f'{key}: {type(exc).__name__} {str(exc)[:150]}', flush=True)
            checked[key]['retry'] = int(time.time()) + 6 * 3600
            failed.append(key)
    # Primero se anuncia la variante. Si falla el segundo PUT, se puede repetir sin duplicarla.
    save_map(MANIFEST, copies)
    save_map(CHECKED, checked)
    print(f'{len(batch)} examinados, {len(copies)} variantes disponibles, {len(failed)} para reintento')
    if failed:
        raise SystemExit(1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('stage', choices=['prepare', 'publish'])
    parser.add_argument('--id')
    args = parser.parse_args()
    if args.stage == 'prepare':
        prepare(args.id)
    else:
        publish()
