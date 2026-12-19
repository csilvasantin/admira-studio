// Project filtering is UI state, never a change to account permissions or saved formats.
export const SCOPE_KEY='admira.studio.projectScope';
export const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export function resolveScope(input,index){
  const q=normalize(input);
  if(['all','todos','todas','default','general'].includes(q))return 'all';
  const matches=index.filter(p=>[p.id,p.nombre,...(p.alias||[])].some(x=>normalize(x)===q));
  return matches.length===1?matches[0].id:null;
}
export function availableProjects(index,session){
  if(!session?.ok || !(session.clientes===null||Array.isArray(session.clientes)))return [];
  return session.clientes===null?index:index.filter(p=>[p.id,p.cliente,...(p.alias||[])].some(id=>session.clientes.includes(id)));
}
export function readScope(storage){try{return storage.getItem(SCOPE_KEY)||'all';}catch{return 'all';}}
// «Ver como» (assets/cliente-activo.js): el superusuario ve el Adaptador como una cuenta de ese cliente.
export const VIEW_AS_KEY='pixeria:cliente-ver-como';
// null = cuenta sin restricción; [ids] = clientes de la cuenta; undefined = no se ha podido comprobar la sesión.
export function accountClients(session,storage){
  if(!session?.ok || !(session.clientes===null||Array.isArray(session.clientes)))return undefined;
  if(Array.isArray(session.clientes))return session.clientes.map(id=>String(id).toLowerCase());
  if(session.superusuario===true){
    try{const as=JSON.parse(storage?.getItem(VIEW_AS_KEY)||'null');if(Array.isArray(as)&&as.length)return as.map(id=>String(id).toLowerCase());}catch{}
  }
  return null;
}
export async function readAccount(fetcher=fetch,storage=null){
  for(const wait of [0,500]){
    if(wait)await new Promise(done=>setTimeout(done,wait));
    try{const r=await fetcher('/auth/session',{credentials:'same-origin',cache:'no-store'});if(r.ok)return accountClients(await r.json(),storage);}catch{}
  }
  return undefined;
}
async function projectAccess(fetcher,storage){
  const responses=await Promise.all(['/adaptaciones/proyectos/index.json','/auth/session'].map(url=>fetcher(url,{credentials:'same-origin',cache:'no-store'})));
  if(responses.some(r=>!r.ok))throw Error('No se pudo comprobar el catálogo de proyectos y tu sesión.');
  const [index,session]=await Promise.all(responses.map(r=>r.json())),clients=accountClients(session,storage);
  return {index:availableProjects(index.proyectos||[],{...session,clientes:clients}),restricted:Array.isArray(clients)};
}
export async function projectCatalog(fetcher=fetch,storage=null){return (await projectAccess(fetcher,storage)).index;}
export async function runProjectCommand(arg,win=window){
  const {index,restricted}=await projectAccess(win.fetch.bind(win),win.sessionStorage),en=win.document.documentElement.lang.startsWith('en');
  if(!String(arg||'').trim())return (en?'Project: ':'Proyecto: ')+readScope(win.sessionStorage)+'\n'+index.map(p=>p.nombre).join(' · ')+'\n/proyecto AdmiraNeXT · /project all';
  const id=resolveScope(arg,index);
  if(!id)throw Error(en?'Unknown or unavailable project. Use /project to list projects.':'Proyecto desconocido o no disponible. Usa /proyecto para ver la lista.');
  if(win.AdmiraProjectView){await win.AdmiraProjectView.select(id);}
  else {
    win.sessionStorage.setItem(SCOPE_KEY,id);
    const creator=/(?:^|\/)creador(?:\/|$)/.test(win.location.pathname||'');
    const url=new URL(creator?(en?'/en/creador/':'/creador/'):(en?'/en/adaptaciones/':'/adaptaciones/'),win.location.origin);
    url.searchParams.set('expertProject',id);url.searchParams.set('proyecto',id==='all'?'general':id);
    win.location.assign(url.pathname+url.search);
  }
  if(id==='all'&&restricted)return (en?'Your account works with: ':'Tu cuenta trabaja con: ')+(index.map(p=>p.nombre).join(' · ')||(en?'portrait, landscape and Custom':'vertical, horizontal y Custom'));
  return id==='all'?(en?'All available projects · filter removed.':'Todos los proyectos disponibles · filtro eliminado.'):(en?'Project selected: ':'Proyecto seleccionado: ')+index.find(p=>p.id===id).nombre;
}
// Panel de la cabecera del Adaptador. Arriba, lo que hay siempre (vertical, horizontal y Custom); debajo, los
// formatos de cada proyecto que la cuenta puede usar. No decide permisos: recibe los proyectos ya filtrados.
//   projects()      [{id,nombre,ficha}] de la cuenta · restricted: cuenta asignada a clientes
//   describe(id)    {base:[formato], groups:[{id,label,formats}], layouts:[instalación]} de un proyecto
//   onToggle(id)    marca o desmarca un formato del proyecto abierto · isOn(id)
//   custom          {plan():{w,h,cajas}|null, info(), bring(), remove(), url}
const box=(w,h,size)=>{const k=size/Math.max(w,h);return [Math.max(6,Math.round(w*k)),Math.max(6,Math.round(h*k))];};
export async function mountProjectView({host,projects,restricted=false,current,describe,onSelect,onLayout,onToggle,isOn,custom,storage=sessionStorage,doc=document}){
  const en=doc.documentElement.lang.startsWith('en'),L=(es,eng)=>en?eng:es;
  const el=(tag,cls='',text='')=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
  const own=()=>projects().filter(p=>p.ficha||restricted),find=id=>projects().find(p=>p.id===id);
  const panel=el('section','studio-project-view');panel.setAttribute('aria-label',L('Formatos de adaptación por proyecto','Project adaptation formats'));
  const heading=el('h2'),picker=el('select');picker.setAttribute('aria-label',L('Filtro de proyecto','Project filter'));
  const status=el('p');status.setAttribute('role','status');
  const always=el('div','studio-always'),cards=el('div','studio-project-cards');panel.append(heading,picker,status,always,cards);host.prepend(panel);
  let sequence=0,scope='all';
  const single=()=>restricted&&own().length<2;
  function options(){
    const list=own(),extra=scope!=='all'&&!list.some(p=>p.id===scope)?find(scope):null;
    picker.replaceChildren(...(restricted?[]:[new Option(L('Todos los proyectos','All projects'),'all')]),...[...list,...(extra?[extra]:[])].map(p=>new Option(p.nombre,p.id)));
    picker.value=scope;picker.hidden=picker.options.length<2;
    heading.textContent=single()&&list[0]?list[0].nombre+' · '+L('formatos de adaptación','adaptation formats'):L('Proyectos · formatos de adaptación','Projects · adaptation formats');
  }
  function shape(format,size){const [w,h]=box(format.w,format.h,size),node=el('span','studio-shape');node.style.width=w+'px';node.style.height=h+'px';return node;}
  // Un formato del proyecto abierto: su proporción, su nombre y su medida. Se marca y se desmarca con un clic.
  function tile(format){
    const node=el('button','studio-format');node.type='button';node.dataset.format=format.id;
    node.append(shape(format,56),el('b','',format.nombre),el('small','',`${format.w} × ${format.h}${format.pantallas>1?' · '+format.pantallas+' '+L('pantallas','screens'):''}`));
    node.setAttribute('aria-pressed',String(!!isOn(format.id)));node.onclick=()=>{onToggle(format.id);refresh();};
    return node;
  }
  // En «Todos los proyectos», solo la silueta de cada formato, como el mapa de los montajes.
  function outline(format){const node=shape(format,44);node.title=`${format.nombre} · ${format.w} × ${format.h}`;node.setAttribute('role','img');node.setAttribute('aria-label',node.title);return node;}
  function customTile(){
    const plan=custom.plan(),node=el('div','studio-custom'),title=el('b','',plan?'Custom · '+plan.nombre:'Custom');
    if(plan){
      const map=el('div','studio-custom-map');map.setAttribute('role','img');map.setAttribute('aria-label',L('Plano de XpaceOS','XpaceOS layout')+': '+plan.cajas.map(c=>c.nombre).join(', '));
      map.style.aspectRatio=`${plan.w} / ${plan.h}`;
      for(const c of plan.cajas){const s=el('span',c.navegador?'navegador':'');s.style.cssText=`left:${c.x/plan.w*100}%;top:${c.y/plan.h*100}%;width:${c.w/plan.w*100}%;height:${c.h/plan.h*100}%`;s.title=c.nombre;map.append(s);}
      node.append(map);
    }
    node.append(title,el('small','',custom.info()));
    const row=el('div','studio-custom-actions'),bring=el('button','',plan?L('Actualizar desde XpaceOS','Update from XpaceOS'):L('Traer de XpaceOS','Bring from XpaceOS'));bring.type='button';
    bring.onclick=async()=>{bring.disabled=true;try{await custom.bring();}finally{bring.disabled=false;}};
    const edit=el('a','',L('Editar en XpaceOS ↗','Edit in XpaceOS ↗'));edit.href=custom.url;edit.target='_blank';edit.rel='noopener';row.append(bring,edit);
    if(plan){const off=el('button','',L('Quitar Custom','Remove Custom'));off.type='button';off.onclick=()=>custom.remove();row.append(off);}
    node.append(row);return node;
  }
  async function renderAlways(turn){
    const {base}=await describe(current());if(turn!==sequence)return;
    const title=el('h3','',L('Siempre · vertical, horizontal y Custom','Always · portrait, landscape and Custom')),grid=el('div','studio-formats');
    grid.append(...base.filter(f=>!f.xpaceos).map(tile),customTile(),...base.filter(f=>f.xpaceos).map(tile));
    always.replaceChildren(title,grid);
  }
  async function card(p,live,turn){
    const node=el('article','studio-project-card');node.append(el('h3','',p.nombre));
    try{
      const {groups,layouts}=await describe(p.id);if(turn!==sequence)return null;
      for(const group of groups){
        const grid=el('div',live?'studio-formats':'studio-outlines');grid.append(...group.formats.map(live?tile:outline));
        node.append(el('h4','',`${group.label} · ${group.formats.length}`),grid);
      }
      if(layouts.length)node.append(el('h4','',`${L('Montajes de pantallas','Screen layouts')} · ${layouts.length}`));
      for(const layout of layouts){
        const line=el('div','studio-project-layout'),map=el('div','studio-screen-map');
        (layout.screens||[]).forEach((screen,n)=>{const vertical=screen.h>screen.w,cell=el('span',vertical?'portrait':'landscape',`${n+1} · ${vertical?'V':'H'}`);cell.title=`${screen.w} × ${screen.h}`;map.append(cell);});
        const open=el('button','',L('Elegir montaje','Choose layout'));open.type='button';
        open.onclick=async()=>{await select(p.id);if(onLayout)await onLayout(layout.id);const target=doc.querySelector(`[data-installation="${layout.id}"]`);if(target){target.hidden=false;target.scrollIntoView({block:'center'});}};
        line.append(el('b','',layout.name?.[en?'en':'es']||layout.nombre||layout.id),map,open);node.append(line);
      }
      if(!groups.length&&!layouts.length)node.append(el('p','',L('Sin formatos propios: usa vertical, horizontal y Custom.','No formats of its own: it uses portrait, landscape and Custom.')));
    }catch{node.append(el('p','',L('Formatos no disponibles. Vuelve a intentarlo.','Formats unavailable. Try again.')));}
    if(!live){const choose=el('button','',L('Filtrar este proyecto','Filter this project'));choose.type='button';choose.onclick=()=>go(p.id);node.append(choose);}
    return node;
  }
  async function render(turn){
    const all=scope==='all';
    const nodes=await Promise.all([renderAlways(turn),...(all?own():[find(scope)].filter(Boolean)).map(p=>card(p,!all,turn))]);
    if(turn!==sequence)return;
    cards.replaceChildren(...nodes.slice(1).filter(Boolean));
    status.textContent=all?(restricted?L('Tu cuenta no tiene un proyecto asignado: formatos genéricos.','Your account has no assigned project: generic formats.'):L('Todos los proyectos disponibles','All available projects')):find(scope)?.nombre||scope;
    status.hidden=single()&&!all;
  }
  // Una cuenta con cliente nunca queda en «todos»: se queda en el proyecto abierto o en el primero de los suyos.
  const allowed=id=>id==='all'&&restricted&&own().length?(own().some(p=>p.id===current())?current():own()[0].id):id;
  async function select(requested){
    const id=allowed(requested);
    if(id!=='all'&&!find(id))throw Error(L('Proyecto no disponible','Project unavailable'));
    const turn=++sequence;scope=id;options();status.hidden=false;status.textContent=L('Cargando formatos…','Loading formats…');
    await onSelect(id==='all'?'general':id);if(turn!==sequence)return;
    try{storage.setItem(SCOPE_KEY,id);}catch{}
    await render(turn);
  }
  const go=id=>select(id).catch(error=>{status.hidden=false;status.textContent=error.message;});
  // Las casillas del paso 2 y los formatos de este panel son la misma selección.
  function refresh(){panel.querySelectorAll('[data-format]').forEach(node=>node.setAttribute('aria-pressed',String(!!isOn(node.dataset.format))));}
  picker.onchange=()=>go(picker.value);
  const params=new URLSearchParams(location.search);
  const requested=params.get('expertProject')||params.get('proyecto')||readScope(storage);
  await select(requested==='all'||find(requested)?requested:'all');
  return {select,refresh,update:()=>render(++sequence),say:text=>{status.hidden=false;status.textContent=text;}};
}
