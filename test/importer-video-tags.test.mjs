import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read = file => readFileSync(new URL('../extensions/admira-studio-importer/'+file,import.meta.url),'utf8');
const env={URL};
vm.runInNewContext(read('shared.js'),env);
const api=env.AdmiraImporter;
const id='GzGHSeEwpHQ', url='https://www.youtube.com/shorts/'+id;
const original={url,title:'En los 80 fuimos piratas… y aún guardo las pruebas 📼 #shorts',
  channel:'Myarcadezone',description:'Cintas grabadas, el contador del casete apuntado a boli y carátulas recortadas de la Micromanía.',
  keywords:'cintas de casete, juegos piratas, ZX Spectrum, Commodore 64, Amstrad, MSX, Micromanía, Rastro de Madrid, años 80, retro'};

test('Short de ejemplo: temas de la pieza, sin repetir el canal ni etiquetas de plataforma',()=>{
  const results=api.suggestTags({...original,keywords:original.keywords+', My Arcade Zone, #shorts, shorts, micromania, comparte, suscríbete, 12345679, https://example.com, cámara, vídeo, teléfono con cámara, subir, gratuito'});
  for(const name of ['cintas-de-casete','años-80','zx-spectrum','micromania','juegos-piratas']) assert.ok(results.includes(name),results);
  assert.equal(results.filter(x=>x==='micromania').length,1);
  assert.doesNotMatch(results.join(' '),/my-arcade|shorts|youtube|suscri|http|telefono|subir|gratuito/);
  assert.deepEqual([...api.suggestTags({url,channel:'Brand Zone',title:'Brand Zone'})],[]);
  assert.deepEqual([...api.suggestTags({url:'https://example.com',keywords:'dogs'})],[]);
});
test('Combina varias fuentes y no convierte etiquetas técnicas ni órdenes en sugerencias',()=>{
  const results=api.suggestTags({url,title:'Orquesta Norte – Viento azul (Official Video)',description:'#jazz #playlist #AdmiraMediaPlayer',
    visualTags:['Saxofón','ventilador 3','sin-subtítulos','formato-original','proyecto-venta','<img>','adaptar-ambos','subtitles','saxofon'],captions:'Tocamos en el Teatro Real'});
  assert.equal(results[0],'saxofon');
  for(const tag of ['jazz','teatro-real','orquesta-norte','viento-azul']) assert.ok(results.includes(tag),results);
  assert.doesNotMatch(results.join(' '),/ventilador|subtit|admira|playlist|formato|proyecto|img|adaptar/);
});

