import {cleanCaptions} from '../assets/import-captions.mjs';
import {normalizeClip} from '../assets/import-clip.mjs';
/* /stock-publish — el Adaptador guarda sus exportaciones en el Stock.
 *
 * Es el MISMO mecanismo con el que hoy se suben vídeos locales al Stock desde
 * admira.studio (app.js → publishToStock → POST api.admira.store/stock/publish, con el
 * fichero en base64 dentro del JSON). Solo cambia por dónde sale: desde el propio
 * dominio. El Worker del Stock solo abre CORS a www.admira.studio, así que desde un
 * preview (*.pixeria.pages.dev) la llamada directa no se podía ni probar; por aquí
 * es igual en preview y en producción.
 *
 * Dos formas de llevar el MP4, exactamente una por petición:
 * · `base64` dentro del JSON, para ficheros pequeños (lo de siempre).
 * · `r2Staged`: el MP4 ya subió crudo y por partes a uploads/ del Stock con /stock-upload/*
 *   (functions/stock-upload/[accion].js) y aquí solo viajan los metadatos. Así sube el
 *   Adaptador todo lo que pasa de 8 MB: un MP4 de ~70 MB en base64 eran ~97 MB de JSON que
 *   esta función parseaba y volvía a serializar, y el isolate pasaba de 128 MB (503 «Worker
 *   exceeded resource limits», 8-oct-2026).
 *
 * No abre nada nuevo: el endpoint de arriba ya es público. Aun así solo reenvía lo que
 * producen el Adaptador, su caja 2 y el Stock de admira.studio (ficheros locales e importaciones,
 * desde el 9-oct-2026): vídeo, audio o imagen con su mime, de los motores de _stock-proxy.js, y
 * ningún campo que el Worker trate como privilegiado (externalId, catalogo…).
 */
import {MOTORES, STAGED_KEY, tipoMimeOk, stockBase, cabeceras, error, respuesta} from './_stock-proxy.js';
import {onRequest as distribute} from './stock-playlists.js';
import {sessionInfo,createApiToken} from './_auth.js';
import {validateComposition} from '../assets/content-composition.mjs';

const MAX_BODY = 95 * 1024 * 1024; // el borde corta en 100 MB
const CAMPOS = ['type', 'motor', 'prompt', 'title', 'comment', 'tags', 'costEst', 'mime', 'externalRef', 'validacion', 'quality', 'dimensions'];

export function onRequestPost(context) {
  const job=publish(context);
  context.waitUntil?.(job.then(()=>{},()=>{}));
  return job;
}
async function publish({ request, env }) {
  if (+request.headers.get('content-length') > MAX_BODY) return error(413, 'too-big');
  let body;
  try { body = await request.json(); } catch { return error(400, 'bad-json'); }
  // Tipo, mime y motor admitidos (_stock-proxy.js) y exactamente una fuente.
  const conBase64 = typeof body?.base64 === 'string' && body.base64 !== '';
  const conStaged = typeof body?.r2Staged === 'string' && STAGED_KEY.test(body.r2Staged);
  if (!body || !MOTORES.includes(body.motor) || !tipoMimeOk(body.type, body.mime) || conBase64 === conStaged) {
    return error(400, 'solo-adaptaciones');
  }
  const delivery=body.delivery;
  if(delivery!==undefined){
    if(request.headers.get('Origin')!==new URL(request.url).origin)return error(403,'invalid-origin');
    if(!await sessionInfo(request,env))return error(401,'session-required');
    if(!delivery?.selection?.device||![0,1,2].includes(delivery.priority)||!/^([a-f0-9]{8}-)([a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(delivery.event||''))return error(400,'invalid_delivery');
  }
  const limpio = {};
  if(body.captions!=null){
    if(body.motor!=='yt-dlp'||body.type!=='video')return error(400,'invalid-captions');
    try{limpio.captions=cleanCaptions(body.captions);}catch{return error(400,'invalid-captions');}
  }
  try { const clip=normalizeClip(body.clip); if(clip){if(body.motor!=='yt-dlp'||!['video','audio'].includes(body.type))return error(400,'invalid-clip');limpio.clip=clip;} } catch { return error(400,'invalid-clip'); }
  for (const k of CAMPOS) if (body[k] != null) limpio[k] = body[k];
  if (body.searchContext?.version === 1 && ['yt-dlp','local'].includes(body.motor)) {
    limpio.searchContext = {version:1,description:typeof body.searchContext.description==='string' ? body.searchContext.description.slice(0,4000) : ''};
    limpio.analysisFrames = (Array.isArray(body.analysisFrames) ? body.analysisFrames : []).slice(0,3)
      .filter(v=>typeof v==='string' && v.length<280000 && /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v));
  }
  let compositionToken=null;
  if(body.composition!=null){
    try{limpio.composition=validateComposition(body.composition,{type:body.type,width:body.validacion?.ancho||body.dimensions?.width,height:body.validacion?.alto||body.dimensions?.height});}catch{return error(400,'invalid-composition');}
    const origin=request.headers.get('Origin');if(origin&&origin!==new URL(request.url).origin)return error(403,'invalid-origin');
    const session=await sessionInfo(request,env);if(!session)return error(401,'session-required');
    compositionToken=await createApiToken(env,session.email);
  }
  if (conBase64) limpio.base64 = body.base64; else limpio.r2Staged = body.r2Staged;
  // Miniatura generada en el navegador (assets/poster-frame.mjs): el vídeo llega al Stock con imagen.
  if (typeof body.poster === 'string' && /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(body.poster) && body.poster.length < 400 * 1024) limpio.poster = body.poster;
  // Miniatura por URL (p. ej. la de YouTube en las importaciones del Stock): solo https y corta.
  if (typeof body.thumbnail === 'string' && /^https:\/\/[^\s"'<>]+$/.test(body.thumbnail) && body.thumbnail.length <= 500) limpio.thumbnail = body.thumbnail;
  let r;
  try {
    r = await fetch(`${stockBase(env)}/stock/publish`, {
      method: 'POST',
      // The canonical proxy Origin also works on previews and follows Studio's generated domain.
      headers: cabeceras({'Content-Type': 'application/json',...(compositionToken?{Authorization:'Bearer '+compositionToken.token}: {})}),
      body: JSON.stringify(limpio),
    });
  } catch (e) {
    return error(502, 'stock-unreachable');
  }
  if(!delivery || !r.ok)return respuesta(r);
  const saved=await r.json();
  if(saved.ok&&saved.id){
    const headers={'Content-Type':'application/json',Origin:new URL(request.url).origin};
    for(const name of ['Cookie','Authorization'])if(request.headers.has(name))headers[name]=request.headers.get(name);
    const payload={selection:delivery.selection,stockIds:[saved.id],priority:delivery.priority,event:delivery.event};
    try{
      const response=await distribute({request:new Request(new URL('/stock-playlists',request.url),{method:'POST',headers,body:JSON.stringify(payload)}),env});
      saved.delivery=await response.json();
    }catch{saved.delivery={ok:false,error:'distribution_unavailable'};}
  }
  return Response.json(saved,{status:r.status,headers:{'Cache-Control':'no-store'}});
}
