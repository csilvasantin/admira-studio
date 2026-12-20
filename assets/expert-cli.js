/* Browser-only expert console, shared by Admira Studio and Admira Studio. */
(function () {
  'use strict';
  // ─── Piezas puras (también se prueban en node: test/marca-blanca.test.cjs) ───
  var COMMANDS = ['proyecto', 'project', 'help', 'adaptar', 'recrear', 'importar', 'import', 'creativo', 'creative', 'creativito', 'crear', 'create', 'creador', 'creator', 'campana', 'campaign', 'demo', 'clear', 'echo', 'date', 'status', 'version', 'history', 'open', 'marca', 'idioma', 'language', 'languague', 'avatar', 'avataron', 'avataroff', 'avatardigital', 'digitalavatar', 'admirito'];
  var MARCA_VERB = /^\/?(?:marca|brand|marcablanca)$/i;
  // Semilla del catálogo de admiranext.com/marcablanca: vale para el Tab sin red. Con la
  // marca blanca cargada se usa la lista real (AdmiraMarca.conocidas()).
  var BRAND_SEED = ['admira', 'lumbre', 'brumelle', 'frescaria'];
  function commonPrefix(list) {
    return list.reduce(function (a, b) { var i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); }, list[0] || '');
  }
  // Tab: completa el nombre del comando y, tras /marca, los ids del catálogo (más off);
  // tras open, las secciones. → {value, options}
  function complete(value, brandIds, sections) {
    var text = String(value == null ? '' : value);
    var m = text.match(/^(\s*)(\/?)(\S*)$/);
    if (m) {
      var typed = m[3].toLowerCase();
      var names = COMMANDS.filter(function (c) { return c.indexOf(typed) === 0; });
      if (!names.length) return {value: text, options: []};
      var slash = m[2] || (names.length === 1 && names[0] === 'marca' ? '/' : '');
      if (names.length === 1) return {value: m[1] + slash + names[0] + ' ', options: names};
      return {value: m[1] + m[2] + commonPrefix(names), options: names};
    }
    var a = text.match(/^(\s*\/?(\S+)\s+)(\S*)$/);
    if (!a) return {value: text, options: []};
    var verb = a[2].toLowerCase(), part = a[3].toLowerCase();
    var pool = MARCA_VERB.test(verb) ? (brandIds && brandIds.length ? brandIds : BRAND_SEED).concat(['off'])
      : (verb === 'open' || verb === 'abrir') ? (sections || []) : verb === 'crear' ? ['contenido'] : verb === 'create' ? ['content'] : [];
    var options = pool.filter(function (o, i) { return o.indexOf(part) === 0 && pool.indexOf(o) === i; });
    if (!options.length) return {value: text, options: []};
    if (options.length === 1) return {value: a[1] + options[0], options: options};
    return {value: a[1] + commonPrefix(options), options: options};
  }
  // /marca <id|off|web> (alias /brand). M es window.AdmiraMarca (assets/marca-blanca.js);
  // write pinta una línea en la consola. → Promise<{ok}>
  function runMarca(arg, M, en, write) {
    function t(es, english) { return en ? english : es; }
    function tag(b) { return b && b.propuesta ? t(' · propuesta automática, no es la marca oficial', ' · automatic proposal, not the official brand') : b && b.ejemplo ? t(' · marca ficticia de ejemplo', ' · fictional sample brand') : ''; }
    function list(items) { return items.map(function (b) { return b.id + (b.propuesta ? t(' (propuesta)', ' (proposal)') : b.ejemplo ? t(' (ejemplo)', ' (sample)') : ''); }).join(', '); }
    if (!M) { write(t('La marca blanca aún no está lista en esta página. Vuelve a intentarlo en un momento.', 'White label is not ready on this page yet. Try again in a moment.')); return Promise.resolve({ok: false}); }
    var p = M.parseArg(arg);
    if (p.kind === 'invalid') {
      write(t('Marca no válida: «' + p.input + '».', 'Invalid brand: “' + p.input + '”.') + '\n' +
        t('Usa un id del catálogo (' + M.conocidas().map(function (b) { return b.id; }).join(', ') + '), off para volver a Admira o una web (starbucks.es) para analizarla.',
          'Use a catalogue id (' + M.conocidas().map(function (b) { return b.id; }).join(', ') + '), off to return to Admira or a website (starbucks.es) to analyse it.'));
      return Promise.resolve({ok: false});
    }
    if (p.kind === 'status') {
      var now = M.actual();
      write(now
        ? t('Marca activa: ' + now.nombre + ' (' + now.id + ')' + tag(now) + '. /marca off vuelve a Admira.', 'Active brand: ' + now.nombre + ' (' + now.id + ')' + tag(now) + '. /marca off returns to Admira.')
        : t('Sin marca blanca: ves el aspecto de Admira.', 'No white label: you see the Admira look.'));
      return M.listar().then(function (items) { write(t('Disponibles: ', 'Available: ') + list(items) + '.'); return {ok: true}; },
        function () { write(t('No se pudo leer el catálogo de admiranext.com. Conocidas: ', 'Could not read the admiranext.com catalogue. Known: ') + list(M.conocidas()) + '.'); return {ok: false}; });
    }
    if (p.kind === 'off') {
      var r = M.desactivar();
      write(r.changed && r.previous
        ? t('Marca ' + r.previous.nombre + ' desactivada: vuelve Admira.', r.previous.nombre + ' brand turned off: back to Admira.')
        : t('No había ninguna marca blanca activa: ya ves Admira.', 'No white label was active: you already see Admira.'));
      return Promise.resolve({ok: true});
    }
    if (p.kind === 'web') {
      var w = M.analizar(p.url);
      write(t('Abriendo el analizador de marca blanca en otra pestaña: ' + w.href, 'Opening the white-label analyser in a new tab: ' + w.href) + '\n' +
        t('Allí se analiza la web y se guarda en el catálogo; después actívala aquí con /marca <id>.', 'There the site is analysed and saved to the catalogue; then turn it on here with /marca <id>.'));
      return Promise.resolve({ok: !!w.ok});
    }
    write(t('Aplicando la marca ' + p.id + '…', 'Applying the ' + p.id + ' brand…'));
    return M.activar(p.id).then(function (res) {
      if (res.ok) { write(t('Marca ' + res.nombre + ' (' + res.id + ') activa' + tag(res) + '. Se mantiene al navegar en esta pestaña; /marca off vuelve a Admira.', res.nombre + ' (' + res.id + ') brand on' + tag(res) + '. It stays while you browse in this tab; /marca off returns to Admira.')); return {ok: true}; }
      if (res.reason === 'unknown') {
        write(t('La marca «' + p.id + '» no está en el catálogo de admiranext.com. No se ha aplicado nada.', 'The brand “' + p.id + '” is not in the admiranext.com catalogue. Nothing was applied.') + '\n' +
          t('Disponibles: ', 'Available: ') + list(M.conocidas()) + t('. Para crearla: /marca <web de la marca>.', '. To create it: /marca <brand website>.'));
        return {ok: false};
      }
      write(t('No se pudo contactar con admiranext.com. No se ha aplicado nada; vuelve a intentarlo.', 'Could not reach admiranext.com. Nothing was applied; try again.'));
      return {ok: false};
    });
  }
  var pure = {COMMANDS: COMMANDS, BRAND_SEED: BRAND_SEED, MARCA_VERB: MARCA_VERB, complete: complete, runMarca: runMarca};
  if (typeof module !== 'undefined' && module.exports) module.exports = pure;
  if (typeof document === 'undefined') return;

  var panel = document.querySelector('.rail-bottom,.quad-bottom,#pixNavExpertLayer');
  if (!panel || panel.classList.contains('pf-cli')) return;
  var mode = panel.matches('.rail-bottom') ? 'rail' : panel.matches('.quad-bottom') ? 'quad' : 'layer';
  var en = document.documentElement.lang.indexOf('en') === 0;
  function t(es, english) { return en ? english : es; }
  var MIN = 48, height = MIN, expanded = 260;
  try { expanded = Number(localStorage.getItem('pixeria_cli_height')) || expanded; } catch (_) {}
  if (!Number.isFinite(expanded) || expanded <= MIN) expanded = 260;
  // Keep the existing library and newsletter available in the main page.
  var center = document.querySelector('.cuad-center') || document.querySelector('main');
  Array.from(panel.children).forEach(function (child) {
    if (!child.matches('.rail-hd,.pf-resize-handle') && center) center.appendChild(child);
  });
  // Portada (/ y /en/) sin modo Experto (Carlos, 15-oct-2026): solo se rescata su contenido
  // (arriba). Sin consola ni franja vacía, y sin leer ax-experto-abierto: abrir ⌘ en una
  // interior no lo reabre aquí. Las demás páginas siguen igual.
  if (/^\/(en\/?)?(index\.html)?$/.test(location.pathname)) { panel.remove(); return; }
  panel.replaceChildren();
  panel.classList.add('pf-cli');
  panel.setAttribute('aria-label', t('Consola web experta', 'Expert web console'));
  document.body.appendChild(panel);
  // La consola se SUPERPONE (Carlos, 3-oct-2026): no envuelve el <body> ni le recorta
  // la altura; el contenido no se mueve al abrir ⌘. Ver docs/shell-cuadratico.md.
  var grip = document.createElement('div');
  grip.className = 'pf-cli-grip';
  grip.tabIndex = 0;
  grip.setAttribute('role', 'separator');
  grip.setAttribute('aria-orientation', 'horizontal');
  grip.setAttribute('aria-label', t('Altura de consola: arrastra, usa las flechas o doble clic para plegar', 'Console height: drag, use arrow keys or double-click to collapse'));
  var log = document.createElement('div');
  log.id = 'pf-cli-output';
  log.className = 'pf-cli-output';
  log.setAttribute('role', 'log');
  log.setAttribute('aria-live', 'polite');
  log.tabIndex = 0;
  grip.setAttribute('aria-controls', log.id);
  var form = document.createElement('form');
  form.className = 'pf-cli-form';
  var label = document.createElement('label');
  label.htmlFor = 'pf-cli-input';
  label.textContent = 'EXPERT ›';
  var input = document.createElement('input');
  input.id = label.htmlFor;
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('aria-label', t('Comando web', 'Web command'));
  input.placeholder = t('Escribe help para empezar', 'Type help to get started');
  var run = document.createElement('button');
  run.type = 'submit';
  run.textContent = '↵';
  run.setAttribute('aria-label', t('Ejecutar comando', 'Run command'));
  var toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.setAttribute('aria-controls', log.id);
  form.append(label, input, run, toggle);
  panel.append(grip, log, form);
  var wasOpen = false, drag = null;
  function maxHeight() {
    var available = window.visualViewport ? window.visualViewport.height : innerHeight;
    return Math.max(MIN, Math.floor(available * 0.5));
  }
  function resize(value, remember) {
    height = Math.round(Math.max(MIN, Math.min(maxHeight(), value)));
    if (remember && height > MIN) {
      expanded = height;
      try { localStorage.setItem('pixeria_cli_height', String(expanded)); } catch (_) {}
    }
    document.documentElement.style.setProperty('--pf-cli-height', height + 'px');
    if (panel.classList.contains('pf-cli-folded') !== (height === MIN)) panel.classList.toggle('pf-cli-folded', height === MIN);
    log.hidden = height === MIN;
    toggle.textContent = height === MIN ? '▴' : '▾';
    toggle.setAttribute('aria-expanded', String(height > MIN));
    toggle.setAttribute('aria-label', height === MIN ? t('Desplegar consola', 'Expand console') : t('Plegar consola', 'Collapse console'));
    grip.setAttribute('aria-valuemin', String(MIN));
    grip.setAttribute('aria-valuemax', String(maxHeight()));
    grip.setAttribute('aria-valuenow', String(height));
  }
  // Modo Experto = mostrar una línea mínima u ocultarlo del todo (Carlos, 14-oct-2026). Con la piel
  // anclada de la suite (suite/experto.js, data-min="hide") manda su estado (.ax-min) y el panel nativo
  // de la página (raíl, cuadrante o capa) lo sigue; sin piel, manda el nativo. Se recuerda en la pestaña.
  var OPEN_KEY = 'ax-experto-abierto';
  function nativeOpen() { return mode === 'rail' ? !document.body.classList.contains('pf-bottom-off') : mode === 'quad' ? !panel.classList.contains('is-collapsed') : !panel.hidden; }
  function setNative(open) {
    if (mode === 'rail') document.body.classList.toggle('pf-bottom-off', !open);
    else if (mode === 'quad') panel.classList.toggle('is-collapsed', !open);
    else panel.hidden = !open;
  }
  function docked() { return panel.classList.contains('ax-dock'); }
  try { if (sessionStorage.getItem(OPEN_KEY) === '1' && !nativeOpen()) setNative(true); } catch (_) {}
  function sync() {
    var open = docked() ? !panel.classList.contains('ax-min') : nativeOpen();
    if (docked() && nativeOpen() !== open) setNative(open);
    else if (!docked() && open !== wasOpen) { try { sessionStorage.setItem(OPEN_KEY, open ? '1' : '0'); } catch (_) {} }
    if (panel.dataset.cliOpen !== String(open)) panel.dataset.cliOpen = String(open);
    document.querySelectorAll('.pix-nav-icon-expert').forEach(function (b) { if (b.getAttribute('aria-expanded') !== String(open)) b.setAttribute('aria-expanded', String(open)); });
    // Al abrirse, una línea escribible. Con la piel compartida, su altura manda.
    if(open&&!wasOpen&&!docked())resize(MIN,false);
    if(docked()&&window.AdmiraExperto&&window.AdmiraExperto.height){height=window.AdmiraExperto.height();log.hidden=false;}
    wasOpen = open;
    if (document.body.classList.contains('pf-cli-open') !== open) document.body.classList.toggle('pf-cli-open', open);
    var vv = window.visualViewport;
    document.documentElement.style.setProperty('--pf-cli-keyboard', (vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0) + 'px');
    if(!docked())resize(height, false);
  }
  window.addEventListener('admira:assistant-help',function(){setNative(true);if(docked()&&window.AdmiraExperto){window.AdmiraExperto.open();window.AdmiraExperto.resize(Math.max(300,expanded));}resize(Math.max(300,expanded),false);log.hidden=false;});
  function fold() { resize(height > MIN ? MIN : expanded, false); }
  toggle.addEventListener('click', fold);
  grip.addEventListener('dblclick', fold);
  grip.addEventListener('pointerdown', function (ev) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    drag = { y: ev.clientY, height: height };
    grip.setPointerCapture(ev.pointerId);
  });
  grip.addEventListener('pointermove', function (ev) {
    if (drag) resize(drag.height + drag.y - ev.clientY, true);
  });
  function stop() { drag = null; }
  grip.addEventListener('pointerup', stop);
  grip.addEventListener('pointercancel', stop);
  grip.addEventListener('lostpointercapture', stop);
  grip.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fold(); }
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      ev.preventDefault(); resize(height + (ev.key === 'ArrowUp' ? 1 : -1) * (ev.shiftKey ? 48 : 16), true);
    }
    if (ev.key === 'Home') { ev.preventDefault(); resize(MIN, false); }
    if (ev.key === 'End') { ev.preventDefault(); resize(maxHeight(), true); }
  });
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(sync).observe(panel, { attributes: true, attributeFilter: ['class', 'hidden'] });
  window.addEventListener('resize', sync);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', sync);
    window.visualViewport.addEventListener('scroll', sync);
  }
  var history = [], cursor = 0, draft = '';
  var sections = { creator: 'creador/', creador: 'creador/',
    home: en ? '/en/' : '/', audio: 'audio.html', music: 'musica.html', musica: 'musica.html',
    images: 'imagenes.html', imagenes: 'imagenes.html', video: 'video.html',
    adapter: en ? '/en/adaptaciones/' : '/adaptaciones/', adaptador: '/adaptaciones/', stock: 'stock.html', assets: 'https://www.admira.store/assets/', docs: 'documentacion/', radar: 'radar/'
  };
  function write(text) {
    var line = document.createElement('div');
    line.textContent = text;
    log.appendChild(line);
    while (log.childElementCount > 200) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }
  // La marca blanca se carga al usarla (site-nav.js la expone en PixeriaMarca.cargar).
  function marca() {
    if (window.AdmiraMarca) return Promise.resolve(window.AdmiraMarca);
    return window.PixeriaMarca && window.PixeriaMarca.cargar ? window.PixeriaMarca.cargar().catch(function () { return null; }) : Promise.resolve(null);
  }
  // El avatar lo gobierna el cargador único de admiranext.com (assets/avatar.js), que la
  // verja inyecta en cada página. Si aún no está, la capa fina /assets/avatar-digital.js lo trae.
  function cargarAvatar() {
    if (window.AdmiraAvatar) return Promise.resolve(window.AdmiraAvatar);
    if (window.AvatarDigital) return Promise.resolve(window.AvatarDigital);
    return new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = '/assets/avatar-digital.js';
      s.async = true;
      s.onload = function () { resolve(window.AvatarDigital || null); };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    });
  }
  // /marca y el cliente activo (assets/cliente-activo.js · Carlos, 4-oct-2026, 20:32): el selector
  // «Cliente» está oculto y Admira lo ve todo. Superusuario: /marca todas lo enseña junto al logo,
  // /marca <cliente> filtra por ese cliente (y si además es una marca del catálogo, la viste) y
  // /marca off oculta el selector y vuelve a Admira (además de apagar la marca blanca, como siempre).
  // → true si ya está resuelto aquí; false para seguir con la marca blanca (runMarca).
  function marcaCliente(arg) {
    var PC = window.PixeriaCliente, a = String(arg || '').trim();
    // off oculta el selector aunque la lista de clientes aún no haya llegado.
    if (PC && /^off$/i.test(a) && !(PC.listo && PC.listo()) && !(PC.restringido && PC.restringido())) { PC.selector(false); PC.fijar(''); return false; }
    if (!PC || !PC.listo || !PC.listo()) return false;
    var def = PC.porDefecto(), defNombre = def ? def.nombre : 'Admira';
    // /marca ver-como <cliente> · /marca ver-como off: el superusuario ve la web como una cuenta asignada a ese cliente.
    var como = /^(?:ver[- ]?como|como|view[- ]?as|as)(?:\s+(.*))?$/i.exec(a);
    if (como && PC.verComo) {
      var r = PC.verComo(como[1] || '');
      if (r.ok && r.cliente) write(t('Viendo como una cuenta asignada a ' + r.cliente.nombre + ': su contenido y el genérico, sin poder cambiar de cliente. Para salir: /marca ver-como off.', 'Viewing as an account assigned to ' + r.cliente.nombre + ': its content plus generic content, unable to switch client. To leave: /marca ver-como off.'));
      else if (r.ok) write(t('Fuera de «ver como»: vuelves a verlo todo.', 'Left “view as”: you see everything again.'));
      else write(r.motivo === 'no-superusuario' ? t('Solo el superusuario puede ver como otro cliente.', 'Only the superuser can view as another client.')
        : r.motivo === 'cliente-desconocido' ? t('No conozco ese cliente. Ejemplo: /marca ver-como starbucks.', 'Unknown client. Example: /marca ver-como starbucks.')
        : r.motivo === 'no-activo' ? t('No estás en «ver como». Para entrar: /marca ver-como starbucks.', 'You are not in “view as”. To enter: /marca ver-como starbucks.')
        : t('No se pudo activar «ver como» en esta pestaña.', '“View as” could not be enabled in this tab.'));
      return true;
    }
    // Cuenta asignada a un cliente por la identidad central: /marca no la saca de ahí.
    if (PC.restringido && PC.restringido()) {
      var suyos = PC.lista(), elegido = a && !/^(off|todas|todos|all)$/i.test(a) ? PC.resolver(a) : null;
      if (elegido && PC.fijar(elegido.id)) { write(t('Cliente activo: ' + elegido.nombre + '.', 'Active client: ' + elegido.nombre + '.')); return true; }
      if (PC.simulando && PC.simulando()) { write(t('Estás viendo como ' + (suyos.length ? suyos[0].nombre : 'un cliente') + '. Para salir: /marca ver-como off.', 'You are viewing as ' + (suyos.length ? suyos[0].nombre : 'a client') + '. To leave: /marca ver-como off.')); return true; }
      write(t('Tu cuenta está asignada a ' + (suyos.length ? suyos.map(function (c) { return c.nombre; }).join(', ') : 'ningún cliente') + ': ves su contenido y el genérico. Los clientes de una cuenta se cambian en admiranext.com/usuarios.',
        'Your account is assigned to ' + (suyos.length ? suyos.map(function (c) { return c.nombre; }).join(', ') : 'no client') + ': you see its content plus generic content. An account\'s clients are changed at admiranext.com/usuarios.'));
      return true;
    }
    if (/^(todas|todos|all)$/i.test(a)) {
      if (!PC.esAdmin()) { write(t('Solo el superusuario (cuentas de Carlos o sesión de agente) puede mostrar el selector de cliente.', 'Only the superuser (Carlos\'s accounts or an agent session) can show the client selector.')); return true; }
      PC.selector(true);
      write(t('Selector «Cliente» visible junto al logo. /marca <cliente> filtra; /marca off lo oculta y vuelve a ' + defNombre + '.', '«Client» selector shown next to the logo. /marca <client> filters; /marca off hides it and returns to ' + defNombre + '.'));
      return true;
    }
    if (/^off$/i.test(a)) {
      var habia = PC.selectorVisible() || !PC.esDefecto();
      PC.selector(false); PC.fijar('');
      if (habia) write(t('Selector de cliente oculto: ' + defNombre + ', con todo el contenido.', 'Client selector hidden: ' + defNombre + ', with all content.'));
      return false;
    }
    if (!a) { if (!PC.esDefecto()) write(t('Cliente activo: ' + PC.actual().nombre + '.', 'Active client: ' + PC.actual().nombre + '.')); return false; }
    var c = PC.resolver(a);
    if (!c || !PC.esAdmin()) return false;
    PC.fijar(c.id);
    write(PC.esDefecto() ? t('Cliente ' + c.nombre + ': ves todo el contenido.', c.nombre + ' client: you see all content.')
      : t('Cliente activo: ' + c.nombre + ' (' + c.id + ') en toda la sesión; solo su contenido y el genérico de ' + defNombre + '. /marca off vuelve a ' + defNombre + '.',
        'Active client: ' + c.nombre + ' (' + c.id + ') for the whole session; only its content plus ' + defNombre + ' generic content. /marca off returns to ' + defNombre + '.'));
    // Si también es una marca del catálogo de marca blanca, se aplica como antes (/marca starbucks).
    marca().then(function (M) {
      if (!M) return;
      return M.listar().catch(function () { return M.conocidas(); }).then(function (items) {
        if ((items || []).some(function (b) { return b.id === c.id || b.id === a.toLowerCase(); })) return runMarca(a, M, en, write);
      });
    });
    return true;
  }
  function normalizeLangToken(s) {
    var n = String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
    if (!n) return '';
    if (/^(en|eng|english|ingles)$/.test(n)) return 'en';
    if (/^(es|esp|spa|spanish|espanol|castellano)$/.test(n)) return 'es';
    return null;
  }
  function parseLangCommand(text) {
    var raw = String(text == null ? '' : text).trim();
    if (!raw) return null;
    var body = raw.replace(/^\//, '').trim();
    var m = body.match(/^(idioma|language|languague)(?:[\s_-]*(.*))?$/i);
    if (!m) return null;
    var token = normalizeLangToken(m[2] || '');
    if (token === null) return {ok: false};
    var cur = document.documentElement.lang.indexOf('en') === 0 ? 'en' : 'es';
    return {ok: true, lang: token || (cur === 'en' ? 'es' : 'en')};
  }
  // Idioma del Experto: se recuerda en localStorage[admiranext_expert_lang] (la misma clave que lee
  // site-nav.js y que guarda suite/experto.js), para que el auto-redirect de pixeria a /en/ no te
  // devuelva al inglés tras /language ESP. Navega a la versión hreflang en ESTE origen.
  var LANG_KEY = 'admiranext_expert_lang';
  function expertLangUrl(l) {
    var I = window.PixeriaIdioma;
    if (I && typeof I.url === 'function') return I.url(l);
    var link = document.querySelector('link[rel="alternate"][hreflang="' + l + '"]');
    if (!link || !link.getAttribute('href')) return '';
    var target = new URL(link.getAttribute('href'), location.href);
    var cur = location.pathname.replace(/\/$/, '') || '/';
    var want = target.pathname.replace(/\/$/, '') || '/';
    if (cur === want) return '';
    var q = new URLSearchParams(location.search);
    q.delete('lang');
    if (l === 'es' && /(^|\.)pixeria\.(com|pages\.dev)$/.test(location.hostname)) q.set('lang', 'es');
    var qs = q.toString();
    return target.pathname + (qs ? '?' + qs : '') + location.hash;
  }
  function demoEnCurso() {
    try { if (document.getElementById('ax-demo-muestra') || document.getElementById('admira-native-demo')) return true; } catch (_) {}
    try {
      var n = window.AdmiraDemoControl && window.AdmiraDemoControl.state && window.AdmiraDemoControl.state();
      if (n && n.activo) return true;
    } catch (_) {}
    try { if (new URLSearchParams(location.search).get('ax_demo')) return true; } catch (_) {}
    return false;
  }
  function applyExpertLang(next) {
    var l = next === 'en' ? 'en' : 'es';
    try { localStorage.setItem(LANG_KEY, l); } catch (_) {}
    // The explicit URL preference must follow the control too, including
    // examples that change language in place instead of reloading a draft.
    try {
      var query = new URLSearchParams(location.search);
      query.set('lang', l);
      history.replaceState(history.state, '', location.pathname + '?' + query.toString() + location.hash);
    } catch (_) {}
    document.documentElement.lang = l;
    // La suite (si está) aplica el idioma y puede navegar ella misma, a la misma URL que calculamos aquí.
    try { if (typeof window.AdmiraSetLanguage === 'function') window.AdmiraSetLanguage(l); } catch (_) {}
    // Con demo viva no recargamos: /en/ tiraba el paso. El idioma se queda en la página.
    if (!demoEnCurso()) try {
      var url = expertLangUrl(l);
      if (url) { location.assign(url); return l; }
    } catch (_) {}
    try { document.dispatchEvent(new CustomEvent('admiranext:lang', {detail: {lang: l}})); } catch (_) {}
    try { if (window.AdmiraDemoControl && typeof window.AdmiraDemoControl.idioma === 'function') window.AdmiraDemoControl.idioma(l); } catch (_) {}
    return l;
  }
  function executeAction(command) {
    var name=command.name,arg=command.args;if(['creativo','creative','creativito','importar','import','adaptar','recrear'].includes(name)&&command.raw)arg=command.raw.replace(/^\/?\S+\s*/, '');en=document.documentElement.lang.indexOf('en')===0;
    if (MARCA_VERB.test(name)) {
      if (!marcaCliente(arg)) marca().then(function (M) { return runMarca(arg, M, en, write); });
      return;
    }
    switch (name) {
      case 'proyecto': case 'project':
        import('/assets/project-scope.mjs?v=account-projects-1').then(function(m){return m.runProjectCommand(arg);}).then(write).catch(function(error){write(error.message);});break;

      // /crear and /create are reserved and dispatched only by AdmiraExperto.exec.

      case 'creativo': case 'creative': case 'importar': case 'import': case 'adaptar': case 'recrear': {
        import('/assets/creativo-launcher.mjs?v=creativo-20261018-16').then(async function(m){if(name==='creativo'||name==='creative'){const h=await import('/assets/creativo-help.mjs?v=creativo-20261018-16');if(h.isCreativeHelp(arg))write(h.creativeHelp(en?'en':'es').commands.map(x=>x.command+' — '+x.description).join('\n'));}write(m.openCreative(name==='importar'||name==='import'?'/importar '+arg:name==='adaptar'||name==='recrear'?'/'+name+' '+arg:arg,en?'en':'es'));}).catch(function(){write(t('No se pudo abrir el Creativo.','Could not open El Creativo.'));});break;
      }
      // Creativito, el mismo asistente de diseño que en admira.live/windows95 (Carlos, 20-dic-2026).
      case 'creativito': {
        var idiomaC = en ? 'en' : 'es';
        return import('/assets/creativito-ventana.mjs?v=creativito-20261220-1').then(function (m) {
          write(/^(?:off|cerrar|close)$/i.test(arg.trim()) ? m.cerrarCreativito(idiomaC) : m.abrirCreativito(/^on$/i.test(arg.trim()) ? '' : arg, idiomaC));
        }).catch(function () { write(t('No se ha podido abrir Creativito. Vuelve a intentarlo.', 'Creativito could not be opened. Please try again.')); });
      }
      case 'creador': case 'creator': case 'campana': case 'campaign': location.assign((en ? '/en/creador/' : '/creador/') + '?lang=' + (en ? 'en' : 'es')); break;
      case 'demo': if (/^(?:capsula|cápsula|capsule)(?:\s|$)/i.test(arg)) { import('/assets/capsula-good.mjs').then(function(m){return m.runKnowledgeDemo(arg,en?'en':'es');}).then(write).catch(function(e){write(e.message);}); break; } if(/^(?:creador|creator)(?:\s|$)/i.test(arg) || (window.CreatorDemo?.active && /^(?:pausa|pause|reanudar|resume|siguiente|next|estado|status|stop|off)$/.test(arg))){if(window.CreatorDemo)Promise.resolve(window.CreatorDemo.run(arg.replace(/^(?:creador|creator)\s*/i,''))).then(write);else location.assign((en?'/en/creador/':'/creador/')+'?demo=creador&lang='+(en?'en':'es')+(/(?:^|\s)(todo|full)$/.test(arg)?'&mode=full&intent=full':''));break;} if(/^(?:sneakers?|next-step|nextstep)(?:\s|$)/i.test(arg)||(!arg&&/\/creador(?:\/|$)|\/campanas\/next-step/.test(location.pathname))){var demoArgs=arg.replace(/^(?:sneakers?|next-step|nextstep)\s*/i,'');if(window.NextStepDemo)write(window.NextStepDemo.run(demoArgs));else location.assign('/campanas/next-step/?lang='+(en?'en':'es'));break;} import('/assets/taza-demo.mjs?v=1').then(function(m){write(m.runTazaDemo(arg,en?'en':'es'));}).catch(function(){write(t('No se pudo cargar la cámara.','Could not load camera.'));});break;
      case 'help': case 'ayuda':
        write('/proyecto AdmiraNeXT · /project AdmiraNeXT · /proyecto todos · /proyecto default · /project all');
        write(t('/admirito creativo — Admirito Creativo. En su ventana: crear locución "texto" chica esp · crear música "letra" chico eng funk. Atributos en Detalle. /adaptar imagen|video horizontal|vertical · /recrear imagen|video horizontal|vertical.','/admirito creativo — Admirito Creative. In its window: create voice "text" female eng · create music "lyrics" male eng funk. Attributes in Detail.'));
        write(t('/creativito [encargo] — Creativito, el asistente de diseño de Win95: escribe qué quieres y lo dibuja en su mesa. /creativito cerrar lo cierra.','/creativito [request] — Creativito, the Win95 design assistant: write what you want and it draws it on its table. /creativito close closes it.'));
        write(t('/crear cartela tintaelectronica [brief] — 4 imágenes IA y 4 cartelas verticales 3:4 para Diagonal · Samsung EM13DX · 1200×1600; revisión, Stock y playlist de 5 minutos.','/create poster eink [brief] — 4 AI images and 4 portrait 3:4 Diagonal posters · Samsung EM13DX · 1200×1600; review, Stock and 5-minute playlist.'));
        write(t('/crear contenido [brief] — póster / etiqueta digital PNG + pantalla vertical y horizontal MP4; generación IA explícita, revisión y Stock. Añade anamórfico para solicitar geometría y punto de observación.','/create content [brief] — digital label PNG poster + portrait and landscape MP4 screens; explicit AI generation, review and Stock. Add anamorphic to request geometry and viewing point.'));
        write(t('/creador · /campana — Creador: campaña desde cero; ejemplo Sneakers Store; editar elementos → dirección → instalación → revisar/aprobar → exportar; guía /docs/campanas-instalacion.md.','/creator · /campaign — Creator: campaign from scratch; Sneakers Store example; edit elements → direction → installation → review/approve → export; guide /docs/campanas-instalacion.md.'));
        write(t('/demo creador todo — imagen y vídeo IA nuevos hasta el gemelo 360; sesión y crédito del proveedor. /demo creador — campaña nueva para Sneaker Xtore: brief → concepto → creatividades → adaptación → gemelo 360/3D. nueva · pausa · reanudar · siguiente · estado · stop; historial demo separado.','/demo creator full — new AI image and video into the 360 twin; session and provider credit. /demo creator — new Sneaker Xtore campaign: brief → concept → creatives → adaptation → 360/3D twin. new · pause · resume · next · status · stop; separate demo history.'));
        write(t('/demo sneakers — NEXT STEP: campaña de Sneaker Store; en Creador también /demo. pausa · reiniciar · recorrer · parar.','/demo sneakers — NEXT STEP: Sneaker Store campaign; in Creator also /demo. pause · restart · tour · stop.'));
        write(t('/demo capsula conocimiento good [es|en] — vídeo vertical de 30 s; /demo capsula cerrar.', '/demo capsule knowledge good [es|en] — 30-second vertical video; /demo capsule close.'));
        write(t('/demo capsula musical good [es|en] — cápsula musical vertical de 30 s: el Disco de Oro de las Voyager.', '/demo capsule musical good [es|en] — 30-second vertical musical capsule: the Voyager Golden Record.'));
        write(t('/demo taza — cámara en una esquina; /demo taza cerrar — cerrar cámara.','/demo taza — corner camera; /demo taza close — close camera.'));
        write(t('Adaptador Altadis: open adapter → contenido → Ver en gemelo digital en cada tarjeta (Best isométrico; Formato con Anterior/Siguiente y Recorrer formatos cada 8 s (manual, parar al interactuar/cerrar); Calidad Best/Better; Referencia Automática por formato o cinco familias + esquina; Estanco OSM independiente; Planta/De frente; Punto de observación con altura/distancia/lateral; Esc) → formato/estanco → Generar fondo IA → Aplicar demo / Visitar demo (junto a Aplicar, formato y estanco seleccionados, reproduce contenido) → Guardar formatos y aplicaciones. Guía: /docs/altadis-ia-estancos.md\nComandos en este navegador:', 'Altadis adapter: open adapter → content → View in digital twin on each card (Best isometric; Format with Previous/Next and Run format tour every 8 s (manual, stops on interaction/close); Quality Best/Better; Reference Automatic per format or five families + corner; independent OSM Shop; Floor/front; Observation point with height/distance/lateral; Esc) → format/shop → Generate AI background → Apply shop demo / Visit demo (beside Apply, selected format and shop, plays content) → Save formats and placements. Guide: /docs/altadis-ia-estancos.md\nCommands in this browser:') + '\nhelp · clear · echo <text> · date · status · version · history\nopen <home|audio|music|images|video|creator|adapter|stock|assets|docs|radar>\nidioma [/language] [ESP|ENG] — ' + t('alterna o fija el idioma (también idiomaESP)', 'toggle or set language (also idiomaESP)') + '\n' +
          t('/marca [marca] — Marca blanca del catálogo de admiranext.com/marcablanca: /marca <id> viste la web con esa marca, /marca off vuelve a Admira, /marca sola dice cuál está activa y lista las disponibles, /marca <web> abre el analizador en otra pestaña. Alias: /brand.',
            '/marca [brand] — White label from the admiranext.com/marcablanca catalogue: /marca <id> dresses the site in that brand, /marca off returns to Admira, /marca alone shows the active one and lists them, /marca <website> opens the analyser in a new tab. Alias: /brand.') + '\n' +
          t('marca: off (Admira), ', 'brand: off (Admira), ') + brandIds().join(', ') + t(' · o una web para analizarla (starbucks.es)', ' · or a website to analyse (starbucks.es)') + '\n' +
          t('/avatar good abre el calvo (cara 3D, 52 blendshapes) · /avatar better abre la chica (Ready Player Me, gafas) · /avatar best abre a Neo (MetaHuman; si el host de render está apagado, cae a la chica). /avatar sin nivel dice el estado. /avatarON lo muestra y /avatarOFF lo oculta. /avatar reset vuelve al interruptor del proyecto (alias /digitalAvatar, /cli ayudante). /avatarDigital, /avatar Digital o /admirito muestra u oculta a Admirito, la nube. Tu elección se recuerda en este navegador.',
            '/avatar good opens the bald 3D face (facecap, 52 blendshapes) · /avatar better opens the web girl (Ready Player Me, glasses) · /avatar best opens Neo (MetaHuman; if the render host is off, the girl takes over). /avatar alone shows the status. /avatarON shows it and /avatarOFF hides it. /avatar reset follows the project switch (aliases /digitalAvatar, /cli helper). /avatarDigital, /avatar Digital or /admirito shows or hides Admirito, the cloud. Your choice is remembered in this browser.') + '\n' +
          (window.PixeriaCliente && window.PixeriaCliente.esAdmin() ? t('/marca todas — superusuario: muestra el selector «Cliente» junto al logo; /marca <cliente> (o proyecto<Cliente>) filtra por ese cliente; /marca off lo oculta y vuelve a Admira, que lo ve todo. /marca ver-como <cliente> te deja ver la web exactamente como una cuenta asignada a ese cliente (bloqueada igual); /marca ver-como off sale.', '/marca todas — superuser: shows the «Client» selector next to the logo; /marca <client> (or proyecto<Client>) filters by that client; /marca off hides it and returns to Admira, which sees everything. /marca ver-como <client> lets you see the site exactly as an account assigned to that client (locked the same way); /marca ver-como off leaves.') + '\n' : '') +
          (window.PixeriaCliente && window.PixeriaCliente.simulando && window.PixeriaCliente.simulando() ? t('/marca ver-como off — sales de «ver como» y vuelves a verlo todo.', '/marca ver-como off — leave “view as” and see everything again.') + '\n' : '') +
          t('↑/↓ historial · Tab completa comandos, marcas y secciones · arrastra el borde superior · doble clic para plegar/desplegar', '↑/↓ history · Tab completes commands, brands and sections · drag the top edge · double-click to collapse/expand'));
        break;
      case 'avatar': case 'avataron': case 'avataroff':
      case 'avatardigital': case 'digitalavatar': case 'admirito':
      case 'cli':
        if (name !== 'cli' || /^(ayudante|helper)(?:\s|$)/i.test(arg)) {
          cargarAvatar().then(function (A) {
            return A ? A.handle(command) : t('Avatar digital no disponible', 'Digital avatar unavailable');
          }).then(write);
          break;
        }
        write(t('Comando desconocido. Escribe help.', 'Unknown command. Type help.'));
        break;
      case 'clear': case 'limpiar': log.replaceChildren(); break;
      case 'echo': write(arg); break;
      case 'date': case 'fecha': write(new Date().toLocaleString(en ? 'en-GB' : 'es-ES')); break;
      case 'version': write((document.querySelector('meta[name="admiranext-version"]') || {}).content || 'Admira Studio'); break;
      case 'status': case 'estado': write(t('Consola web activa', 'Web console active') + ' · ' + location.host + ' · ' + document.documentElement.lang + '\n' + location.pathname); break;
      case 'history': case 'historial': write(history.map(function (item, i) { return (i + 1) + '  ' + item; }).join('\n')); break;
      case 'open': case 'abrir':
        var path = Object.prototype.hasOwnProperty.call(sections, arg.toLowerCase()) && sections[arg.toLowerCase()];
        if (!path) { write(t('Usa open seguido de una sección de help.', 'Use open followed by a section from help.')); break; }
        location.assign(/^https:\/\//.test(path) || path[0] === '/' ? path : (en ? '/en/' : '/') + path); break;
      default: write(t('Comando desconocido. Escribe help.', 'Unknown command. Type help.'));
    }
  }
  function connectCommands(engine) {
    var actions=['proyecto','project','adaptar','recrear','importar','import','creativo','creative','creativito','crear','create','marca','brand','marcablanca','creador','creator','campana','campaign','echo','date','fecha','history','historial','open','abrir'];
    engine.registerAdapter({id:'studio',onCommand:function(command){history.push(command);if(history.length>100)history.shift();cursor=history.length;draft='';},
      verbs:actions.map(function(name){return {name:name,desc:name==='creativo'||name==='creative'?['Admirito Creativo: locución, música e importación','Admirito Creative: voice-over, music and import']:name==='creativito'?['Creativito, el asistente de diseño de Win95','Creativito, the Win95 design assistant']:[name,name],run:function(args,log,command){return executeAction(command);}};}),
      demos:['capsula','capsule','taza','creador','creator','sneakers','sneaker','next-step','nextstep','pausa','pause','reanudar','resume','siguiente','next','estado','status','stop','off',''].map(function(name){return {name:name,when:function(){return name?(!/^(pausa|pause|reanudar|resume|siguiente|next|estado|status|stop|off)$/.test(name)||!!window.CreatorDemo?.active):/\/creador(?:\/|$)|\/campanas\/next-step/.test(location.pathname);},run:function(args){return executeAction({name:'demo',args:(name?name+' ':'')+args.join(' ')});}};})});
    COMMANDS=engine.list().flatMap(function(action){return [action.name].concat(action.alias || []);});
  }
  if(window.AdmiraExperto)connectCommands(window.AdmiraExperto);else(window.AdmiraCommandAdapters || (window.AdmiraCommandAdapters=[])).push(connectCommands);
  form.addEventListener('submit',function(event){
    event.preventDefault();
    if(!window.AdmiraExperto){write(t('Cargando motor de comandos. Reintenta en un momento.','Loading command engine. Try again shortly.'));return;}
    var command=input.value;input.value='';window.AdmiraExperto.exec(command,log);
  });
  function brandIds() {
    try { if (window.AdmiraMarca) return window.AdmiraMarca.conocidas().map(function (b) { return b.id; }); } catch (_) {}
    return BRAND_SEED.slice();
  }
  // Orden sugerida (Carlos, 20-dic-2026): en Imágenes, la línea vacía propone /creativito en gris. Tabulador o → la
  // escriben, Intro la lanza y cualquier otra tecla la quita. Va encima del campo porque la piel de la suite repone su
  // propio placeholder; :placeholder-shown dice si la línea está vacía, también al moverse por el historial.
  var sugerida = document.body.dataset.page === 'imagenes' ? '/creativito' : '';
  if (sugerida) {
    var sugerencia = document.createElement('span');
    sugerencia.className = 'pf-cli-sugerencia';
    sugerencia.id = 'pf-cli-sugerencia';
    sugerencia.append(sugerida);
    var tecla = document.createElement('kbd');
    tecla.textContent = 'Tab';
    tecla.title = t('Escribir ', 'Type ') + sugerida;
    tecla.addEventListener('click', function () { aceptarSugerida(); input.focus(); });
    sugerencia.append(tecla);
    input.after(sugerencia);
    input.setAttribute('aria-description', t('Orden sugerida: ' + sugerida + '. Tabulador la escribe, Intro la lanza.', 'Suggested command: ' + sugerida + '. Tab types it, Enter runs it.'));
    var estiloS = document.createElement('style');
    estiloS.textContent = '.pf-cli .pf-cli-form{position:relative}' +
      '.pf-cli .pf-cli-sugerencia{display:none;position:absolute;top:0;bottom:0;align-items:center;gap:10px;color:#8b918d;pointer-events:none;white-space:nowrap}' +
      '.pf-cli #pf-cli-input:placeholder-shown~.pf-cli-sugerencia{display:flex}' +
      // La piel de la suite pinta su placeholder desde una capa (@layer) con !important, que gana a esta hoja: se le quita el color por su variable.
      '.pf-cli #pf-cli-input#pf-cli-input{--ax-placeholder:transparent!important}' +
      '.pf-cli #pf-cli-input#pf-cli-input::placeholder{color:transparent!important;-webkit-text-fill-color:transparent!important}' +
      '.pf-cli-sugerencia kbd{pointer-events:auto;cursor:pointer;padding:1px 6px;border:1px solid #566059;border-radius:3px;font-family:inherit;font-size:10px;line-height:1.5;color:#a5ada8}';
    document.head.append(estiloS);
    var colocar = function () {
      var c = getComputedStyle(input);
      sugerencia.style.left = input.offsetLeft + parseFloat(c.paddingLeft) + parseFloat(c.borderLeftWidth) + 'px';
      sugerencia.style.font = c.font; sugerencia.style.letterSpacing = c.letterSpacing;
    };
    var mira = new ResizeObserver(colocar);
    mira.observe(input); mira.observe(form);
    colocar();
  }
  function hayS() { return !!sugerida && !input.value; }
  function aceptarSugerida() { input.value = sugerida + ' '; input.setSelectionRange(input.value.length, input.value.length); }
  // El botón ↵ con la línea vacía también lanza la sugerida. Va en el clic: la suite lee el campo antes que este formulario.
  run.addEventListener('click', function () { if (hayS()) input.value = sugerida; });
  input.addEventListener('keydown', function (ev) {
    if (hayS() && !ev.isComposing && !ev.shiftKey && !ev.altKey && !ev.ctrlKey && !ev.metaKey) {
      if (ev.key === 'Tab' || ev.key === 'ArrowRight') { ev.preventDefault(); aceptarSugerida(); return; }
      // Intro mantenido tras otra orden no cuenta: la línea acaba de quedarse vacía.
      if (ev.key === 'Enter' && ev.repeat) { ev.preventDefault(); return; }
      if (ev.key === 'Enter') input.value = sugerida; // y sigue: el navegador envía el formulario
    }
    if (ev.key === 'Tab' && !ev.shiftKey && !ev.altKey && !ev.ctrlKey && !ev.metaKey && input.value.trim()) {
      var c = complete(input.value, brandIds(), Object.keys(sections));
      if (!c.options.length) return;
      ev.preventDefault();
      input.value = c.value;
      if (c.options.length > 1) { if (height === MIN&&!docked()) resize(expanded, false); write(c.options.join('  ')); }
      // Con /marca se trae el catálogo real para el siguiente Tab (solo al usar /marca).
      if (/^\s*\/?(?:marca|brand|marcablanca)\s/i.test(input.value)) marca().then(function (M) { if (M) M.listar().catch(function () {}); });
      return;
    }
    if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
    ev.preventDefault();
    if (cursor === history.length) draft = input.value;
    cursor = Math.max(0, Math.min(history.length, cursor + (ev.key === 'ArrowUp' ? -1 : 1)));
    input.value = cursor === history.length ? draft : history[cursor];
  });
  write(t('Admira Studio · CLI web lista. Escribe help.', 'Admira Studio · Web CLI ready. Type help.'));
  resize(MIN, false);
  sync();
})();