function panel(model,options={}) {
  function node() {
    return {value:'',maxLength:400,children:[],textContent:'',focus(){},setAttribute(k,v){this[k]=v;},
      replaceChildren(...items){this.children=items;},append(item){this.children.push(item);},addEventListener(k,f){this['on'+k]=f;}};
  }
  const dom=new Map();
  function find(id) {if(!dom.has(id)) dom.set(id,node());return dom.get(id);}
  const tab={id:7,url}, messages=[];
  const chrome={tabs:{sendMessage:async(tabId,msg)=>{
    assert.equal(tabId,tab.id);
    messages.push(msg);
    return {id:msg.id,captions:'en el Teatro Real',frames:msg.images?['data:image/jpeg;base64,/9j/2Q==']:[]};
  }}};
  const context={...options,document:{getElementById:find,createElement:node},chrome,LanguageModel:model,AdmiraImporter:api,AbortController,setTimeout,clearTimeout,atob,Blob};
  vm.runInNewContext(read('tag-manager.js'),context);
  const input=find('tags');
  const manager=context.AdmiraTags.create(input,()=>tab,()=>{});
  manager.update(original);
  return {find,tab,messages,manager,input,scan:()=>find('tagAnalyze').onclick(),list:()=>find('tagSuggested').children.map(x=>x.textContent)};
}
test('Elegir, editar y quitar. Los ajustes de importación y el destino explícito sobreviven',()=>{
  const {manager,input,find,list}=panel();
  assert.equal(manager.value(),'');
  assert.equal(list().length,5);
  assert.equal(find('tagAll').hidden,true);
  find('tagSuggested').children.at(-1).onclick();
  assert.ok(list().includes('+ zx-spectrum'));
  find('tagSuggested').children.find(b=>b.textContent==='+ zx-spectrum').onclick();
  input.value='#ZX Spectrum, #mi archivo';
  input.onkeydown({key:'Enter',preventDefault(){}});
  assert.equal(manager.value(),'zx-spectrum, mi-archivo');
  input.value='pendiente';
  manager.update({...original,title:'Título actualizado'});
  assert.equal(input.value,'pendiente');
  find('tagChosen').children[0].onclick();
  assert.equal(manager.value(),'mi-archivo, pendiente');
  manager.addFan('AdmiraNeXT05, ventilador1');
  manager.addFan('AdmiraNeXT05, ventilador2');
  const target=new URL(api.handoffUrl({url,tags:manager.value(),targetFormat:'both',subtitleLanguage:'es',format:'video'}));
  assert.equal(target.searchParams.get('importTags'),'capsula, subtitulos-es, adaptar-ambos, mi-archivo, pendiente, AdmiraNeXT05, ventilador2');
  manager.update({...original,url:'https://youtu.be/ly7cXmnB1-Y'});
  assert.equal(manager.value(),'');
});
test('Chrome sin modelo: subtítulos y texto, sin solicitar imágenes ni fingir lectura visual',async()=>{
  const {scan,find,list,messages,tab}=panel();
  await scan();
  assert.equal(messages[0].images,false);
  assert.match(find('tagStatus').textContent,/subtítulos visibles/);
  assert.ok(list().includes('+ teatro-real'));
  tab.url='https://youtu.be/ly7cXmnB1-Y';
  await scan();
  assert.equal(messages.length,1);
});
test('IA local: la descarga requiere un segundo clic y los fotogramas se pasan como imágenes a la sesión',async()=>{
  let destroyed=false, received;
  const {scan,find,list,messages,manager}=panel({availability:async()=>'downloadable',create:async()=>({
    async prompt(input){received=input[0].content;return '["videoconsola","ventilador3","https://example.com","Myarcadezone"]';},
    destroy(){destroyed=true;}
  })});
  await scan();
  assert.equal(messages[0].images,false);
  assert.equal(find('tagAnalyze').textContent,'Descargar IA local');
  await scan();
  assert.equal(messages[1].images,true);
  assert.equal(received[1].type,'image');
  assert.equal(received[1].value.type,'image/jpeg');
  assert.equal(destroyed,true);
  assert.equal(list()[0],'+ videoconsola');
  assert.doesNotMatch(list().join(' '),/ventilador|example|myarcadezone/);
  assert.equal(manager.value(),'');
});
test('Un análisis cancelado o de otra pestaña no contamina el Short actual',async()=>{
  for (const change of ['switch','cancel']) {
    let finish;
    const {manager,scan,list,find}=panel({availability:async()=>'available',create:async()=>({
      prompt:()=>new Promise(resolve=>{finish=resolve;}),destroy(){}
    })});
    const promise=scan();
    await new Promise(resolve=>setImmediate(resolve));
    if (change==='switch') manager.update({url:'https://youtu.be/ly7cXmnB1-Y',keywords:'escalada'});
    else await scan();
    finish('["falsa-sugerencia"]');
    await promise;
    assert.ok(!list().includes('+ falsa-sugerencia'));
    assert.equal(find('tagAnalyze').textContent,'Analizar vídeo');
  }
});
test('El lector de fotogramas respeta pausa, anuncios, origen, vídeo activo y cambios al deslizar',async()=>{
  let handler,frames=0,ad=false,owner=id;
  const location=new URL(url);
  const player={getAttribute:()=>owner,querySelector:s=>s==='video.html5-main-video'?video:null,querySelectorAll:()=>[{textContent:'ZX Spectrum'}]};
  const video={videoWidth:1080,videoHeight:1920,readyState:4,paused:true,closest:s=>s==='.html5-video-player'?player:ad};
  const document={querySelector:s=>s.includes('is-active')?player:null,addEventListener(){},createElement:()=>({
    getContext:()=>({drawImage(){frames++;}}),toDataURL(){return 'data:image/jpeg;base64,'+frames;}
  })};
  const runtime={onMessage:{addListener:fn=>{handler=fn;}},getURL:p=>'chrome-extension://fixture/'+p};
  const ctx={AdmiraImporter:api,chrome:{runtime},location,document,window:{addEventListener(){}},
    MutationObserver:class{observe(){}},clearTimeout,setTimeout:(fn,delay)=>{if(delay===1150)queueMicrotask(fn);}};
  vm.runInNewContext(read('content.js'),ctx);
  const request={type:'ADMIRA_SAMPLE_VIDEO',id,images:true};
  const sample=()=>new Promise(resolve=>handler(request,{url:runtime.getURL('sidepanel.html')},resolve));
  assert.equal(handler(request,{url},()=>assert.fail()),false);
  assert.equal((await sample()).frames.length,1);
  assert.equal(video.paused,true);
  video.paused=false;
  const result=await sample();
  assert.equal(result.frames.length,3);
  assert.equal(result.captions,'ZX Spectrum');
  ad=true;
  assert.equal(await sample(),null);
  ad=false;
  const previous=sample();
  owner='ly7cXmnB1-Y';
  assert.equal(await previous,null);
  assert.equal(await sample(),null);
});

