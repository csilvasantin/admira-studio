#!/usr/bin/env python3
"""Loopback-only bridge for Creativo GOOD. Persistent, content-addressed jobs.
Only explicitly allowed Studio origins can pair, submit and retrieve media.
No provider API keys or paid network operations are used.
"""
import asyncio,hashlib,json,os,secrets,time,uuid,math,subprocess
from pathlib import Path
from aiohttp import web,ClientSession,ClientTimeout
import imageio_ffmpeg
from workflow import workflow,VERSION,MODEL,ENCODER,VAE,FPS,FRAMES,workflow_completo,VERSION2
import completo as C
ROOT=Path(os.environ['CREATIVO_GOOD_HOME']).resolve()
COMFY='http://127.0.0.1:8189'
PORT=int(os.environ.get('CREATIVO_GOOD_PORT','6385'))
ORIGINS={'https://admira.studio','https://www.admira.studio','http://127.0.0.1:6382','http://127.0.0.1:6384'}
TOKEN=secrets.token_urlsafe(32)
FF=imageio_ffmpeg.get_ffmpeg_exe()
JOBS=ROOT/'jobs';INPUT=ROOT/'input';OUTPUT=ROOT/'output'
for p in [JOBS,INPUT,OUTPUT]:p.mkdir(parents=True,exist_ok=True)
lock=asyncio.Lock();tasks=set()

def read_job(key):
 if len(key)!=64 or any(c not in 'abcdef0123456789' for c in key):raise web.HTTPNotFound()
 p=JOBS/key/'job.json'
 if not p.exists():raise web.HTTPNotFound()
 return json.loads(p.read_text())
def save_job(job,**fields):
 job.update(fields,updatedAt=time.time());p=JOBS/job['id']/'job.json';p.parent.mkdir(exist_ok=True)
 temp=p.with_suffix('.tmp');temp.write_text(json.dumps(job,indent=2));temp.replace(p)
 return job

def public(job):return {k:v for k,v in job.items() if k not in {'original','errorDetail'}}|{'elapsedSeconds':round(job.get('completedAt',time.time())-job['createdAt'],1),'remainingSeconds':job.get('samplingRemainingSeconds'),'tier':'GOOD','model':'Wan 2.1 VACE 1.3B','local':True}

@web.middleware
async def access(request,handler):
 if request.host not in {f'127.0.0.1:{PORT}',f'localhost:{PORT}'}:raise web.HTTPForbidden()
 origin=request.headers.get('Origin')
 if origin not in ORIGINS:raise web.HTTPForbidden(text='Studio origin required')
 headers={'Access-Control-Allow-Origin':origin,'Vary':'Origin','Cache-Control':'no-store','Access-Control-Allow-Private-Network':'true'}
 if request.method=='OPTIONS':
  response=web.Response(headers={'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type,X-Creativo-Good','Access-Control-Max-Age':'600'})
 else:
  if request.path!='/health' and not secrets.compare_digest(request.headers.get('X-Creativo-Good',''),TOKEN):raise web.HTTPForbidden()
  try:response=await handler(request)
  except web.HTTPException as e:response=e
 response.headers.update(headers);return response

async def health(request):
 ready=all((ROOT/'models'/folder/file).exists() for folder,file in [('diffusion_models',MODEL),('text_encoders',ENCODER),('vae',VAE)])
 try:
  async with ClientSession(timeout=ClientTimeout(total=3)) as s:
   async with s.get(COMFY+'/system_stats') as r:engine=r.status==200
 except Exception:engine=False
 return web.json_response({'ok':ready and engine,'token':TOKEN,'engine':VERSION,'limits':{'seconds':3,'height':480,'width':854},'message':'GOOD local · prueba de 3 segundos · 480p',
  'motivo':None if ready and engine else ('modelos' if not ready else 'motor'),
  'completo':{'engine':VERSION2,'maxSeconds':C.MAX_SEGUNDOS,'segPorTramo':seg_por_tramo(),'tramo':C.L,'solape':C.O,'fps':C.FPS,'ocupado':bool(tasks)}})

async def ffmpeg(*args):
 process=await asyncio.create_subprocess_exec(FF,'-hide_banner','-loglevel','error','-y',*map(str,args),stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.PIPE)
 _,err=await process.communicate()
 if process.returncode:raise RuntimeError('ffmpeg: '+err.decode()[-2000:])

