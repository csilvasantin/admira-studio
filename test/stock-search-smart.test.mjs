import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const env={};
vm.runInNewContext(readFileSync('assets/stock-search.js','utf8'),env);
const {prepare,matches,prioritize}=env.AdmiraStockSearch;

test('Spanish and English, phrases, accents, word order and one typo',()=>{
  const results=[
    ['pantallas digitales','carteleria-digital'],['cartelería digital','digital-signage'],
    ['busco vídeos sobre teléfonos móviles','smartphone'],['robots humanoides','humanoid-robot'],
    ['robot humanoide','humanoid-robots'],['robot bípedo','bipedal-robot'],['programción','programacion'],
    ['humanoied','humanoide'],['tortilla de papas','tortilladepatatas'],
    ['cocina casera','cocinacasera'],['recetas españolas','recetaespañola'],
    ['inteligencia artificial','AI'],['IA','artificial-intelligence'],
    ['programadores','programming'],['videojuegos retro','retrogaming']
  ];
  for(const [q,tag] of results) assert.ok(matches({tags:[tag]},q),q);
  for(const [q,tag] of [['ia','gastronomia'],['ia','tecnologia'],['cartel','arte'],['robot cocina','robots'],
    ['#palacioPrensaCallao01','palacioPrensaCallao02'],['#ventilador3','ventilador32'],['#cliente_x','cliente_y'],
    ['#FnacCallao','fnaccallao2'],['#15','15']]) assert.equal(matches({tags:[tag]},q),false,q);
});
test('exact topic beats related spelling and lower-weight text, without stale cache',()=>{
  const q=prepare('programacion'), item={tags:['programacion']};
  const best=q.score(item);
  assert.ok(best>q.score({comment:'programacion'}));
  assert.ok(best>q.score({tags:['programcion']}));
  item.tags[0]='recetas';
  assert.equal(q.score(item),0);
  item.title='Programación y datos';
  assert.ok(q.score(item)>0);
});
test('all 48 searchable while collapsed, promotion on match, original order retained in storage',()=>{
 const tags=['vertical','portrait','bueno','formato-original','android','carteleria-digital','ios','app',...Array.from({length:39},(_,i)=>'topic'+i),'bipedal-robot'];
 const item={title:'Cartelería digital',tags};
 const list=prioritize(tags,item);
 assert.equal(list.length,48);
 assert.equal(list[0],'carteleria-digital');
 assert.ok(!list.slice(0,4).includes('bipedal-robot'));
 assert.ok(matches(item,'bipedal'));
 assert.equal(prioritize(tags,item,'bipedal')[0],'bipedal-robot');
 assert.equal(item.tags[0],'vertical');
 assert.ok(matches(item,'viajes')===false);
 assert.ok(prepare('travel').score(item,['travel'])>0);
});

test('opening a card cannot change a later search, even with old mistranslations',async()=>{
 const record={tags:['mercadochino','truestory','story','fyp','bueno']};
 const before=globalThis.fetch;
 globalThis.fetch=async()=>({ok:true,json:async()=>({pairs:[{raw:'truestory',es:'trujillo',en:'truestory'},{raw:'fyp',es:'fip',en:'fyp'}]})});
 try{
  for(const lang of ['es','en']){
   globalThis.document={documentElement:{lang}};
   const ui=await import('../assets/stock-tag-language.mjs?stable='+lang);
   const cold=ui.searchTerms(record.tags);
   assert.ok(prepare('mercado chino good').score(record,cold));
   assert.ok(prepare('Madrid arte urbano').score({title:'Madrid',tags:['arteurbano']}));
   assert.ok(!prepare('Madrid arte urbano').score({title:'Madrid',tags:['arteurbanosocial']}));
   assert.ok(prepare('historia real').score(record,cold));
   assert.equal(prepare('trujillo').score(record,cold),0);
   ui.visible(record.tags);
   await ui.prepare(record.tags);
   assert.deepEqual(ui.searchTerms(record.tags),cold);
   assert.deepEqual(ui.visible(record.tags).slice(0,4).map(ui.label),record.tags.slice(0,4));
   assert.ok(!ui.aliases(record.tags).includes('historia real'));
  }
 }finally{globalThis.fetch=before;delete globalThis.document;}
});
