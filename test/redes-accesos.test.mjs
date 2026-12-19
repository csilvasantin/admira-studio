/* Accesos al exportador a redes: de dónde sale el enlace a /publicar/ y qué dicen las páginas públicas,
 * la guía y la extensión. No toca la red. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import vm from 'node:vm';
import {createExportQueue, linajeImportado, antecesorDe, publicarHref, urlDeOrigen, webAjena} from '../adaptaciones/export-queue.js';
import {PARTS_THRESHOLD, publishAdaptation, stockPayload} from '../adaptaciones/stock-publish.mjs';
import {evaluarPieza} from '../functions/_pieza-cliente.js';
import {studioHomeForGuest} from '../functions/_studio-home.js';

const RAIZ = new URL('../', import.meta.url);
const leer = ruta => readFileSync(new URL(ruta, RAIZ), 'utf8');
const EXT = 'extensions/admira-studio-importer/';
// Los permisos de la 1.0.18: la 1.0.19 no puede pedir ni uno más.
const PERMISOS_1_0_18 = {"permissions": ["alarms", "contextMenus", "declarativeNetRequestWithHostAccess", "sidePanel", "storage"], "hosts": ["https://admira.studio/*", "https://m.youtube.com/*", "https://music.youtube.com/*", "https://www.youtube.com/*", "https://youtu.be/*"], "opcionales": []};

// ── Stock ───────────────────────────────────────────────────────────────────
for (const [ruta, lang, titulo, visor] of [
  ['stock.html', 'es', 'Publicar en redes (YouTube o LinkedIn)', 'Publicar en redes ↗'],
  ['en/stock.html', 'en', 'Publish to social media (YouTube or LinkedIn)', 'Publish to social media ↗'],
]) {
  const html = leer(ruta);
  const bloque = (nombre) => {
    const linea = html.split('\n').find(l => l.includes(`function ${nombre}(it)`));
    assert.ok(linea, `${ruta}: falta ${nombre}()`);
    return linea;
  };

  test(`${ruta}: el botón de tarjeta va detrás de «compartir» y antes de «del»`, () => {
    const compartir = html.indexOf('data-act="compartir"');
    const publicar = html.indexOf('class="stock-card-btn" data-act="publicar"');
    const borrar = html.indexOf('class="stock-card-btn danger" data-act="del"', compartir);
    assert.ok(compartir > 0 && compartir < publicar && publicar < borrar);
    const boton = html.split('\n').find(l => l.includes('class="stock-card-btn" data-act="publicar"'));
    assert.match(boton, /\$\{sePublica\(it\) \?/);
    assert.ok(boton.includes(`title="${titulo}"`));
    assert.match(boton, /aria-label="/);
  });

  test(`${ruta}: solo vídeo e imagen, y la dirección lleva el id codificado y el idioma`, () => {
    const sandbox = {displayType: it => it.type};
    vm.createContext(sandbox);
    vm.runInContext(bloque('sePublica') + bloque('publicarHref'), sandbox);
    assert.equal(sandbox.sePublica({id: 'a', type: 'video'}), true);
    assert.equal(sandbox.sePublica({id: 'a', type: 'image'}), true);
    assert.equal(sandbox.sePublica({id: 'a', type: 'audio'}), false);
    assert.equal(sandbox.sePublica({type: 'video'}), false);
    assert.equal(sandbox.sePublica(null), false);
    assert.equal(sandbox.publicarHref({id: 'a&b=1'}), `https://admira.studio/publicar/?pieza=a%26b%3D1&lang=${lang}`);
  });

  test(`${ruta}: se abre en pestaña nueva sin acceso a la de origen, desde la tarjeta y desde el visor`, () => {
    assert.match(html, /dataset\.act === 'publicar'\) \{ e\.preventDefault\(\); if \(sePublica\(item\)\) window\.open\(publicarHref\(item\), '_blank', 'noopener'\); \}/);
    const enlace = html.split('\n').find(l => l.includes('<a class="btn" data-act="publicar"'));
    assert.match(enlace, /sePublica\(it\)/);
    assert.match(enlace, /href="\$\{escAttr\(publicarHref\(it\)\)\}" target="_blank" rel="noopener"/);
    assert.ok(enlace.includes(visor));
  });
}

// ── Adaptador ───────────────────────────────────────────────────────────────
// DOM mínimo: la cola solo crea nodos, les pone propiedades y los anida.
class Nodo {
  constructor(tag) { this.tag = tag; this.hijos = []; this.dataset = {}; this.classList = {toggle() {}}; this.partes = {}; }
  append(...n) { this.hijos.push(...n); }
  replaceChildren(...n) { this.hijos = n; }
  setAttribute() {}
  querySelector(s) { return this.partes[s] ||= new Nodo(s); }
  todos() { return this.hijos.flatMap(h => [h, ...h.todos()]); }
}
function filaDe(datos, en = false) {
  const previo = globalThis.document, body = new Nodo('body');
  globalThis.document = {createElement: tag => new Nodo(tag), body};
  try {
    const cola = createExportQueue({engine: {}, t: (es, ingles) => en ? ingles : es});
    const item = cola.addReady({label: 'A', sub: 'b'}, []);
    Object.assign(item, datos); // como hace saveOne() al volver del Stock…
    cola.note(item, '');        // …y repinta la fila
    return cola.el.partes['.eq-list'].todos();
  } finally { globalThis.document = previo; }
}

test('la cola enlaza cada pieza guardada con su id real', () => {
  const nodos = filaDe({stock: {items: [{id: 'id 1', num: 12}, {id: 'id2'}]}});
  const enlaces = nodos.filter(n => /eq-publicar/.test(n.className || ''));
  assert.deepEqual(enlaces.map(a => a.textContent), ['Publicar #12', 'Publicar']);
  assert.equal(enlaces[0].href, 'https://admira.studio/publicar/?pieza=id%201&lang=es');
  assert.ok(enlaces.every(a => a.target === '_blank' && a.rel === 'noopener'));
  const en = filaDe({stock: {items: [{id: 'x', num: 3}]}}, true).find(n => /eq-publicar/.test(n.className || ''));
  assert.equal(en.textContent, 'Publish #3');
  assert.match(en.href, /&lang=en$/);
});

test('si el origen es importado, la cola lo dice y no enlaza', () => {
  for (const [en, texto] of [[false, 'Origen importado: no se puede publicar en redes'], [true, 'Imported source: it cannot be published to social media']]) {
    const nodos = filaDe({importado: true, stock: {items: [{id: 'x', num: 3}]}}, en);
    assert.equal(nodos.filter(n => /eq-publicar/.test(n.className || '')).length, 0);
    assert.equal(nodos.find(n => /eq-importado/.test(n.className || '')).textContent, texto);
  }
});

test('sin pieza guardada no hay enlace ni aviso', () => {
  const nodos = filaDe({importado: true});
  assert.ok(nodos.length > 0, 'la fila se ha pintado');
  assert.equal(nodos.filter(n => /eq-publicar|eq-importado/.test(n.className || '')).length, 0);
});

test('el linaje importado se sigue hasta el original, sin bucles', () => {
  const piezas = {
    yt: {id: 'yt', motor: 'yt-dlp'}, hija: {id: 'hija', motor: 'Adaptador', externalRef: 'yt'},
    nieta: {id: 'nieta', motor: 'Adaptador', prompt: 'Adaptación · origen hija · 9:16'},
    a: {id: 'a', externalRef: 'b'}, b: {id: 'b', externalRef: 'a'},
    web: {id: 'web', motor: 'adaptador', prompt: 'Adaptación · origen https://www.youtube.com/watch?v=x · formato 9:16'},
    casa: {id: 'casa', motor: 'adaptador', prompt: 'Adaptación · origen https://stock.admira.store/stock/x/v.mp4 · formato 9:16'},
    propia: {id: 'propia', motor: 'Seedance'}, huerfana: {id: 'huerfana', externalRef: 'no-esta'},
  };
  const por = id => piezas[id];
  assert.equal(antecesorDe(piezas.nieta), 'hija');
  assert.equal(antecesorDe(piezas.propia), null);
  for (const id of ['yt', 'hija', 'nieta', 'web']) assert.equal(linajeImportado(piezas[id], por), true, id);
  for (const id of ['a', 'propia', 'huerfana', 'casa']) assert.equal(linajeImportado(piezas[id], por), false, id);
  for (const motor of ['Telegram Import', 'Pixeria Import', 'import']) assert.equal(linajeImportado({id: 'x', motor}), true, motor);
  assert.equal(linajeImportado(null), false);
  assert.match(publicarHref('x', 'fr'), /lang=es$/);
});

// ── Origen de lo adaptado ───────────────────────────────────────────────────
const VIDEO_WEB = 'https://www.youtube.com/watch?v=abc123&t=4', VIDEO_GUARDADO = 'https://www.youtube.com/watch?v=abc123';
// Lo que publishAdaptation manda al Stock, sin red. Pasa del límite de base64 para no necesitar FileReader.
async function enviadoAlStock(meta, extra = null) {
  const blob = new Blob([new Uint8Array(PARTS_THRESHOLD + 1)], {type: 'video/mp4'});
  let enviado = null;
  const fetch = async (ruta, init) => {
    if (ruta.endsWith('/start')) return Response.json({ok: true, key: 'uploads/k', uploadId: 'u', partSize: blob.size});
    if (ruta.includes('/part?')) return Response.json({etag: 'e', partNumber: 1});
    if (ruta.endsWith('/complete')) return Response.json({ok: true, size: blob.size});
    enviado = JSON.parse(init.body);
    return Response.json({ok: true, id: '1797000000009-zzzzzz', num: 9});
  };
  assert.equal((await publishAdaptation(blob, {title: 'Clip · 9:16', format: '9:16', width: 1080, height: 1920, duration: 12, client: {id: 'starbucks'}, ...meta}, extra, {fetch})).ok, true);
  return enviado;
}
// La misma pieza como la lee la ventana: con la regla de verdad del servidor.
const evaluada = enviado => {
  const id = '1797000000009-zzzzzz';
  return evaluarPieza([{...enviado, id, num: 9, url: `https://stock.admira.store/stock/${id}/v.mp4`}], id, 'starbucks');
};

test('lo adaptado desde la caja 2 dice en el Stock de qué web viene y el servidor no deja publicarlo', async () => {
  const file = new File(['x'], 'clip.mp4', {lastModified: 5});
  const originUrl = urlDeOrigen({file, origen: 'archivo'}, {file, url: VIDEO_WEB});
  assert.equal(originUrl, VIDEO_GUARDADO);
  const enviado = await enviadoAlStock({originId: null, originUrl});
  assert.equal(enviado.prompt, `Adaptación · origen ${VIDEO_GUARDADO} · formato 9:16 · 1080×1920 · cliente starbucks`);
  assert.deepEqual([evaluada(enviado).publicable, evaluada(enviado).motivo], [false, 'pieza-importada']);
  // El paquete por estanco sustituye etiquetas, referencia y comentario: el origen tiene que sobrevivir.
  const paquete = await enviadoAlStock({originId: null, originUrl, client: null}, {tags: ['starbucks'], externalRef: 'pixeria:starbucks:sha256-0123456789abcdef:9:16', comment: ''});
  assert.equal(evaluada(paquete).motivo, 'pieza-importada');
});

test('los ficheros del equipo y las piezas del Stock se guardan igual que antes', async () => {
  const meta = {title: 'T', format: '9:16', width: 1080, height: 1920, duration: 12, client: null, size: 1048576, base64: 'x'};
  const local = new File(['x'], 'mio.mp4', {lastModified: 5}), importado = new File(['xy'], 'mio.mp4', {lastModified: 5});
  assert.equal(urlDeOrigen({file: local, origen: 'archivo'}, {file: importado, url: VIDEO_WEB}), null, 'otro archivo, aunque antes se importara uno');
  assert.equal(urlDeOrigen({url: 'https://stock.admira.store/stock/x/v.mp4', origen: 'stock'}, null), null);
  assert.equal(urlDeOrigen(null, undefined), null);
  for (const originUrl of [undefined, null]) {
    assert.deepEqual(stockPayload({...meta, originId: null, originUrl}), stockPayload({...meta, originId: null}));
    assert.match(stockPayload({...meta, originId: null, originUrl}).prompt, /^Adaptación · origen archivo local · formato 9:16/);
    assert.match(stockPayload({...meta, originId: 'id-1', originUrl}).prompt, /^Adaptación · origen id-1 · formato 9:16/);
  }
  assert.equal(evaluada(await enviadoAlStock({originId: null, originUrl: null})).publicable, true);
});

test('un enlace directo pegado cuenta como web ajena, y un archivo se reconoce aunque el navegador lo copie', () => {
  assert.equal(urlDeOrigen({url: 'https://ejemplo.test/v.mp4', origen: 'url'}, null), 'https://ejemplo.test/v.mp4');
  assert.equal(urlDeOrigen({url: 'blob:https://admira.studio/1', origen: 'url'}, null), null);
  // El prompt es público: un enlace privado no puede llevar allí su clave ni su firma.
  assert.equal(urlDeOrigen({url: 'https://ana:clave@cliente.ejemplo.test/privado/master.mp4?X-Amz-Signature=f1#t=3', origen: 'url'}, null),
    'https://cliente.ejemplo.test/privado/master.mp4');
  assert.equal(urlDeOrigen({url: 'https://www.youtube.com/watch?v=abc-_1&si=rastreo', origen: 'url'}, null), 'https://www.youtube.com/watch?v=abc-_1');
  const original = new File(['x'], 'a.mp4', {lastModified: 5}), copia = new File(['x'], 'a.mp4', {lastModified: 5});
  assert.equal(urlDeOrigen({file: copia}, {file: original, url: VIDEO_WEB}), VIDEO_GUARDADO);
});

test('el Adaptador y el servidor llaman «otra web» a las mismas direcciones', () => {
  for (const url of [VIDEO_WEB, 'http://ejemplo.test/a.mp4', 'https://stock.admira.store/a.mp4', 'https://www.admiranext.com/a.mp4', 'https://admira.store.malo.es/a.mp4', 'https://miadmira.store/a.mp4']) {
    const {motivo} = evaluada({...stockPayload({title: 'T', format: '9:16', width: 1080, height: 1920, duration: 12, size: 1, originUrl: url})});
    assert.equal(webAjena(url), motivo === 'pieza-importada', url);
  }
  for (const nada of ['', null, undefined, 'archivo', 'ftp://ejemplo.test/a']) assert.equal(webAjena(nada), false);
});

test('el Adaptador guarda el id de la pieza y de dónde salió la fuente', () => {
  const js = leer('adaptaciones/adaptaciones.js');
  assert.match(js, /import \{[^}]*linajeImportado[^}]*\} from '\.\/export-queue\.js\?v=[\w-]+'/);
  assert.match(js, /item\.stock\.items\.push\(\{id:result\.id,num:result\.num\}\)/);
  assert.match(js, /const urlOrigen = urlDeOrigen\(extra, window\.PixeriaImportar\?\.ultimo\);/);
  assert.match(js, /url:urlOrigen,importado:webAjena\(urlOrigen\)/);
  // Los dos sitios que guardan adaptaciones lo pasan: la cola y el paquete por estanco.
  assert.match(js, /originId:item\.origin\.id,originUrl:item\.origin\.url,/);
  assert.match(js, /originId: p\.fuente\.id, originUrl: p\.fuente\.urlOrigen,/);
});

// ── Portada sin sesión ──────────────────────────────────────────────────────
for (const [url, lang, textos, enlaces] of [
  ['https://admira.studio/', 'es', ['YouTube', 'LinkedIn', 'desconectar'], ['/privacidad.html', '/terminos.html']],
  ['https://admira.studio/en/', 'en', ['YouTube', 'LinkedIn', 'disconnect'], ['/en/privacy.html', '/en/terms.html']],
]) test(`la portada sin sesión (${lang}) explica la conexión y enlaza privacidad y términos`, async () => {
  const login = '/auth/login?return_to=%2F';
  const r = studioHomeForGuest(new Request(url, {headers: {accept: 'text/html'}}), new Response(null, {status: 302, headers: {location: login}}));
  assert.ok(r, 'debe dar la portada');
  const html = await r.text();
  assert.match(html, new RegExp(`<html lang="${lang}"`));
  for (const t of textos) assert.ok(html.includes(t), t);
  for (const href of enlaces) {
    assert.ok(html.includes(`href="${href}"`), href);
    assert.ok(existsSync(new URL('.' + href, RAIZ)), `${href} existe`);
  }
});

// ── Páginas legales ─────────────────────────────────────────────────────────
const YT = 'https://www.youtube.com/t/terms', GOOGLE = 'https://www.google.com/policies/privacy', PERMISOS = 'https://myaccount.google.com/permissions';
for (const [ruta, lang, otra] of [
  ['privacidad.html', 'es', '/en/privacy.html'], ['en/privacy.html', 'en', '/privacidad.html'],
  ['terminos.html', 'es', '/en/terms.html'], ['en/terms.html', 'en', '/terminos.html'],
]) test(`${ruta}: es pública, bilingüe y navegable`, () => {
  const html = leer(ruta);
  assert.match(html, new RegExp(`<html lang="${lang}"`));
  // La verja del navegador mandaría al login a quien revisa la aplicación sin cuenta.
  assert.doesNotMatch(html, /\/auth-gate\.js\?|gate-locked|GATE-INICIO/);
  assert.match(html, /\/assets\/site-nav\.js\?v=/);
  assert.match(html, new RegExp(`class="lang-toggle" href="${otra}"`));
  assert.match(html, new RegExp(`rel="canonical" href="https://www\\.admira\\.studio/${ruta}"`));
  for (const a of html.match(/<a [^>]*target="_blank"[^>]*>/g) || []) assert.match(a, /rel="[^"]*noopener/);
  assert.match(html, /mailto:hola@admiranext\.com/);
  assert.equal((html.match(/<main\b/g) || []).length, 1);
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
});

test('la privacidad dice qué se guarda de las redes y cómo retirar el permiso', () => {
  for (const [ruta, ancla, frases] of [
    ['privacidad.html', 'redes', ['servicios de la API de YouTube', 'cifrado', '«Desconectar»', '7 días', 'Uso Limitado']],
    ['en/privacy.html', 'social', ['YouTube API Services', 'encrypted', '“Disconnect”', '7 days', 'Limited Use']],
  ]) {
    const html = leer(ruta);
    assert.ok(html.includes(`id="${ancla}"`));
    for (const url of [YT, GOOGLE, PERMISOS, 'https://www.linkedin.com/legal/privacy-policy']) assert.ok(html.includes(`href="${url}"`), `${ruta}: ${url}`);
    for (const f of frases) assert.ok(html.includes(f), `${ruta}: ${f}`);
  }
});

test('los términos aceptan los de YouTube y avisan de que son un borrador', () => {
  for (const [ruta, borrador, privacidad] of [
    ['terminos.html', 'pendiente de revisión legal', '/privacidad.html#redes'],
    ['en/terms.html', 'pending legal review', '/en/privacy.html#social'],
  ]) {
    const html = leer(ruta);
    assert.ok(html.includes(`href="${YT}"`));
    assert.ok(html.includes('href="https://www.linkedin.com/legal/user-agreement"'));
    assert.ok(html.includes(borrador));
    assert.ok(html.includes(`href="${privacidad}"`));
  }
});

// ── Guía ────────────────────────────────────────────────────────────────────
test('la guía da las direcciones y los secretos que usa el código, sin ningún valor', () => {
  const guia = leer('docs/exportador-redes.md');
  for (const red of ['youtube', 'linkedin']) assert.match(guia, new RegExp(`^\\s*https://admira\\.studio/api/redes/${red}/callback$`, 'm'));
  const codigo = readdirSync(new URL('functions/', RAIZ)).filter(f => /^_redes.*\.js$/.test(f)).map(f => leer('functions/' + f)).join('\n');
  const usados = new Set(codigo.match(/\bREDES_(?:CLAVE_V1|PILOTO|(?:YOUTUBE|LINKEDIN)_CLIENT_(?:ID|SECRET))\b/g));
  assert.equal(usados.size, 6);
  for (const nombre of usados) assert.ok(guia.includes(`pages secret put ${nombre} --project-name admira-studio`), nombre);
  for (const permiso of ['youtube.upload', 'youtube.readonly', 'w_member_social']) assert.ok(guia.includes(permiso), permiso);
  assert.ok(guia.includes('commercial:<id>') && guia.includes('`editor`'));
  // Se sirve en público: ni claves, ni tokens, ni ids de cliente de Google.
  assert.doesNotMatch(guia, /GOCSPX-|\bya29\.|\bAIza|apps\.googleusercontent\.com|REDES_[A-Z_0-9]+\s*=\s*\S|[A-Za-z0-9+/]{43}=/);
});

test('la guía dice lo que hay que saber antes del piloto y en una baja', () => {
  const guia = leer('docs/exportador-redes.md'), seccion = titulo => guia.split(`\n### ${titulo}\n`)[1]?.split(/\n##/)[0] || '';
  assert.match(seccion('Antes de abrir a clientes: requisito previo del Stock'), /No pongas en `REDES_PILOTO` a ningún cliente/);
  // La guía y el repositorio son públicos: el requisito se dice, cómo saltárselo no.
  assert.doesNotMatch(guia, /stock-publish|stock-upload|api\.admira\.store|sin (?:tener )?cuenta|sin credencial/i);
  const mirar = seccion('Qué mirar en el piloto');
  assert.equal((mirar.match(/^- \[ \] /gm) || []).length, 7);
  for (const duda of ['`Location`', '`openid`', 'Visibilidad', 'sin texto', '403', 'autoservicio', '`Origin`']) assert.ok(mirar.includes(duda), duda);
  assert.match(seccion('Baja de una persona'), /Quitar solo la casilla `pixeria`[\s\S]*no basta/);
  assert.match(guia, /proyecto comercial en\s+admiranext\.com con el mismo id/);
});

test('la privacidad no promete más de lo que hace: quién ve las cuentas y qué pasa con el permiso', () => {
  for (const [ruta, frases] of [['privacidad.html', ['Los administradores de Admira Studio pueden ver qué cuentas', 'aunque ya no gestiones ese cliente']],
    ['en/privacy.html', ['Admira Studio administrators can see which accounts', 'even if you no longer manage that client']]]) {
    for (const f of frases) assert.ok(leer(ruta).includes(f), `${ruta}: ${f}`);
  }
});

test('la guía del canal de Admira ya no repite la cuota ni el bloqueo antiguos', () => {
  const guia = leer('docs/youtube-compartir.md');
  assert.match(guia, /100 subidas al día por proyecto/);
  assert.match(guia, /ya no quedan bloqueados en privado/);
  assert.doesNotMatch(guia, /~6 subidas|cuesta \*\*1600|visor \(lightbox\)/);
  assert.ok(guia.includes('exportador-redes.md'));
});

// ── Sincronización con Pixeria ──────────────────────────────────────────────
test('marca.json protege del sync todo lo que es propio del exportador', () => {
  const {propios} = JSON.parse(leer('marca.json'));
  const protegido = ruta => propios.some(p => p.endsWith('/') ? ruta.startsWith(p) : ruta === p);
  const propias = [
    ...readdirSync(new URL('functions/', RAIZ)).filter(f => /^_(redes.*|pieza-cliente)\.js$/.test(f)).map(f => 'functions/' + f),
    ...readdirSync(new URL('assets/', RAIZ)).filter(f => f.startsWith('publicar-redes')).map(f => 'assets/' + f),
    ...readdirSync(new URL('functions/api/redes/', RAIZ)).map(f => 'functions/api/redes/' + f),
    'publicar/index.html', 'terminos.html', 'en/terms.html', 'privacidad.html', 'en/privacy.html', 'docs/exportador-redes.md', 'functions/_studio-home.js',
  ];
  for (const ruta of propias) assert.ok(protegido(ruta), `${ruta} no está en «propios»`);
  assert.equal(new Set(propios).size, propios.length, 'sin repetidos');
});

test('/publicar/ consta como página sin navegación común, con su motivo', () => {
  const e = JSON.parse(leer('test/studio-page-exceptions.json'))['publicar/index.html'];
  assert.equal(e.kind, 'publish-surface');
  assert.ok(e.reason.length > 40);
});

// ── Extensión 1.0.19 ────────────────────────────────────────────────────────
test('la extensión 1.0.19 no pide ningún permiso nuevo', () => {
  const m = JSON.parse(leer(EXT + 'manifest.json'));
  assert.equal(m.version, '1.0.19');
  assert.deepEqual([...m.permissions].sort(), PERMISOS_1_0_18.permissions);
  assert.deepEqual([...(m.host_permissions || [])].sort(), PERMISOS_1_0_18.hosts);
  assert.deepEqual([...(m.optional_permissions || []), ...(m.optional_host_permissions || [])].sort(), PERMISOS_1_0_18.opcionales);
  assert.ok(m.description.length <= 132, 'límite de la Chrome Web Store');
  assert.match(leer('scripts/package-importer.py'), /manifest\['version'\] == '1\.0\.19'/);
  for (const doc of ['CHANGELOG.md', 'README.md', 'support.html', 'privacy.html']) assert.match(leer(EXT + doc), /1\.0\.19/, doc);
});

test('release.json sigue siendo el de la versión publicada', () => {
  assert.notEqual(JSON.parse(leer(EXT + 'release.json')).version, '1.0.19');
});

test('el panel tiene «Exportar a redes» como enlace a una pestaña nueva, en ES y ENG', () => {
  const enlace = /<a\b[^>]*id="exportSocial"[^>]*>[\s\S]*?<\/a>/.exec(leer(EXT + 'sidepanel.html'))?.[0];
  assert.ok(enlace);
  assert.match(enlace, /href="https:\/\/admira\.studio\/publicar\/\?lang=es" target="_blank" rel="noopener"/);
  assert.doesNotMatch(enlace, /\shidden[\s>]/);
  assert.ok(enlace.includes('Exportar a redes'));

  const js = leer(EXT + 'sidepanel.js');
  const funcion = /function renderInterfaceLanguage\(\) \{[\s\S]*?\n\}/.exec(js)[0];
  for (const lang of ['es', 'en']) {
    const elemento = () => ({setAttribute(k, v) { this[k] = v; }, style: {}, dataset: {}, classList: {toggle() {}}});
    const exportar = elemento();
    const sandbox = {
      AdmiraI18n: {getLanguage: () => lang}, languageButton: elemento(),
      document: {documentElement: {}, getElementById: id => id === 'exportSocial' ? exportar : elemento(), querySelectorAll: () => []},
    };
    vm.createContext(sandbox);
    vm.runInContext(funcion + ';renderInterfaceLanguage();', sandbox);
    assert.equal(exportar.href, `https://admira.studio/publicar/?lang=${lang}`);
  }

  // Cada texto del botón tiene su traducción.
  const mensajes = {}, comun = {AdmiraI18n: {register: m => Object.assign(mensajes, m), ready: Promise.resolve(), getLanguage: () => 'en', subscribe() {}, t: x => x}, URL};
  vm.createContext(comun);
  vm.runInContext(leer(EXT + 'i18n-common.js'), comun);
  assert.equal(mensajes['Exportar a redes'], 'Export to social media');
  for (const texto of [/<small>(.*?)<\/small>/, /title="(.*?)"/].map(r => r.exec(enlace)[1])) assert.ok(mensajes[texto], texto);
});