async def prepare(job):
 p=JOBS/job['id'];original=p/'original.mp4'
 # Keep original aspect and every edge, use even pixels for H264 and VAE.
 import av
 with av.open(str(original)) as media:
  streams=media.streams.video
  if not streams:raise RuntimeError('No video stream')
  src=streams[0];w,h=src.width,src.height
  duration=float(src.duration*src.time_base) if src.duration else float(media.duration/av.time_base)
  if duration<3:raise RuntimeError('La prueba necesita al menos 3 segundos de vídeo.')
  audio=bool(media.streams.audio)
 if w*h>64000000:raise RuntimeError('Source too large')
 W,H=(864,480) if job['orientation']=='horizontal' else (480,864)
 factor=min(W/w,H/h);sw=max(2,round(w*factor/2)*2);sh=max(2,round(h*factor/2)*2)
 if sw==W and sh==H:raise RuntimeError('El vídeo ya tiene el formato solicitado.')
 left=(W-sw)//2;top=(H-sh)//2
 filename=job['id']+'.mp4'
 await ffmpeg('-i',original,'-an','-vf',f'scale={sw}:{sh},fps={FPS}','-frames:v',FRAMES,'-c:v','libx264','-crf','15','-pix_fmt','yuv420p',INPUT/filename)
 graph=workflow(filename,W,H,left,top,W-sw-left,H-sh-top,'good/'+job['id'])
 (p/'workflow.json').write_text(json.dumps(graph,indent=2))
 save_job(job,width=854 if W>H else 480,height=480 if W>H else 854,duration=3,sourceWidth=w,sourceHeight=h,sourceRect={'x':left,'y':top,'width':sw,'height':sh},audioOriginal=audio,modelWidth=W,modelHeight=H)
 return graph

async def finish(job,record):
 outputs=record.get('outputs',{});files=[]
 for output in outputs.values():
  for value in output.values():
   if isinstance(value,list):files.extend(x for x in value if isinstance(x,dict) and x.get('filename','').endswith('.mp4'))
 if not files:raise RuntimeError('Comfy did not return a video')
 item=files[-1];generated=(OUTPUT/item.get('subfolder','')/item['filename']).resolve()
 if not generated.is_relative_to(OUTPUT):raise RuntimeError('Invalid output path')
 save_job(job,state='muxing',phase='Conservando el original y su audio')
 # Compose the untouched moving source over generated frames, then trim exactly.
 p=JOBS/job['id'];rect=job['sourceRect'];W=job['modelWidth'];H=job['modelHeight'];fw=job['width'];fh=job['height'];cx=(W-fw)//2;cy=(H-fh)//2
 filt=f"[0:v]crop={fw}:{fh}:{cx}:{cy},setsar=1[bg];[1:v]scale={rect['width']}:{rect['height']},setsar=1[original];[bg][original]overlay={rect['x']-cx}:{rect['y']-cy}:shortest=1,fps=25,format=yuv420p[v]"
 await ffmpeg('-i',generated,'-i',p/'original.mp4','-filter_complex',filt,'-map','[v]','-map','1:a?','-t','3','-c:v','libx264','-crf','18','-c:a','copy','-movflags','+faststart',p/'result.mp4')
 save_job(job,state='complete',phase='Resultado listo',samplingRemainingSeconds=0,completedAt=time.time(),size=(p/'result.mp4').stat().st_size)

