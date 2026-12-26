#!/usr/bin/env python3
"""Patch the existing Tube service without copying credentials or replacing local work.

Default: prepare/check only. --apply requires an idle service and makes a backup.
It does NOT restart the service. Unknown source anchors fail before any mutation.
"""
import argparse
import datetime
import pathlib
import shutil
import subprocess


def patch(source):
    if "require('./tube-clip.cjs')" in source:
        return source

    def replace(old, new, count=1):
        nonlocal source
        if source.count(old) != count:
            raise ValueError('Tube source changed; review anchor: ' + old[:75])
        source = source.replace(old, new)

    replace("const http = require('http');", "const {normalizeClip,clipArgs,verifyClipFile} = require('./tube-clip.cjs');\nconst http = require('http');")
    replace('function tubeStartJob(url, fmt) {', 'function tubeStartJob(url, fmt, clip = null) {\n  clip=normalizeClip(clip);')
    replace("const job = { id, fmt, status: 'running'", "const job = { id, fmt, clip, status: 'running'")
    replace('downloadSelector(url, fmt).then(startDownload)', "(clip ? Promise.resolve({selector:TUBE_VIDEO_FORMAT,clients:TUBE_YT_CLIENTS}) : downloadSelector(url, fmt)).then(startDownload)")
    replace("'--no-playlist', '--max-filesize', String(VIDEO_LIMIT), '--no-mtime',", "'--no-playlist', ...(clip ? [] : ['--max-filesize', String(VIDEO_LIMIT)]), '--no-mtime',")
    # Only the async job path uses this exact local variable layout.
    replace('const args = [...formatArgs, ...baseArgs, url];', 'const args = [...formatArgs, ...baseArgs, ...clipArgs(clip), url];', 2)
    replace("job.status = 'done'; job.size = size; job.title = title;", "try { job.clipDuration=verifyClipFile(outFile,clip); job.status = 'done'; job.size = size; job.title = title; } catch(error) { job.status='error';job.error=error.message;tubeCleanupFiles(id); }")
    replace("version: String(stdout).trim()", "version: String(stdout).trim(), capabilities:{clip:true}")
    # Reject clip data in legacy paths: it must never be silently discarded.
    replace("const fmt = (body.format === 'audio') ? 'audio' : 'video';", "let clip;try{clip=normalizeClip(body.clip);}catch{sendJson(res,400,{ok:false,error:'invalid-clip'});return;}\n      if(clip && requestPath!=='/tube/start'){sendJson(res,422,{ok:false,error:'use-clip-job-endpoint'});return;}\n      const fmt = (body.format === 'audio') ? 'audio' : 'video';", 3)
    replace("      conTelegramComprobado(res, url, host, () => {\n        const jobId = tubeStartJob(url, fmt);\n        sendJson(res, 202, { ok: true, jobId, state: 'running' });", "      if(clip && /(^|\\.)suno\\.com$/.test(host)){sendJson(res,422,{ok:false,error:'clip-source-unsupported'});return;}\n      conTelegramComprobado(res, url, host, () => {\n        const jobId = tubeStartJob(url, fmt, clip);\n        sendJson(res, 202, { ok: true, jobId, state: 'running', ...(clip?{clip}:{}) });", 2)
    replace("state: job.status, size: size || 0", "state: job.status, ...(job.clip?{clip:job.clip,clipDuration:job.clipDuration}:{}), size: size || 0")
    return source


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',type=pathlib.Path)
    parser.add_argument('--apply',action='store_true')
    args=parser.parse_args()
    source=args.file.read_text()
    output=patch(source)
    if not args.apply:
        print('Tube patch checked; no files changed.')
    else:
        # A restart loses in-memory jobs. Caller must also check queued/completed jobs.
        if subprocess.run(['pgrep','-x','yt-dlp|ffmpeg'],stdout=subprocess.DEVNULL).returncode==0:
            raise SystemExit('Download/render in progress; installation deferred.')
        stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
        backup=args.file.with_name(args.file.name+'.pre-clip-'+stamp)
        shutil.copy2(args.file,backup)
        shutil.copy2(pathlib.Path(__file__).with_name('tube-clip.cjs'),args.file.with_name('tube-clip.cjs'))
        args.file.write_text(output)
        print('Tube patch installed with backup:',backup.name,'; restart still pending.')
