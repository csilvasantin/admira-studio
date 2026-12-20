/* Ventana de Creativito sobre la página, como en admira.live/windows95. La abre /creativito en la consola ⌘.
 *
 *   abrirCreativito(encargo, idioma) → texto para la consola. Con encargo, lo deja escrito sin enviarlo.
 *   cerrarCreativito(idioma)         → texto para la consola
 *
 * El marco va en un shadow root y el contenido en un iframe de /creativito/: ni los estilos de la página ni sus
 * identificadores tocan la mesa, y al revés tampoco. */
const ANCHO = 516, ALTO = 500, MIN_ANCHO = 290, MIN_ALTO = 320, MARGEN = 8;
const ESTILO = `
:host{all:initial}
*{box-sizing:border-box}
.win{position:fixed;z-index:2147482000;display:flex;flex-direction:column;padding:3px;background:#c0c0c0;color:#000;font:11px "MS Sans Serif",Tahoma,sans-serif;box-shadow:inset -1px -1px #000,inset 1px 1px #dfdfdf,inset -2px -2px #808080,inset 2px 2px #fff,0 12px 40px rgba(0,0,0,.55)}
.win[hidden],.tarea[hidden]{display:none}
.tb{flex:none;display:flex;align-items:center;gap:2px;height:22px;padding:0 2px 0 3px;background:#000080;color:#fff;font-weight:bold;cursor:move;touch-action:none;user-select:none;-webkit-user-select:none}
.tb img{width:16px;height:16px;flex:none}
.t{flex:1;min-width:0;padding-left:4px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.tb button{flex:none;width:18px;height:16px;padding:0;border:0;border-radius:0;background:#c0c0c0;color:#000;font:bold 11px/14px Tahoma,sans-serif;cursor:pointer;box-shadow:inset -1px -1px #000,inset 1px 1px #fff,inset -2px -2px #808080}
button:focus-visible{outline:1px dotted #000;outline-offset:-3px}
iframe{flex:1 1 auto;min-height:0;width:100%;border:0;background:#c0c0c0}
.moviendo iframe{pointer-events:none}
.asa{position:absolute;right:2px;bottom:2px;width:16px;height:16px;cursor:nwse-resize;touch-action:none;background:repeating-linear-gradient(135deg,transparent 0 2px,#808080 2px 3px,#fff 3px 4px);clip-path:polygon(100% 0,100% 100%,0 100%)}
.max .asa{display:none}.max .tb{cursor:default}
.tarea{position:fixed;left:12px;z-index:2147482000;height:28px;padding:0 12px;border:0;background:#c0c0c0;color:#000;font:bold 11px "MS Sans Serif",Tahoma,sans-serif;cursor:pointer;box-shadow:inset -1px -1px #000,inset 1px 1px #fff,inset -2px -2px #808080,0 4px 14px rgba(0,0,0,.5)}
@media (pointer:coarse){.tb{height:34px}.tb button{width:32px;height:28px;font-size:15px}.asa{width:26px;height:26px}.tarea{height:40px}}
`;
const limita = (n, min, max) => Math.max(min, Math.min(Math.max(min, max), n));

let v = null;   // la ventana montada: {win, marco, …}. Se crea una vez por página.