async def execute(job,resume=False):
 async with lock:
  try:
   async with ClientSession(timeout=ClientTimeout(total=30)) as s:
    if not resume:
     save_job(job,state='preparing',phase='Preparando 3 segundos del original')
     graph=await prepare(job)
     # Persist intent BEFORE POST. Unknown submissions are never automatically replayed.
     prompt_id=str(uuid.uuid5(uuid.NAMESPACE_URL,VERSION+job['id']))
     save_job(job,state='submitting',phase='Cargando GOOD',promptId=prompt_id)
     async with s.post(COMFY+'/prompt',json={'prompt':graph,'prompt_id':prompt_id,'client_id':'creativo-good'}) as r:
      data=await r.json()
      if r.status!=200:raise RuntimeError('Workflow rejected: '+json.dumps(data)[:2500])
     save_job(job,state='generating',phase='Generando los laterales con movimiento')
    async with s.ws_connect(COMFY+'/ws?clientId=creativo-good') as ws:
     while True:
      async with s.get(COMFY+'/history/'+job['promptId']) as r:record=(await r.json()).get(job['promptId'])
      if record:
       if record.get('status',{}).get('status_str')=='error':raise RuntimeError(json.dumps(record.get('status'))[:4000])
       if record.get('status',{}).get('completed'):
        (JOBS/job['id']/'comfy-history.json').write_text(json.dumps(record,indent=2));await finish(job,record);break
      if resume:
       async with s.get(COMFY+'/queue') as r:queue=await r.json()
       queued=any(x[1]==job['promptId'] for kind in ['queue_running','queue_pending'] for x in queue.get(kind,[]))
       if not queued:raise RuntimeError('La ejecución anterior se interrumpió. No se repetirá automáticamente.')
      try:
       msg=await asyncio.wait_for(ws.receive_json(),timeout=3)
       if msg.get('type')=='progress':
        value=msg['data'];now=time.time();first=job.get('samplingFirstStepAt',now);step=value.get('value',0);total=value.get('max',0);remaining=round((now-first)/(step-1)*(total-step)) if step>1 else None;save_job(job,step=step,steps=total,samplingFirstStepAt=first,samplingRemainingSeconds=remaining,phase='Generando los laterales con movimiento')
      except (asyncio.TimeoutError,TypeError,ValueError):pass
   # Release large weights after each job so the desktop recovers its memory.
   async with ClientSession() as s:
    await s.post(COMFY+'/free',json={'unload_models':True,'free_memory':True})
  except Exception as e:
   save_job(job,state='failed',phase='La prueba se ha detenido. El original está guardado.',errorDetail=str(e));print('GOOD failed:',job['id'],e,flush=True)

def schedule(job,resume=False):
 task=asyncio.create_task(execute(job,resume));tasks.add(task);task.add_done_callback(tasks.discard)

async def submit(request):
 orientation=request.query.get('orientation','horizontal')
 if orientation not in {'horizontal','vertical'}:raise web.HTTPBadRequest()
 blob=await request.read()
 if not blob:raise web.HTTPBadRequest()
 digest=hashlib.sha256(blob).hexdigest();key=hashlib.sha256((VERSION+digest+orientation+'0:3:480:20').encode()).hexdigest()
 try:job=read_job(key)
 except web.HTTPNotFound:
  if tasks:raise web.HTTPConflict(text='GOOD está ocupado. Espera a que termine la prueba actual.')
  p=JOBS/key;p.mkdir(exist_ok=True);(p/'original.mp4').write_bytes(blob)
  job={'id':key,'digest':digest,'orientation':orientation,'state':'queued','phase':'En cola','createdAt':time.time(),'engine':VERSION};save_job(job);schedule(job)
 return web.json_response(public(job))
async def status(request):return web.json_response(public(read_job(request.match_info['id'])))
async def result(request):
 job=read_job(request.match_info['id'])
 if job['state']!='complete':raise web.HTTPConflict()
 return web.FileResponse(JOBS/job['id']/'result.mp4',headers={'Content-Type':'video/mp4'})
async def startup(app):
 for path in JOBS.glob('*/job.json'):
  job=json.loads(path.read_text())
  if job.get('v')==2:
   if job['state'] in {'queued','preparing','generating','muxing'}:schedule2(job)
   continue
  if job['state'] in {'submitting','generating','muxing'} and job.get('promptId'):schedule(job,True)
  elif job['state'] in {'queued','preparing'}:save_job(job,state='failed',phase='Prueba interrumpida antes de generar. Original guardado.')
# ── Duración completa (v2) · Adaptador · Creativo vídeo GOOD (18-dic-2026) ─────────────────────
# Todo el vídeo en pasadas de 49 fotogramas a 16 fps que se solapan 9; cada pasada lleva como
# contexto fijo el final de la anterior. Fondo a ~480p escalado al formato pedido y el original
# encima a resolución nativa con fundido. Local y sin coste: si se cancela o se cae, lo generado se
# conserva y «resume» sigue desde el primer tramo que falte.
RENDIMIENTO=ROOT/'rendimiento.json';cancelar=set();MAX_SUBIDA=2_000_000_000
class Cancelado(Exception):pass
def seg_por_tramo():
 try:return float(json.loads(RENDIMIENTO.read_text())['segPorTramo'])
 except Exception:return float(C.SEG_POR_TRAMO)
