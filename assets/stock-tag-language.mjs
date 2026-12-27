const es = document.documentElement.lang !== 'en';
const lang = es ? 'es' : 'en';
const norm = value => String(value).replace(/^#+/, '').toLowerCase().trim();
const pairs = new Map();
// Encargo #8078 (Carlos, 2-dic-2026): #AdmiraMediaPlayer salía como «#admirador» y no llegaba a la playlist
// del Admira Media Player de Win95. Las etiquetas que empiezan por admira y las marcas no se traducen nunca,
// aunque el traductor (o una fila vieja de stock_tag_labels) diga otra cosa. «Mucho cuidado con el traductor.»
const MARCA=/^(?:subtitles|subtitulos|admira[\w-]*|admirita[\w-]*|streamdeck|corsair|iphone[\w-]*|elgato|windowsmediaplayer|winamp|yokup|xpaceos|pixeria[\w-]*|tecla\d|ventilador\d{0,2})$/i;
for (let i=0;i<=2;i++) remember({es:'prioridad'+i,en:'priority'+i});

function remember(p) {
  for (const alias of [p.es,p.en,p.raw]) if (alias && !(MARCA.test(norm(alias)) && p.es!==p.en)) pairs.set(norm(alias),p);
}
for (const [spanish,english] of Object.entries({musica:'music',vertical:'portrait',horizontal:'landscape',bueno:'good',largo:'long','sin-subtitulos':'no-subtitles','formato-original':'original-format',video:'video',imagen:'image',sonido:'sound',audio:'audio',idea:'idea',titulo:'title',tutorial:'tutorial',demo:'demo',tecnologia:'technology',deporte:'sport',noticias:'news',historia:'history',viajes:'travel',animacion:'animation',cancion:'song',concierto:'concert'})) remember({es:spanish,en:english});
pairs.set('música',pairs.get('musica'));
// Marcas y etiquetas de control (Carlos, 24-nov-2026): no se traducen. El traductor automático
// convertía #streamdeck en «#streaming» en la vista en español y la etiqueta parecía no estar.
// Destinos y teclas del iPhone Duo (Carlos, 24-nov-2026): #iphoneDuo enruta a la pantalla iphone-duo; el traductor
// la pintaba como «#el-iphone» y parecía que no se había añadido.
// Ventiladores (1-dic-2026): #AdmiraMediaPlayer, #AdmiraNeXT01…05 y #ventilador/#ventilador1…7 enrutan contenido; no se traducen.
for (const brand of ['streamdeck','corsair','iphone','elgato','iphoneduo','iphone-duo',...Array.from({length:10},(_,n)=>'tecla'+n),
  'admiramediaplayer','windowsmediaplayer',...Array.from({length:5},(_,n)=>'admiranext0'+(n+1)),'ventilador',...Array.from({length:7},(_,n)=>'ventilador'+(n+1))]) remember({es:brand,en:brand});
// Orientation is stored and displayed in both languages. Search accepts either spelling.
const orientationTag = tag => /^(vertical|portrait|horizontal|landscape|subtitles|subtitulos)$/.test(norm(tag));
export const label = tag => orientationTag(tag) ? norm(tag) : invariant(norm(tag)) ? tag : (pairs.get(norm(tag))?.[lang] || tag);
export const identity = tag => orientationTag(tag) ? norm(tag) : pairs.get(norm(tag))?.es || norm(tag);
export function aliases(tags){
  return (tags||[]).flatMap(t=>{const p=pairs.get(norm(t));return p?[norm(t),p.es,p.en]:[norm(t)];});
}
export function unique(tags) {
  const seen=new Set();
  return (Array.isArray(tags)?tags:[]).filter(t=>{const key=identity(t); if(seen.has(key))return false; seen.add(key); return true;});
}
const waiting=new Set(), attempted=new Set();
let timer;
// prefijo:valor (campaign:tecla1, pantalla:x) es una etiqueta de control: no se traduce.
export function invariant(tag){return MARCA.test(tag) || !/\p{L}/u.test(tag) || /^(?:https?:|@|[a-f\d]{12,}$)/i.test(tag) || /^[a-z][\w-]*:[^/]/i.test(tag);}
async function resolve(tags, source) {
  const res=await fetch('/api/stock-tag-labels',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tags,source})});
  if(!res.ok) throw Error(es?'Traducción no disponible':'Translation unavailable');
  const {pairs:rows}=await res.json();
  rows.forEach(remember);
  if(tags.some(t=>!pairs.has(norm(t)))) throw Error(es?'Falta la traducción':'Missing translation');
}
async function flush(){
  const batch=Array.from(waiting).slice(0,12);
  batch.forEach(t=>waiting.delete(t));
  try {await resolve(batch,'auto'); document.dispatchEvent(new Event('stock:tag-labels'));} catch {}
  timer=waiting.size?setTimeout(flush,200):null;
}
export function visible(tags){
  for(const raw of tags||[]) {
    const t=norm(raw);
    if(!pairs.has(t)&&!attempted.has(t)&&!invariant(t)&&t.length<=120){attempted.add(t);waiting.add(t);}
  }
  if(waiting.size&&!timer) timer=setTimeout(flush,100);
  // Omit retired labels from older cards without rewriting their stored metadata.
  return unique(tags).filter(t=>!/^(?:sin-subt[ií]tulos|no-subtitles)$/.test(norm(t)));
}
export async function prepare(tags){
  const unknown=Array.from(new Set(tags.map(norm))).filter(t=>!pairs.has(t)&&!invariant(t));
  for(let i=0;i<unknown.length;i+=12) await resolve(unknown.slice(i,i+12),lang);
}
export function askTags(multiple=true){
  const dialog=document.createElement('dialog');
  dialog.style.cssText='background:#07140d;color:#e0f7e5;border:1px solid #287343;padding:20px;max-width:90vw';
  dialog.innerHTML='<form method="dialog"><label>'+ (es?'Añadir etiquetas':'Add tags')+'<span style="display:flex;align-items:center;gap:.4em;margin:10px 0"><b aria-hidden="true">#</b><input required autofocus maxlength="240" autocomplete="off"></span></label><small>'+(multiple?(es?'Separa las etiquetas con comas':'Separate tags with commas'):'')+'</small><div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button type="button">'+(es?'Cancelar':'Cancel')+'</button><button value="save">'+(es?'Añadir':'Add')+'</button></div></form>';
  document.body.append(dialog);
  const input=dialog.querySelector('input');
  dialog.querySelector('button').onclick=()=>dialog.close();
  return new Promise(done=>{dialog.onclose=()=>{const result=dialog.returnValue==='save'?input.value.split(multiple?',':/\u0000/).map(norm).filter(Boolean):[];dialog.remove();done(result);};dialog.showModal();input.focus();});
}
