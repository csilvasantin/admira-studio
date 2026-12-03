// Destinos de los ventiladores (1-dic-2026): #AdmiraMediaPlayer, #AdmiraNeXT05 y #ventiladorN no se traducen (enrutan).
// Encargo #8078 (2-dic-2026): #AdmiraMediaPlayer salía como «#admirador». Toda etiqueta que empiece por admira y
// las marcas se devuelven tal cual, ANTES de mirar stock_tag_labels (puede tener filas viejas mal traducidas).
// Encargo #8098 (3-dic-2026): admirita no empieza por «admira» y volvía a la tabla como admirita→admired.
const KEEP=/^(?:admira[\w-]*|admirita[\w-]*|streamdeck|corsair|iphone[\w-]*|elgato|windowsmediaplayer|winamp|yokup|xpaceos|pixeria[\w-]*|tecla\d|ventilador\d{0,2}|[a-z][\w-]*:[^/].*)$/;
const norm=s=>String(s||'').trim().toLowerCase().replace(/^#+/,'').replace(/\s+/g,'-');
async function translate(ai,tag,from,to){
  const r=await ai.run('@cf/meta/m2m100-1.2b',{text:tag.replace(/-/g,' '),source_lang:from,target_lang:to});
  const value=norm(r.translated_text).replace(/[.!?]+$/,'');
  if(!value || value.length>120 || /[<>\r\n]/.test(value)) throw Error('invalid translation');
  return value;
}
export async function onRequestPost({request,env}){
  if(request.headers.get('Origin') && request.headers.get('Origin')!==new URL(request.url).origin) return new Response(null,{status:403});
  const body=await request.json().catch(()=>null);
  if(!body || !Array.isArray(body.tags)||body.tags.length>12||!['es','en','auto'].includes(body.source)||body.tags.some(t=>typeof t!=='string'||!t.trim()||t.length>120)) return new Response(null,{status:400});
  const db=env.AUTH_DB;
  try {
    await db.prepare('CREATE TABLE IF NOT EXISTS stock_tag_labels (raw TEXT PRIMARY KEY, es TEXT NOT NULL, en TEXT NOT NULL)').run();
    const rows=await Promise.all(body.tags.map(async raw=>{
      const tag=norm(raw);
      // Etiquetas de control y destino (24-nov-2026): se guardan y se ven tal cual, sin pasar por el traductor
      // (antes #iphoneduo salía como «#el-iphone»).
      if(KEEP.test(tag)) return {es:tag,en:tag,raw};
      const find=()=>db.prepare('SELECT es,en FROM stock_tag_labels WHERE raw=? OR es=? OR en=? ORDER BY (raw=?) DESC LIMIT 1').bind(tag,tag,tag,tag).first();
      let row=await find();
      if(!row){
        let es=tag,en=tag;
        if(body.source==='es') en=await translate(env.AI,tag,'es','en');
        else if(body.source==='en') es=await translate(env.AI,tag,'en','es');
        else {
          es=await translate(env.AI,tag,'en','es');
          if(es===tag) en=await translate(env.AI,tag,'es','en');
        }
        await db.prepare('INSERT OR IGNORE INTO stock_tag_labels(raw,es,en) VALUES(?,?,?)').bind(tag,es,en).run();
        row=await find();
      }
      return {...row,raw};
    }));
    return Response.json({pairs:rows});
  } catch {return Response.json({error:'translation_unavailable'},{status:503});}
}