def medir(segundos,modelo):
 norm=segundos*(864*480)/(modelo[0]*modelo[1]);valor=seg_por_tramo()*0.7+norm*0.3 if RENDIMIENTO.exists() else norm
 RENDIMIENTO.write_text(json.dumps({'segPorTramo':round(valor,1),'actualizado':time.time()}))
def ff(*args):
 r=subprocess.run([FF,'-hide_banner','-loglevel','error','-y',*map(str,args)],capture_output=True)
 if r.returncode:raise RuntimeError('ffmpeg: '+r.stderr.decode(errors='replace')[-2000:])
def medidas(path):
 # Medidas ya giradas (como las ve el navegador y como sale de FFmpeg), duración y audio.
 r=subprocess.run([FF,'-hide_banner','-loglevel','error','-i',str(path),'-frames:v','1','-f','image2pipe','-vcodec','png','-'],capture_output=True)
 if r.returncode or len(r.stdout)<24 or r.stdout[12:16]!=b'IHDR':raise RuntimeError('No se pudo leer el vídeo.')
 w=int.from_bytes(r.stdout[16:20],'big');h=int.from_bytes(r.stdout[20:24],'big')
 import av
 with av.open(str(path)) as media:
  if not media.streams.video:raise RuntimeError('No video stream')
  src=media.streams.video[0]
  dur=float(src.duration*src.time_base) if src.duration else (float(media.duration/av.time_base) if media.duration else 0.0)
  audio=bool(media.streams.audio)
 if dur<=0:raise RuntimeError('No se pudo leer la duración del vídeo.')
 return w,h,dur,audio
def contar(path):
 import av
 with av.open(str(path)) as media:return sum(1 for pk in media.demux(media.streams.video[0]) if pk.size)