test('Short sin metadatos de pestaña: cabecera tardía, sin cookies, ignorando datos de otro vídeo',async()=>{
  for (const match of [true,false]) {
    const source=match?url:'https://youtu.be/ly7cXmnB1-Y';
    const html='<head><script>'+'x'.repeat(835000)+'</script><meta property="og:url" content="'+source+'">'+
      '<meta name="keywords" content="paisaje lunar"></head><body><img src="extra"></body>';
    let options, requested, parsed;
    const {manager,list}=panel(null,{
      TextDecoder,fetch:async(url,opts)=>{requested=url;options=opts;return new Response(html);},
      DOMParser:class {
        parseFromString(text){
          parsed=text;
          return {querySelector:s=>s.includes('og:url')?{content:source}:s.includes('keywords')?{content:'paisaje lunar'}:null};
        }
      }
    });
    manager.update({url:api.canonicalUrl(url)});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(requested,api.canonicalUrl(url));
    assert.equal(options.credentials,'omit');
    assert.doesNotMatch(parsed,/script|img/);
    assert.match(parsed,/paisaje lunar/);
    assert.equal(list().includes('+ paisaje-lunar'),match);
  }
});

const talk={
  url:'https://www.youtube.com/shorts/D7ZzV3Spjq4', short:true,channel:'The OddThink',
  title:'The last programmer has already been born.',
  keywords:'vídeo, compartir, teléfono con cámara, teléfono con vídeo, gratis, subida',
  description:'The last programmer has already been born. What happens when future generations no longer need to write code line by line?'
};
test('Título y palabras vacías de YouTube: sin relleno aunque coincidan con los subtítulos',()=>{
  assert.deepEqual([...api.suggestTags({...talk,captions:talk.title})],['programacion']);
  for (const title of ['It has already been done.','No te lo vas a creer…','You have to see this #shorts']) {
    assert.deepEqual([...api.suggestTags({url,title,description:title,captions:title})],[]);
  }
  assert.deepEqual([...api.suggestTags({url,title:'Cómo generar energía solar con paneles solares',description:'Source: Laboratorio Norte'})],['energia-solar','laboratorio-norte']);
});
test('Lee la descripción íntegra del vídeo correcto, justifica los temas y respeta las etiquetas ya elegidas',async()=>{
  for (const match of [true,false]) {
    const details={videoId:match?'D7ZzV3Spjq4':'ly7cXmnB1-Y',author:talk.channel,
      shortDescription:'AI could change programming. Example {"code":"}"}.\n🎤 Speaker: Mikko Hypponen\nSource: TED\n#AI #Programming #CyberSecurity #FutureOfTechnology'};
    const body='<head></head><body><script>var data={"videoDetails":'+JSON.stringify(details)+'};</script>';
    const {manager,find,input}=panel(null,{TextDecoder,fetch:async()=>new Response(body),
      DOMParser:class {parseFromString(){return {querySelector:()=>null};}}});
    manager.update(talk);
    input.value='mi-seleccion';
    manager.commit();
    await new Promise(resolve=>setImmediate(resolve));
    const reasons=find('tagReasons').textContent;
    assert.equal(manager.value(),'mi-seleccion');
    assert.doesNotMatch(reasons,/#(?:last|the-odd|already|been|born|subida|video|compartir)/);
    if(!match){assert.match(reasons,/^#programacion — Título · programmer$/);continue;}
    assert.match(reasons,/#mikko-hypponen — Créditos · Mikko Hypponen/);
    assert.match(reasons,/#ted — Fuente · TED/);
    for(const label of ['programacion','inteligencia-artificial','ciberseguridad','futuro-de-la-tecnologia']) {
      assert.equal(reasons.split('#'+label+' —').length,2,label);
    }
    assert.equal(find('tagSuggested').children[0].title,'Título · programmer');
  }
});
test('No sugiere hashtags técnicos, duplicados ni etiquetas derivadas de la URL',()=>{
  const results=api.suggestTags({url,title:'Singularidad #AI #IA',description:'https://youtube.com/watch?v=robotics #ArtificialIntelligence #ventilador6 #formato-original'});
  assert.deepEqual([...results],['inteligencia-artificial']);
});

test('32 ideas at most, four visible, selected tags survive collapse and import',()=>{
  const {manager,find,input,list}=panel();
  input.maxLength=2400;
  manager.update({url:'https://youtu.be/ly7cXmnB1-Y',keywords:Array.from({length:39},(_,i)=>'instrumento-'+i).join(',')});
  assert.equal(list().length,5);
  assert.equal(list().at(-1),'Ver 28 más');
  find('tagSuggested').children.at(-1).onclick();
  assert.equal(list().length,33);
  find('tagAll').onclick();
  assert.equal(find('tagChosen').children.length,5);
  assert.equal(manager.value().split(',').length,32);
  find('tagChosen').children.at(-1).onclick();
  assert.equal(find('tagChosen').children.length,33);
  find('tagChosen').children.at(-1).onclick();
  const result=api.tagsForImport({format:'video',targetFormat:'both',tags:manager.value()});
  assert.ok(result.includes('instrumento-31'));
  assert.ok(!result.includes('instrumento-32'));
});