function montar(en) {
  const t = (es, ingles) => en ? ingles : es;
  const anfitrion = document.createElement('div');
  anfitrion.id = 'creativito-ventana';
  const raiz = anfitrion.attachShadow({mode: 'open'});
  raiz.innerHTML = `<style>${ESTILO}</style>
  <section class="win" role="dialog" aria-labelledby="titulo" hidden>
    <div class="tb"><img src="/creativito/start-programs.png" alt=""><span class="t" id="titulo"></span><button type="button" class="min">_</button><button type="button" class="maxi">□</button><button type="button" class="cerrar">×</button></div>
    <iframe></iframe><div class="asa" aria-hidden="true"></div>
  </section>
  <button type="button" class="tarea" hidden>Creativito</button>`;
  const $ = s => raiz.querySelector(s);
  const win = $('.win'), marco = $('iframe'), tarea = $('.tarea'), maxi = $('.maxi');
  $('.t').textContent = t('Creativito · asistente de Admira', 'Creativito · Admira assistant');
  marco.title = t('Mesa de diseño de Creativito', 'Creativito drawing table');
  $('.min').setAttribute('aria-label', t('Minimizar', 'Minimise'));
  $('.cerrar').setAttribute('aria-label', t('Cerrar', 'Close'));
  tarea.setAttribute('aria-label', t('Volver a abrir Creativito', 'Reopen Creativito'));

  // Alto de la consola ⌘ abierta: la ventana nace por encima de ella y maximizada no la tapa.
  const consola = () => { const c = document.querySelector('.pf-cli'), r = c && c.getBoundingClientRect(); return r && r.height && r.bottom > innerHeight - 4 ? Math.max(0, innerHeight - r.top) : 0; };
  let caja = null, max = false, quiere = {w: ANCHO, h: ALTO}; // el tamaño elegido; caja es el que cabe ahora
  function pintar() {
    const libre = {w: innerWidth - 2 * MARGEN, h: innerHeight - consola() - 2 * MARGEN};
    if (!caja) { const w = Math.min(ANCHO, libre.w), h = limita(ALTO, Math.min(MIN_ALTO, libre.h), libre.h); caja = {w, h, x: (innerWidth - w) / 2, y: MARGEN + (libre.h - h) / 2}; }
    const r = max ? {x: MARGEN, y: MARGEN, ...libre} : {
      w: limita(caja.w, Math.min(MIN_ANCHO, libre.w), libre.w), h: limita(caja.h, Math.min(MIN_ALTO, libre.h), innerHeight - 2 * MARGEN), x: caja.x, y: caja.y};
    if (!max) { r.x = limita(r.x, 100 - r.w, innerWidth - 100); r.y = limita(r.y, 0, innerHeight - 40); }
    Object.assign(win.style, {left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: Math.max(120, r.h) + 'px'});
    tarea.style.bottom = consola() + 12 + 'px';
    win.classList.toggle('max', max);
    maxi.textContent = max ? '❐' : '□';
    maxi.setAttribute('aria-label', max ? t('Restaurar tamaño', 'Restore size') : t('Maximizar', 'Maximise'));
  }
  // Si la pantalla gira, se estrecha o la consola crece, la ventana vuelve entera a la vista, y recupera su tamaño en
  // cuanto cabe. Arrastrada por la persona, puede asomar.
  function recolocar() {
    if (caja) {
      const alto = innerHeight - consola();
      caja.w = Math.min(quiere.w, innerWidth - 2 * MARGEN); caja.h = Math.min(quiere.h, Math.max(120, alto - 2 * MARGEN));
      caja.x = limita(caja.x, MARGEN, innerWidth - MARGEN - caja.w); caja.y = limita(caja.y, MARGEN, alto - MARGEN - caja.h);
    }
    pintar();
  }
  const decir = datos => marco.contentWindow.postMessage(datos, location.origin);
  // El encargo y el foco van a la mesa; el foco, solo si la persona sigue en la ventana.
  function entregar(encargo) {
    const foco = raiz.activeElement === marco;
    if (encargo) decir({tipo: 'creativito:encargo', encargo, foco}); else if (foco) decir({tipo: 'creativito:foco'});
  }
  function maximizar() { max = !max; pintar(); decir({tipo: 'creativito:maximizada', si: max}); }
  function mostrar(si) { win.hidden = !si; if (si) { tarea.hidden = true; pintar(); } }
  let antes = null;
  function cerrar() { if (win.hidden && tarea.hidden) return false; mostrar(false); tarea.hidden = true; if (antes?.isConnected) antes.focus(); return true; }

  // Mover por la barra y cambiar el tamaño por la esquina.
  function arrastrar(asa, alMover) {
    let inicio = null;
    asa.addEventListener('pointerdown', e => {
      if (e.button || max || e.target.closest('button')) return;
      const r = win.getBoundingClientRect(); caja = {x: r.left, y: r.top, w: r.width, h: r.height};
      inicio = {px: e.clientX, py: e.clientY, ...caja}; asa.setPointerCapture(e.pointerId); win.classList.add('moviendo'); e.preventDefault();
    });
    asa.addEventListener('pointermove', e => { if (inicio) { alMover(inicio, e.clientX - inicio.px, e.clientY - inicio.py); pintar(); } });
    for (const fin of ['pointerup', 'pointercancel', 'lostpointercapture']) asa.addEventListener(fin, () => { inicio = null; win.classList.remove('moviendo'); });
  }
  arrastrar($('.tb'), (i, dx, dy) => { caja.x = i.x + dx; caja.y = i.y + dy; });
  arrastrar($('.asa'), (i, dx, dy) => { caja.w = Math.max(MIN_ANCHO, i.w + dx); caja.h = Math.max(MIN_ALTO, i.h + dy); quiere = {w: caja.w, h: caja.h}; });
  $('.tb').addEventListener('dblclick', e => { if (!e.target.closest('button')) maximizar(); });
  maxi.onclick = maximizar;
  $('.min').onclick = () => { mostrar(false); tarea.hidden = false; pintar(); tarea.focus(); };
  tarea.onclick = () => { mostrar(true); marco.focus(); };
  $('.cerrar').onclick = cerrar;
  addEventListener('resize', recolocar);
  addEventListener('admira:expert-resize', recolocar); // la suite avisa al agrandar o encoger la consola

  let lista = false, pendiente = null;
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== marco.contentWindow || e.data?.tipo !== 'creativito:lista') return;
    lista = true;
    if (max) decir({tipo: 'creativito:maximizada', si: true});
    entregar(pendiente);
    pendiente = null;
  });
  document.body.append(anfitrion);
  return {
    abrir(encargo) {
      if (win.hidden) antes = document.activeElement;
      mostrar(true);
      // Hasta que la mesa avise, cada /creativito la vuelve a pedir: pudo fallar la red o caducar la sesión.
      if (!lista) marco.src = '/creativito/?embed=1&lang=' + (en ? 'en' : 'es');
      marco.focus();
      if (lista) entregar(encargo); else if (encargo) pendiente = encargo;
      return lista;
    },
    cerrar,
  };
}

export function abrirCreativito(encargo = '', idioma = 'es') {
  const en = idioma === 'en', texto = String(encargo).trim();
  v ||= montar(en);
  const lista = v.abrir(texto);
  if (texto && !lista) return en ? 'Opening Creativito with your request written down. Press Design to send it.' : 'Abriendo Creativito con tu encargo escrito. Pulsa Diseñar para enviarlo.';
  if (texto) return en ? 'Creativito has your request written down. Press Design to send it.' : 'Creativito tiene tu encargo escrito. Pulsa Diseñar para enviarlo.';
  return en ? 'Creativito is open: write what you want to design.' : 'Creativito está abierto: escribe qué quieres diseñar.';
}

export function cerrarCreativito(idioma = 'es') {
  const en = idioma === 'en';
  return v?.cerrar() ? (en ? 'Creativito closed.' : 'Creativito cerrado.') : (en ? 'Creativito was not open.' : 'Creativito no estaba abierto.');
}