def leer(path,inicio,cuantos,w,h):
 import numpy as np
 r=subprocess.run([FF,'-hide_banner','-loglevel','error','-ss',f'{max(0.0,(inicio-0.25)/C.FPS):.5f}','-i',str(path),'-frames:v',str(cuantos),'-vf',f'scale={w}:{h}','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True)
 if r.returncode:raise RuntimeError('ffmpeg: '+r.stderr.decode(errors='replace')[-2000:])
 n=len(r.stdout)//(w*h*3)
 if not n:raise RuntimeError('Tramo sin fotogramas')
 f=np.frombuffer(r.stdout[:n*w*h*3],np.uint8).reshape(n,h,w,3)
 return f if n>=cuantos else np.concatenate([f,np.repeat(f[-1:],cuantos-n,axis=0)])
def escribir(path,fotos,w,h,fps,sin_perdida=False):
 import numpy as np
 calidad=['-c:v','libx264','-qp','0','-pix_fmt','yuv444p'] if sin_perdida else ['-c:v','libx264','-crf','12','-pix_fmt','yuv420p']
 proc=subprocess.Popen([FF,'-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r',str(fps),'-i','-',*calidad,str(path)],stdin=subprocess.PIPE,stderr=subprocess.PIPE)
 try:
  for fr in fotos:proc.stdin.write(np.ascontiguousarray(fr,dtype=np.uint8).tobytes())
 finally:
  proc.stdin.close();err=proc.stderr.read();proc.wait()
 if proc.returncode:raise RuntimeError('ffmpeg: '+err.decode(errors='replace')[-2000:])
def preparar2(job):
 import numpy as np
 p=JOBS/job['id'];orig=p/'original.mp4'
 sw,sh,dur,audio=medidas(orig)
 if dur<1:raise RuntimeError('El vídeo necesita al menos 1 segundo.')
 if dur>C.MAX_SEGUNDOS:raise RuntimeError(f'Máximo {C.MAX_SEGUNDOS//60} minutos por vídeo.')
 geo=C.geometria(sw,sh,job['W'],job['H']);Wm,Hm=geo['modelo'];rx,ry,rw,rh=geo['original']
 ff('-i',orig,'-an','-vf',f'fps={C.FPS},scale={rw}:{rh}:flags=lanczos,setsar=1,pad={Wm}:{Hm}:{rx}:{ry}:color=0x808080','-c:v','libx264','-crf','8','-g',C.FPS,'-pix_fmt','yuv444p',p/'control.mp4')
 N=contar(p/'control.mp4');RX,RY,RW,RH=geo['final'];a=C.alfa_original(geo)
 r=subprocess.run([FF,'-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','gray','-s',f'{RW}x{RH}','-i','-','-frames:v','1',str(p/'alfa.png')],input=np.ascontiguousarray(a).tobytes(),capture_output=True)
 if r.returncode:raise RuntimeError('ffmpeg: '+r.stderr.decode(errors='replace')[-2000:])
 save_job(job,geo=geo,N=N,inicios=C.tramos(N),duration=round(dur,3),audioOriginal=audio,sourceWidth=sw,sourceHeight=sh,hechos=[],relleno=geo['relleno'],estimate=C.estimacion(N,geo['modelo'],seg_por_tramo()))
def preparar_tramo(job,k):
 import numpy as np
 p=JOBS/job['id'];geo=job['geo'];Wm,Hm=geo['modelo']
 orig=leer(p/'control.mp4',job['inicios'][k],C.L,Wm,Hm)
 prev=leer(p/f'tramo-{k-1}.mp4',0,C.L,Wm,Hm) if k>0 else None
 ctrl,masc=C.control(k,prev,orig,geo)
 escribir(INPUT/f"{job['id']}-{k}-c.mp4",ctrl,Wm,Hm,C.FPS,True)
 escribir(INPUT/f"{job['id']}-{k}-m.mp4",np.repeat(np.round(masc*255).astype(np.uint8)[...,None],3,axis=-1),Wm,Hm,C.FPS,True)
def componer2(job):
 p=JOBS/job['id'];geo=job['geo'];Wm,Hm=geo['modelo'];cx,cy,wc,hc=geo['ventana'];W,H=geo['formato'];RX,RY,RW,RH=geo['final']
 escribir(p/'fondo.mp4',C.coser((leer(p/f'tramo-{k}.mp4',0,C.L,Wm,Hm) for k in range(len(job['inicios']))),job['N']),Wm,Hm,C.FPS)
 filt=(f"[0:v]crop={wc}:{hc}:{cx}:{cy},scale={W}:{H}:flags=lanczos+accurate_rnd,tpad=stop_mode=clone:stop_duration=1,fps=25,setsar=1[bg];"
       f"[1:v]fps=25,scale={RW}:{RH}:flags=lanczos+accurate_rnd,setsar=1,format=rgba[fgc];[2:v]scale={RW}:{RH},format=gray[m];[fgc][m]alphamerge=shortest=1[fg];"
       f"[bg][fg]overlay={RX}:{RY}:shortest=1:format=auto,format=yuv420p[v]")
 ff('-i',p/'fondo.mp4','-i',p/'original.mp4','-loop','1','-framerate','25','-i',p/'alfa.png','-filter_complex',filt,'-map','[v]','-map','1:a?','-t',job['duration'],'-c:v','libx264','-preset','medium','-crf','18','-c:a','aac','-b:a','192k','-movflags','+faststart',p/'result.mp4')
 for x in list(p.glob('tramo-*.mp4'))+[p/'control.mp4',p/'fondo.mp4']:x.unlink(missing_ok=True)
def public2(job):
 n=len(job.get('inicios') or []);hechos=len(job.get('hechos') or [])
 quedan=job.get('samplingRemainingSeconds')
 if job['state'] in {'queued','preparing','generating'} and job.get('geo'):
  Wm,Hm=job['geo']['modelo'];por=seg_por_tramo()*(Wm*Hm)/(864*480);actual=quedan if quedan is not None else por
  quedan=round(actual+max(0,n-hechos-1)*por)
 out={k:job.get(k) for k in ['id','state','phase','createdAt','updatedAt','completedAt','duration','relleno','estimate','step','steps','size','engine']}
 return out|{'v':2,'width':job['W'],'height':job['H'],'tramo':min(n,hechos+1) if n else 0,'tramos':n,'remainingSeconds':quedan,'elapsedSeconds':round(job.get('completedAt',time.time())-job['createdAt'],1),'tier':'GOOD','model':'Wan 2.1 VACE 1.3B','local':True}
async def comprobar(job):
 if job['id'] in cancelar:raise Cancelado()
async def tramo2(s,job,k):
 """Una pasada. Devuelve True si se envió ahora (su tiempo sirve para la estimación)."""
 n=len(job['inicios']);record=None;nuevo=False;pid=(job.get('pids') or {}).get(str(k))
 if pid:
  async with s.get(COMFY+'/history/'+pid) as r:record=(await r.json()).get(pid)
  if not record:
   async with s.get(COMFY+'/queue') as r:queue=await r.json()
   if not any(x[1]==pid for kind in ['queue_running','queue_pending'] for x in queue.get(kind,[])):pid=None
 if not pid:
  save_job(job,state='generating',phase=f'Tramo {k+1} de {n} · preparando',step=0,steps=20,samplingRemainingSeconds=None,samplingFirstStepAt=None)
  await asyncio.to_thread(preparar_tramo,job,k)
  graph=workflow_completo(f"{job['id']}-{k}-c.mp4",f"{job['id']}-{k}-m.mp4",job['geo']['modelo'][0],job['geo']['modelo'][1],f"good2/{job['id']}/t{k}",job.get('ambiente',''))
  pid=str(uuid.uuid4());job.setdefault('pids',{})[str(k)]=pid;nuevo=True
  save_job(job,phase=f'Tramo {k+1} de {n} · cargando GOOD')
  async with s.post(COMFY+'/prompt',json={'prompt':graph,'prompt_id':pid,'client_id':'creativo-good-2'}) as r:
   data=await r.json()
   if r.status!=200:raise RuntimeError('Workflow rejected: '+json.dumps(data)[:2500])
 async with s.ws_connect(COMFY+'/ws?clientId=creativo-good-2') as ws:
  while not (record and record.get('status',{}).get('completed')):
   if job['id'] in cancelar:
    async with s.post(COMFY+'/interrupt',json={'prompt_id':pid}) as r:pass
    async with s.post(COMFY+'/queue',json={'delete':[pid]}) as r:pass
    raise Cancelado()
   async with s.get(COMFY+'/history/'+pid) as r:record=(await r.json()).get(pid)
   if record and record.get('status',{}).get('status_str')=='error':raise RuntimeError(json.dumps(record.get('status'))[:4000])
   if record and record.get('status',{}).get('completed'):break
   try:
    msg=await asyncio.wait_for(ws.receive_json(),timeout=3)
    if msg.get('type')=='progress':
     value=msg['data'];now=time.time();first=job.get('samplingFirstStepAt') or now;step=value.get('value',0);total=value.get('max',0)
     remaining=round((now-first)/(step-1)*(total-step)) if step>1 else None
     save_job(job,step=step,steps=total,samplingFirstStepAt=first,samplingRemainingSeconds=remaining,phase=f'Tramo {k+1} de {n} · generando el fondo con movimiento')
   except (asyncio.TimeoutError,TypeError,ValueError):pass
 files=[x for out in record.get('outputs',{}).values() for v in out.values() if isinstance(v,list) for x in v if isinstance(x,dict) and x.get('filename','').endswith('.mp4')]
 if not files:raise RuntimeError('Comfy did not return a video')
 generated=(OUTPUT/files[-1].get('subfolder','')/files[-1]['filename']).resolve()
 if not generated.is_relative_to(OUTPUT):raise RuntimeError('Invalid output path')
 generated.replace(JOBS/job['id']/f'tramo-{k}.mp4')
 for x in INPUT.glob(f"{job['id']}-{k}-*.mp4"):x.unlink(missing_ok=True)
 return nuevo
async def ejecutar2(job):
 async with lock:
  try:
   cancelar.discard(job['id'])
   if not job.get('geo'):
    save_job(job,state='preparing',phase='Preparando el original')
    await asyncio.to_thread(preparar2,job)
   n=len(job['inicios'])
   async with ClientSession(timeout=ClientTimeout(total=60)) as s:
    for k in range(n):
     if k in job['hechos']:continue
     await comprobar(job);t0=time.time()
     if await tramo2(s,job,k):medir(time.time()-t0,job['geo']['modelo'])
     job['hechos'].append(k);save_job(job,hechos=job['hechos'],samplingRemainingSeconds=None,samplingFirstStepAt=None)
   await comprobar(job)
   save_job(job,state='muxing',phase='Cosiendo los tramos y poniendo el original encima')
   await asyncio.to_thread(componer2,job)
   save_job(job,state='complete',phase='Resultado listo',samplingRemainingSeconds=0,completedAt=time.time(),size=(JOBS/job['id']/'result.mp4').stat().st_size)
  except Cancelado:
   save_job(job,state='cancelled',phase='Cancelado. Los tramos hechos se conservan: «Seguir» continúa desde ahí.')
  except Exception as e:
   save_job(job,state='failed',phase='Se ha detenido. Los tramos hechos se conservan: «Seguir» continúa desde ahí.',errorDetail=str(e));print('GOOD v2 failed:',job['id'],e,flush=True)
  finally:
   cancelar.discard(job['id'])
   for x in INPUT.glob(f"{job['id']}-*.mp4"):x.unlink(missing_ok=True)
   try:
    async with ClientSession(timeout=ClientTimeout(total=30)) as s:
     async with s.post(COMFY+'/free',json={'unload_models':True,'free_memory':True}) as r:pass
   except Exception:pass
def schedule2(job):
 task=asyncio.create_task(ejecutar2(job));tasks.add(task);task.add_done_callback(tasks.discard)
def read_job2(key):
 job=read_job(key)
 if job.get('v')!=2:raise web.HTTPNotFound()
 return job
async def submit2(request):
 try:W=int(request.query.get('w','0'));H=int(request.query.get('h','0'))
 except ValueError:raise web.HTTPBadRequest(text='w y h deben ser números')
 if not (64<=W<=4096 and 64<=H<=4096 and 0.25<=W/H<=4):raise web.HTTPBadRequest(text='Formato no admitido')
 ambiente=' '.join(request.query.get('ambiente','').split())[:300]
 temp=JOBS/f'.subida-{uuid.uuid4().hex}';h=hashlib.sha256();total=0
 try:
  with open(temp,'wb') as out:
   async for data in request.content.iter_chunked(1<<20):
    total+=len(data)
    if total>MAX_SUBIDA:raise web.HTTPRequestEntityTooLarge(max_size=MAX_SUBIDA,actual_size=total)
    h.update(data);out.write(data)
  if not total:raise web.HTTPBadRequest()
  digest=h.hexdigest();key=hashlib.sha256((VERSION2+digest+f'{W}x{H}'+ambiente+f'{C.L}:{C.O}:20').encode()).hexdigest()
  try:job=read_job2(key)
  except web.HTTPNotFound:
   if tasks:raise web.HTTPConflict(text='GOOD está ocupado. Espera a que termine el trabajo actual.')
   p=JOBS/key;p.mkdir(exist_ok=True);temp.replace(p/'original.mp4')
   job={'id':key,'v':2,'digest':digest,'W':W,'H':H,'ambiente':ambiente,'state':'queued','phase':'En cola','createdAt':time.time(),'engine':VERSION2};save_job(job);schedule2(job)
 finally:temp.unlink(missing_ok=True)
 return web.json_response(public2(job))
async def status2(request):return web.json_response(public2(read_job2(request.match_info['id'])))
async def result2(request):
 job=read_job2(request.match_info['id'])
 if job['state']!='complete':raise web.HTTPConflict()
 return web.FileResponse(JOBS/job['id']/'result.mp4',headers={'Content-Type':'video/mp4'})
async def cancel2(request):
 job=read_job2(request.match_info['id'])
 if job['state'] in {'queued','preparing','generating','muxing'}:cancelar.add(job['id'])
 return web.json_response(public2(job))
async def resume2(request):
 job=read_job2(request.match_info['id'])
 if job['state'] in {'failed','cancelled'}:
  if tasks:raise web.HTTPConflict(text='GOOD está ocupado. Espera a que termine el trabajo actual.')
  save_job(job,state='queued',phase='En cola · sigue desde el primer tramo que falta',errorDetail=None);schedule2(job)
 return web.json_response(public2(job))
app=web.Application(middlewares=[access],client_max_size=100000000)
app.router.add_get('/health',health);app.router.add_post('/jobs',submit);app.router.add_get('/jobs/{id}',status);app.router.add_get('/jobs/{id}/result',result);app.router.add_post('/v2/jobs',submit2);app.router.add_get('/v2/jobs/{id}',status2);app.router.add_get('/v2/jobs/{id}/result',result2);app.router.add_post('/v2/jobs/{id}/cancel',cancel2);app.router.add_post('/v2/jobs/{id}/resume',resume2)
app.router.add_route('OPTIONS','/{path:.*}',lambda r:web.Response())
app.on_startup.append(startup)
if __name__=='__main__':web.run_app(app,host='127.0.0.1',port=PORT,access_log=None)
