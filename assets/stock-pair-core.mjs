// Shared by the two Stock views and the resumable catalogue converter.
const clean = tag => String(tag).trim().replace(/^#+/, '').toLowerCase();
const aliases = {portrait:'portrait',vertical:'portrait',landscape:'landscape',horizontal:'landscape'};
const labels = {portrait:['vertical','portrait'],landscape:['horizontal','landscape']};
const has = (item, pattern) => (item?.tags||[]).some(t=>pattern.test(clean(t)));
export const isCopy = item => has(item,/^formato-alterno$/);
export const other = key => key==='portrait'?'landscape':key==='landscape'?'portrait':null;
export function orientation(item) {
  if(!['video','image'].includes(item?.type)) return null;
  for(const [w,h] of [[item._mediaWidth,item._mediaHeight],[item.ancho,item.alto],[item.width,item.height],
    [item.dimensions?.width,item.dimensions?.height],[item.validacion?.ancho,item.validacion?.alto]]) {
    if(+w>0 && +h>0 && Number.isFinite(+w) && Number.isFinite(+h))
      return +w===+h?'square':+w>+h?'landscape':'portrait';
  }
  const declared=clean(item.orientacion);
  if(['square','cuadrado'].includes(declared))return 'square';
  if(Object.hasOwn(aliases,declared))return aliases[declared];
  const known = new Set((item.tags||[]).map(clean).filter(t=>Object.hasOwn(aliases,t)).map(t=>aliases[t]));
  if(!known.size)for(const tag of [item.aspectRatio,...(item.tags||[])]) {
    if(tag==='9:16')known.add('portrait');
    if(tag==='16:9')known.add('landscape');
  }
  return known.size===1?[...known][0]:null;
}
export function formatTags(tags,key) {
  const values=Array.isArray(tags)?tags:[];
  if(!other(key))return values;
  const keep=values.filter(t=>!Object.hasOwn(aliases,clean(t)) && !/^(?:square|cuadrado)$/.test(clean(t))
    && clean(t)!==(key==='portrait'?'16:9':'9:16'));
  return [...keep,...labels[key]];
}
// The public index can include the render before it includes the original's
// saved tags. Bridge that gap for direct, same-family pairs in the visible view.
export function restorePairLabels(idx) {
  const pending=new Map();
  for(const copy of idx.byId.values()) {
    if(!isCopy(copy)||copy.motor!=='adaptador'||!copy.externalRef)continue;
    const source=idx.byId.get(copy.externalRef);
    if(!source || source.type!==copy.type || isCopy(source) || !supported(source,idx)
      || idx.keys.get(source.id)!==idx.keys.get(copy.id)
      || !copy.tags.includes('par-'+source.id))continue;
    const key=other(orientation(copy));
    if(!key)continue;
    if(pending.has(source)&&pending.get(source)!==key)pending.set(source,null);
    else pending.set(source,key);
  }
  for(const [source,key] of pending){
    if(!key)continue;
    const known=orientation(source);
    if(known&&known!==key)continue;
    if(labels[key].every(t=>source.tags?.includes(t)))continue;
    source.tags=formatTags(source.tags,key);
  }
}
export function supported(it, idx) {
  if(!it?.id || !it.url || !['image','video'].includes(it.type) || orientation(it)==='square')return false;
  if(idx?.keys.get(it.id)?.startsWith('sync:') || [it.presentationFormat,it.displayFormat].some(f=>f&&!/^(video|image|portrait|vertical|landscape|horizontal)$/i.test(f)))return false;
  // A texture atlas is consumed by the Unreal player as a grid, never as a still.
  return !has(it,/^(?:.*-retirada|retirado|retirada|callao-sprite|sprite-.+|anam[oó]rfico|anamorphic|(?:format|formato):(?!(?:portrait|vertical|landscape|horizontal)$).+)$/)
    && !/^(?:text\/|image\/svg)/.test(it.mime||'');
}
export function counterpart(it,idx) {
  const wanted=other(orientation(it));
  if(!wanted)return null;
  const versions=idx.versions(it).filter(x=>x.id!==it.id && x.url && orientation(x)===wanted);
  return versions.find(x=>x.id===it.externalRef || x.externalRef===it.id) || versions[0] || null;
}
export function targets(it,idx) {
  return supported(it,idx) && !isCopy(it) && !counterpart(it,idx);
}
export function copyTags(it,key) {
  // Do not turn a render into a push to a display or re-run an import / translation.
  const controls=/^(?:par-|sprite-|formato-alterno$|(?:formato-original|original-format|adaptar-.*|16:9|9:16|vertical|portrait|horizontal|landscape|square|cuadrado)$|(?:format|formato):|(?:traducir|translate|subtitular|subtitulos|subtitles)-)/;
  const routes=/^(?:screen|pantalla|destino|target|tecla|ventilador|entren[oa]|admiranext|admiramediaplayer|playertaza|iphoneduo|campaign:tecla|prioridad|priority|callao(?:eci|fnac|palacioprensa|mix)|callao-mix$|fnac$|elcorteingles$|palacioprensa$)/;
  const neutral=(it.tags||[]).map(clean).filter(t=>t&&!controls.test(t)&&!routes.test(t));
  const required=['formato-alterno','par-'+clean(it.id),...labels[key],key==='portrait'?'9:16':'16:9'];
  const first=neutral.filter(t=>/^(?:content-language:|cliente:|client:|capsul|business$|creativ|technolog|tecnolog|negocio)/.test(t));
  return [...new Set([...required,...first,...neutral])].slice(0,22);
}
export function copyTitle(item,key) {
  // The publish API also deduplicates recent titles, so keep distinct sources distinct.
  return String(item.title||item.prompt||'Stock').slice(0,240)+' · #'+(item.num||item.id)+' · '+(key==='portrait'?'9:16':'16:9');
}
