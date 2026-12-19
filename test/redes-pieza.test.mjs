/* De quién es una pieza del Stock y si se puede publicar (functions/_pieza-cliente.js).
 *
 * La prueba de paridad ejecuta el assets/cliente-activo.js de verdad y compara. Para pasarla además por
 * el índice real, descargado aparte (no se guarda en el repo):
 *   REDES_INDICE=/ruta/index.json node --test test/redes-pieza.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as P from '../functions/_pieza-cliente.js';

const leer = ruta => fs.readFileSync(new URL(ruta, import.meta.url), 'utf8');
const MAPEO = JSON.parse(leer('../data/clientes-mapeo.json'));

// Ids con la forma de los del Stock: 13 cifras, guion y seis caracteres.
const id = n => `${1790000000000 + n}-aaa${String(n).padStart(3, '0')}`;
const huella = n => String(n).padStart(64, '0');
const pieza = (n, extra = {}) => {
  const propio = extra.id || id(n);
  return {id: propio, num: n, type: 'video', motor: 'grok-imagine-video', prompt: 'Una taza de café', title: `Pieza ${n}`, comment: null, tags: [],
    mime: 'video/mp4', url: `https://stock.admira.store/stock/${propio}/asset.mp4?v=1000`, thumbnail: `https://stock.admira.store/stock/${propio}/poster.jpg?v=9`,
    poster: `https://api.admira.store/stock/poster/${propio}`, ancho: null, alto: null, externalRef: null, contentHash: huella(n),
    createdAt: new Date(1790000000000 + n * 1000).toISOString(), ...extra};
};
const motivo = (items, n, cliente = 'starbucks') => P.evaluarPieza(items, id(n), cliente).motivo;

// ---------------------------------------------------------------------------------------------
// Índice

test('cargarIndice pide el índice del Stock y devuelve sus piezas', async () => {
  const llamadas = [];
  const items = await P.cargarIndice(async (url, init) => {
    llamadas.push({url, init});
    return Response.json({items: [pieza(1), null, {title: 'sin id'}], total: 3});
  });
  assert.deepEqual(items.map(i => i.id), [id(1)]);
  assert.equal(llamadas[0].url, 'https://stock.admira.store/stock/index.json');
  assert.equal(llamadas[0].init.redirect, 'manual');
});

test('cargarIndice: cualquier avería del Stock es reintentable, nunca un índice vacío', async () => {
  const averias = {
    'sin conexión': async () => { throw new TypeError('fetch failed'); },
    'error 500': async () => new Response('x', {status: 500}),
    'redirección': async () => new Response(null, {status: 302, headers: {location: 'https://otro.test/'}}),
    'no es JSON': async () => new Response('<html>'),
    'sin items': async () => Response.json({total: 0}),
    'vacío': async () => Response.json({items: []}),
  };
  for (const [nombre, f] of Object.entries(averias)) {
    await assert.rejects(P.cargarIndice(f), e => e.codigo === 'stock-no-disponible' && e.clase === 'reintentar', nombre);
  }
});

// ---------------------------------------------------------------------------------------------
// Origen (E13)

test('lo importado no se publica, se llame como se llame el importador', () => {
  for (const motor of ['yt-dlp', 'yt-dlp+traduccion-local-es', 'Telegram Import', 'Pixeria Import', 'import']) {
    assert.equal(motivo([pieza(1, {motor})], 1), 'pieza-importada', motor);
  }
  // «import» solo cuenta entero: no es lo mismo que una palabra que lo contiene.
  assert.equal(motivo([pieza(1, {motor: 'important-model'})], 1), null);
});

test('un derivado de lo importado tampoco, por cualquiera de los enlaces que deja el Adaptador', () => {
  const importada = pieza(1, {motor: 'yt-dlp', externalRef: 'url-abc'});
  const enlaces = {
    externalRef: {externalRef: id(1)},
    'externalRef con el id dentro': {externalRef: `pixeria:altadis:stock-${id(1)}:cliente-01`},
    'la misma referencia': {externalRef: 'url-abc'},
    'huella transform': {externalRef: `transform-v1-${huella(1)}-adaptar-video-horizontal`},
    'etiqueta par-': {tags: ['adaptación', `par-${id(1)}`]},
    prompt: {prompt: `Adaptación · origen ${id(1)} · formato 9:16`},
    'mención en el comentario': {comment: `Derivado H.264 de Stock 1 (${id(1)}) para el TPV`},
  };
  for (const [nombre, extra] of Object.entries(enlaces)) {
    assert.equal(motivo([importada, pieza(2, {motor: 'adaptador', ...extra})], 2), 'pieza-importada', nombre);
  }
});

test('el linaje se sigue varios saltos y no se pierde en un ciclo', () => {
  const cadena = [pieza(1, {motor: 'yt-dlp'}), pieza(2, {externalRef: id(1)}), pieza(3, {externalRef: id(2)}), pieza(4, {externalRef: id(3)})];
  assert.equal(motivo(cadena, 4), 'pieza-importada');
  const ciclo = [pieza(1, {externalRef: id(2)}), pieza(2, {externalRef: id(1)}), pieza(3, {externalRef: id(1)})];
  for (const n of [1, 2, 3]) assert.equal(motivo(ciclo, n), null, `ciclo visto desde la ${n}`);
});

test('más de 10 saltos no se da por bueno: origen desconocido', () => {
  const cadena = largo => Array.from({length: largo + 1}, (_, i) => pieza(i + 1, i ? {externalRef: id(i)} : {}));
  assert.equal(motivo(cadena(10), 11), null);
  assert.equal(motivo(cadena(11), 12), 'origen-desconocido');
});

test('si el origen ya no está en el Stock no se sabe qué era', () => {
  const casos = {
    externalRef: {externalRef: id(9)},
    prompt: {prompt: `Adaptación · origen ${id(9)} · formato 16:9`},
    'auto-': {externalRef: 'auto-0123456789abcdef0123'},
    etiqueta: {tags: [`par-${id(9)}`]},
    huella: {externalRef: `transform-v1-${huella(99)}-adaptar-video-horizontal`},
  };
  for (const [nombre, extra] of Object.entries(casos)) assert.equal(motivo([pieza(1, extra)], 1), 'origen-desconocido', nombre);
  // También si falta el origen del origen.
  assert.equal(motivo([pieza(1, {externalRef: id(9)}), pieza(2, {externalRef: id(1)})], 2), 'origen-desconocido');
});

test('las referencias que no son ids cuentan como creación propia', () => {
  for (const externalRef of ['starbucks-gdg51-seven-20261015:r6', 'creator-0a1b2c', 'encargo-4365', 'sync-preview:campaña:r8']) {
    assert.equal(motivo([pieza(1, {motor: 'adaptador', externalRef, prompt: `Adaptación · origen ${externalRef} · formato 16:9`})], 1), null, externalRef);
  }
  assert.equal(motivo([pieza(1, {motor: 'adaptador', prompt: 'Adaptación · origen archivo local · formato 16:9'})], 1), null);
  // La referencia a sí misma (los «auto-…») y la mención de un id que no existe en un texto libre no bloquean.
  const auto = 'auto-0123456789abcdef0123';
  assert.equal(P.evaluarPieza([pieza(1, {id: auto, externalRef: auto})], auto, 'starbucks').motivo, null);
  assert.equal(motivo([pieza(1, {comment: `Sustituye a ${id(9)}`})], 1), null);
});

test('una pieza que declara haber salido de otra web es importada aunque el motor sea de la casa', () => {
  const casos = {
    'cápsula con fragmento ajeno': {motor: 'cápsula', capsuleSource: {sourceUrl: 'https://www.youtube.com/shorts/xxxx', credit: 'Vídeo: Otro'}},
    'doblaje de un vídeo ajeno': {motor: 'elevenlabs-dubbing', prompt: 'https://www.youtube.com/watch?v=xxxx'},
    'recorte subido a mano': {motor: 'local', comment: 'Cabecera corta. Origen: https://youtu.be/xxxx (1:21)'},
  };
  for (const [nombre, extra] of Object.entries(casos)) assert.equal(motivo([pieza(1, extra)], 1), 'pieza-importada', nombre);
  // Una web citada al pasar o una dirección de la casa no.
  assert.equal(motivo([pieza(1, {comment: 'Norma: https://www.iso.org/standard/3601.html'})], 1), null);
  assert.equal(motivo([pieza(1, {prompt: 'https://admira.studio/assets/taza.png'})], 1), null);
  // La cápsula de texto habla de un libro; el vídeo hecho con ella es propio.
  const libro = pieza(1, {type: 'capsula', mime: 'text/plain', motor: 'Disney · Grok', prompt: 'https://libros.test/uno'});
  assert.equal(motivo([libro, pieza(2, {externalRef: `capsula:${id(1)}`})], 2), null);
});

test('un fichero importado, descargado y vuelto a subir como propio sigue siendo importado', () => {
  const items = [pieza(1, {motor: 'yt-dlp', contentHash: huella(7)}), pieza(2, {motor: 'local', contentHash: huella(7)}), pieza(3, {externalRef: id(2)})];
  assert.equal(motivo(items, 2), 'pieza-importada');
  assert.equal(motivo(items, 3), 'pieza-importada');
});

test('origenPublicable decide sola la regla de origen', () => {
  const items = [pieza(1, {motor: 'yt-dlp'}), pieza(2)];
  assert.deepEqual(P.origenPublicable(items, items[0]), {ok: false, motivo: 'pieza-importada'});
  assert.deepEqual(P.origenPublicable(items, items[1]), {ok: true, motivo: null});
});

test('origenVerificado es siempre false: el Stock no dice quién subió la pieza', () => {
  // El motor, el texto y las etiquetas los escribe quien sube la pieza: no prueban de quién es.
  const items = [pieza(1, {motor: 'local'}), pieza(2, {externalRef: id(1)}), pieza(3),
    pieza(4, {motor: 'adaptador', title: 'Campaña Starbucks Navidad', tags: ['starbucks'], comment: 'Texto de cualquiera'})];
  for (const n of [1, 2, 3, 4]) assert.equal(P.evaluarPieza(items, id(n), 'starbucks').origenVerificado, false, String(n));
  assert.equal(motivo(items, 1), null); // se admite, con la certificación de quien publica
});

// ---------------------------------------------------------------------------------------------
// Cliente

const de = (extra, cliente) => motivo([pieza(1, extra)], 1, cliente);
const AJENA = 'pieza-de-otro-cliente';

test('cada pieza solo se publica por su cliente; la genérica, por cualquiera', () => {
  assert.equal(de({tags: ['starbucks']}, 'starbucks'), null);
  assert.equal(de({tags: ['starbucks']}, 'altadis'), AJENA);
  assert.equal(de({title: 'Café Starbucks'}, 'jti'), AJENA);
  assert.equal(de({}, 'altadis'), null);
  assert.equal(de({tags: ['admira']}, 'altadis'), null);
  assert.equal(de({tags: ['altadis', 'jti']}, 'altadis'), AJENA, 'ambigua');
});

test('admira tampoco publica lo de un cliente, aunque en la web lo vea todo', () => {
  assert.equal(de({tags: ['starbucks']}, 'admira'), AJENA);
  assert.equal(de({tags: ['alsea']}, 'admira'), AJENA);
  assert.equal(de({}, 'admira'), null);
});

test('lo marcado solo con un grupo vale para sus miembros', () => {
  for (const cliente of ['starbucks', 'starbucks-mexico']) assert.equal(de({tags: ['alsea']}, cliente), null, cliente);
  assert.equal(de({tags: ['alsea']}, 'jti'), AJENA);
  assert.equal(de({tags: ['alsea', 'starbucks']}, 'starbucks-mexico'), AJENA, 'manda el cliente concreto');
});

test('el cliente se hereda del origen: una adaptación sin etiquetas no se vuelve genérica', () => {
  const items = [pieza(1, {tags: ['altadis']}), pieza(2, {externalRef: id(1)}), pieza(3, {externalRef: id(1), tags: ['jti']})];
  assert.equal(motivo(items, 2, 'altadis'), null);
  assert.equal(motivo(items, 2, 'starbucks'), AJENA);
  assert.equal(P.evaluarPieza(items, id(2), 'altadis').sugerido, 'altadis');
  for (const cliente of ['altadis', 'jti']) assert.equal(motivo(items, 3, cliente), AJENA, cliente);
  // Dos hermanas: que una adaptación del mismo vídeo genérico sea de otro cliente no estropea ésta.
  const hermanas = [pieza(1), pieza(2, {externalRef: id(1), tags: ['starbucks']}), pieza(3, {externalRef: id(1), tags: ['altadis']})];
  assert.equal(motivo(hermanas, 2), null);
  // Un origen marcado solo con Alsea no queda tapado por la etiqueta de otro cliente.
  assert.equal(motivo([pieza(1, {tags: ['alsea']}), pieza(2, {externalRef: id(1), tags: ['jti']})], 2, 'jti'), AJENA);
});

test('sin cliente, con uno sin mapear o con un cliente desconocido en la pieza no se publica', () => {
  for (const nadie of [null, undefined, '']) assert.equal(P.evaluarPieza([pieza(1)], id(1), nadie).motivo, 'falta-cliente');
  for (const raro of ['sneakers-store', '__proto__', 'constructor']) assert.equal(de({}, raro), 'cliente-sin-mapear', raro);
  const de365 = P.evaluarPieza([pieza(1, {catalogo: {cliente: '365'}})], id(1), 'starbucks');
  assert.deepEqual([de365.motivo, de365.generica, de365.sugerido], [AJENA, false, null]);
});

test('sugerido y generica', () => {
  const ver = extra => { const p = P.evaluarPieza([pieza(1, extra)], id(1), null); return [p.sugerido, p.generica]; };
  assert.deepEqual(ver({}), [null, true]);
  assert.deepEqual(ver({tags: ['starbucks']}), ['starbucks', false]);
  assert.deepEqual(ver({tags: ['starbucks', 'admira']}), ['starbucks', false]);
  assert.deepEqual(ver({tags: ['admira']}), ['admira', false]);
  assert.deepEqual(ver({tags: ['alsea']}), ['starbucks', false]);
  assert.deepEqual(ver({tags: ['altadis', 'jti']}), [null, false]);
});

test('los nombres de los clientes valen como objeto o como la lista de listarClientes()', () => {
  // La pantalla se llama por el nombre del cliente, que no es ni su id ni una de sus etiquetas.
  const mapeo = {clientes: {uno: {tags: []}, dos: {tags: []}}, genericos: []};
  const items = [pieza(1, {tags: ['acmeretail_centro_01']})];
  for (const nombres of [{uno: 'Acme Retail'}, [{id: 'uno', nombre: 'Acme Retail'}]]) {
    assert.equal(P.evaluarPieza(items, id(1), 'dos', {mapeo, nombres}).motivo, AJENA);
    assert.equal(P.evaluarPieza(items, id(1), 'uno', {mapeo, nombres}).motivo, null);
  }
});

// ---------------------------------------------------------------------------------------------
// Datos de la pieza

test('evaluarPieza: forma completa, con el «?v=» que evita la copia vieja de la caché', () => {
  const items = [pieza(1, {title: ' Café · 9:16 ', comment: 'Buenos días', ancho: 1080, alto: 1920, validacion: {duracion: 12.5}, tags: ['starbucks']})];
  assert.deepEqual(P.evaluarPieza(items, id(1), 'starbucks'), {
    id: id(1), num: 1, titulo: 'Café · 9:16', comentario: 'Buenos días', tipo: 'video', mime: 'video/mp4',
    url: `https://stock.admira.store/stock/${id(1)}/asset.mp4?v=1000`, poster: `https://stock.admira.store/stock/${id(1)}/poster.jpg?v=9`,
    ancho: 1080, alto: 1920, duracion: 12.5, motor: 'grok-imagine-video', publicable: true, motivo: null,
    sugerido: 'starbucks', generica: false, origenVerificado: false,
  });
  const limpia = `https://stock.admira.store/stock/${id(1)}/asset.mp4`;
  for (const q of ['', '?x=1', '?v=', '?v=1&x=1', '?v=abc']) assert.equal(P.evaluarPieza([pieza(1, {url: limpia + q})], id(1), 'starbucks').url, limpia, q);
  for (const raro of [id(2), '', null, undefined, {}, '__proto__']) assert.equal(P.evaluarPieza(items, raro, 'starbucks'), null);
});

test('formatos y direcciones que no se admiten', () => {
  const formato = [{type: 'audio', mime: 'audio/mpeg'}, {type: 'image', mime: 'image/webp'}, {type: 'image', mime: 'text/html; charset=utf-8'},
    {type: 'image', mime: 'video/mp4'}, {type: 'constructor'}, {mime: null}];
  for (const extra of formato) assert.equal(de(extra, 'starbucks'), 'formato-no-admitido', JSON.stringify(extra));
  assert.equal(P.evaluarPieza([pieza(1, {type: 'audio', mime: 'audio/mpeg'})], id(1), 'starbucks').tipo, null);
  const urls = ['https://otro.test/stock/x/asset.mp4', `https://stock.admira.store.otro.test/stock/${id(1)}/asset.mp4`,
    `http://stock.admira.store/stock/${id(1)}/asset.mp4`, `https://stock.admira.store/stock/${id(2)}/asset.mp4`, 'no es una dirección', null];
  for (const url of urls) assert.equal(de({url}, 'starbucks'), 'pieza-no-admitida', String(url));
});

test('la miniatura solo sale del Stock, que es lo que deja cargar la CSP de la ventana', () => {
  const poster = extra => P.evaluarPieza([pieza(1, extra)], id(1), null).poster;
  assert.equal(poster({thumbnail: 'https://img.youtube.com/vi/x/hqdefault.jpg'}), '');
  assert.equal(poster({thumbnail: null}), '');
  const url = `https://stock.admira.store/stock/${id(1)}/asset.png`;
  assert.equal(poster({type: 'image', mime: 'image/png', thumbnail: null, url}), url);
});

test('el comentario no arrastra las notas internas del Adaptador', () => {
  const comentario = comment => P.evaluarPieza([pieza(1, {comment})], id(1), null).comentario;
  assert.equal(comentario('Nuestro café de otoño'), 'Nuestro café de otoño');
  assert.equal(comentario(null), '');
  assert.equal(comentario('{"schema":"admira.sync-preview.v1"}'), '');
  assert.equal(comentario(`Formato 16:9 de ${id(5)}`), '');
  assert.equal(comentario(`Subtítulos EN→ES (Workers AI) de ${id(5)}\n\n1\n00:00:00,000`), '');
});

// ---------------------------------------------------------------------------------------------
// Versiones y listado

test('versionesDe reúne la original y sus formatos, se pida la que se pida', () => {
  const items = [
    pieza(4, {externalRef: id(2), comment: `Formato 1:1 de ${id(2)}`, title: 'Café · 1:1'}),
    pieza(3, {externalRef: id(1), ancho: 1080, alto: 1920, title: 'Café · 9:16'}),
    pieza(2, {externalRef: id(1), ancho: 1920, alto: 1080, title: 'Café · 16:9'}),
    pieza(1, {title: 'Café'}),
    pieza(5, {externalRef: id(1), type: 'image', mime: 'image/png'}), // otro tipo
    pieza(6, {comment: `Montaje con ${id(1)} y ${id(2)}`}),           // un montaje no es una versión
  ];
  const esperado = [
    {id: id(1), num: 1, formato: '', ancho: null, alto: null, titulo: 'Café'},
    {id: id(2), num: 2, formato: '16:9', ancho: 1920, alto: 1080, titulo: 'Café · 16:9'},
    {id: id(3), num: 3, formato: '9:16', ancho: 1080, alto: 1920, titulo: 'Café · 9:16'},
    {id: id(4), num: 4, formato: '1:1', ancho: null, alto: null, titulo: 'Café · 1:1'},
  ];
  for (const n of [1, 2, 3, 4]) assert.deepEqual(P.versionesDe(items, id(n)), esperado, `pedida la ${n}`);
  assert.deepEqual(P.versionesDe(items, id(6)).map(v => v.num), [6]);
  assert.deepEqual(P.versionesDe(items, 'no-existe'), []);
});

test('versionesDe: formatos raros por sus medidas, y como mucho 40 con la pedida siempre', () => {
  const items = [pieza(1, {ancho: 2800, alto: 400}), pieza(2, {ancho: 1080, alto: 1350}), pieza(3, {ancho: 1366, alto: 768})];
  assert.deepEqual([1, 2, 3].map(n => P.versionesDe(items, id(n))[0].formato), ['2800×400', '4:5', '16:9']);
  const muchas = Array.from({length: 60}, (_, i) => pieza(i + 1, {externalRef: 'campaña:r1'}));
  const versiones = P.versionesDe(muchas, id(3));
  assert.equal(versiones.length, 40);
  assert.equal(versiones[0].num, 3);
  assert.equal(versiones.at(-1).num, 60);
});

test('listarPublicables: solo publicables, primero las del cliente y de la más nueva a la más vieja', () => {
  const items = [pieza(1, {tags: ['starbucks'], title: 'Café con leche'}), pieza(2), pieza(3, {tags: ['altadis']}), pieza(4, {motor: 'yt-dlp', tags: ['starbucks']}),
    pieza(5, {tags: ['starbucks'], title: 'Té MATCHA'}), pieza(6, {type: 'audio', mime: 'audio/mpeg'}), pieza(7, {title: 'Cafetería'})];
  const nums = opciones => P.listarPublicables(items, {cliente: 'starbucks', ...opciones}).map(p => p.num);
  assert.deepEqual(nums(), [5, 1, 7, 2]);
  assert.deepEqual(nums({limite: 2}), [5, 1]);
  assert.deepEqual(nums({q: 'CAFÉ'}), [1, 7]);
  assert.deepEqual(nums({q: 'leche cafe'}), [1]);
  assert.deepEqual(nums({q: 'matcha'}), [5]);
  assert.deepEqual(nums({q: '#2'}), [2]);
  assert.deepEqual(nums({q: '(.*'}), []);
  assert.deepEqual(P.listarPublicables(items, {cliente: 'altadis'}).map(p => p.num), [3, 7, 2]);
  assert.deepEqual(P.listarPublicables(items, {}), []);
  assert.ok(P.listarPublicables(items, {cliente: 'starbucks'}).every(p => p.publicable && p.url));
});

test('el índice descargado no se modifica', () => {
  const items = [pieza(2, {externalRef: id(1)}), pieza(1, {tags: ['starbucks']})];
  const antes = JSON.stringify(items);
  P.listarPublicables(items, {cliente: 'starbucks'});
  P.versionesDe(items, id(1));
  assert.equal(JSON.stringify(items), antes);
});

// ---------------------------------------------------------------------------------------------
// Paridad con el navegador

const NOMBRES = {...Object.fromEntries(Object.keys(MAPEO.clientes).map(c => [c, c])),
  admira: 'Admira', starbucks: 'Starbucks', 'starbucks-mexico': 'Starbucks México', elcorteingles: 'El Corte Inglés', metro: 'Metro de Madrid', jti: 'Japan Tobacco International'};

// Ejecuta assets/cliente-activo.js con lo mínimo de navegador que necesita para arrancar.
async function cargarNavegador() {
  const respuestas = {
    'https://www.admiranext.com/api/clientes': Object.entries(NOMBRES).map(([c, nombre]) => ({id: c, nombre, patas: ['studio'], por_defecto: c === 'admira'})),
    '/data/clientes-mapeo.json': MAPEO,
    '/auth/session': {ok: true, superusuario: true, clientes: null},
  };
  const almacen = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)}; };
  const nodo = () => ({style: {}, isConnected: false, appendChild() {}, setAttribute() {}, addEventListener() {}, insertAdjacentElement() {}, remove() {}, querySelector: nodo});
  const contexto = {
    console, URL, URLSearchParams, setTimeout: () => 0, CustomEvent: class {}, MutationObserver: class { observe() {} },
    localStorage: almacen(), sessionStorage: almacen(), history: {replaceState() {}},
    location: {href: 'https://admira.studio/stock.html', search: ''},
    document: {documentElement: {lang: 'es', appendChild() {}}, head: nodo(), body: nodo(), createElement: nodo, querySelector: () => null, addEventListener() {}, dispatchEvent() {}},
    fetch: async url => ({ok: url in respuestas, status: url in respuestas ? 200 : 404, json: async () => structuredClone(respuestas[url])}),
  };
  contexto.window = contexto;
  vm.runInNewContext(leer('../assets/cliente-activo.js'), contexto);
  for (let i = 0; i < 50 && !contexto.PixeriaCliente.listo(); i++) await new Promise(r => setImmediate(r));
  assert.ok(contexto.PixeriaCliente.listo(), 'cliente-activo.js no ha arrancado');
  return contexto.PixeriaCliente;
}

function comparar(navegador, items) {
  const opciones = {mapeo: MAPEO, nombres: NOMBRES};
  for (const item of items) {
    const texto = JSON.stringify(item).slice(0, 300);
    assert.deepEqual(P.clientesDe(item, opciones), [...navegador.clientesDe(item)], `clientesDe ${texto}`);
    assert.deepEqual(P.gruposDe(item, opciones), [...navegador.gruposDe(item)], `gruposDe ${texto}`);
    assert.equal(P.clienteDe(item, opciones), navegador.clienteDe(item), `clienteDe ${texto}`);
  }
  // «admira» queda fuera: en el navegador lo ve todo y aquí es un cliente más.
  for (const cliente of Object.keys(MAPEO.clientes).filter(c => c !== 'admira')) {
    assert.ok(navegador.fijar(cliente), cliente);
    for (const item of items) assert.equal(P.visiblePara(item, cliente, opciones), navegador.visible(item), `visible ${cliente} ${JSON.stringify(item).slice(0, 300)}`);
  }
}

test('paridad: mismas respuestas que assets/cliente-activo.js', async () => {
  const navegador = await cargarNavegador();
  const deCadaRegla = Object.entries(MAPEO.clientes).flatMap(([c, regla]) => [
    {tags: [c]}, {tags: [`#${c.toUpperCase()} `]}, {tags: [`${c.replaceAll('-', '')}_centro_103_pantalla1`]}, {cliente: c}, {catalogo: {cliente: c}},
    {title: `Campaña ${c} de otoño`}, {title: NOMBRES[c]}, ...(regla.tags || []).map(t => ({tags: ['otra', t]}))]);
  const muestras = [
    ...deCadaRegla,
    {}, {tags: null, title: null}, {tags: [7, null, 'starbucks']},
    ...Object.keys(MAPEO.asignaciones).flatMap(a => [{id: a}, {id: a, cliente: 'starbucks', tags: ['altadis']}]),
    {title: 'Starbucks México y más'}, {title: 'Starbucks MEXICO', comment: 'también en Starbucks España'}, {prompt: 'starbucks   mexico', tags: ['starbucks']},
    {comment: 'Japan Tobacco y Altadis'}, {tags: ['jti', 'altadis']}, {tags: ['starbucks', 'admira']}, {title: 'Multiópticas'}, {title: 'MULTIOPTICAS'},
    {title: 'el corte ingles'}, {name: 'Cafebrería'}, {title: 'Un mango en el metro, junto al palacio'}, {title: 'starbucksito'},
    {tags: ['alsea']}, {title: 'Local de Alsea'}, {tags: ['alsea_gracia_1']}, {cliente: 'alsea'}, {tags: ['alsea', 'starbucks']}, {tags: ['alsea', 'jti']}, {tags: ['alsea', 'admira']},
    {tags: ['japantobaccointernational_bcn_1']}, {tags: ['metrodemadrid_sol_2']}, {tags: ['_starbucks']}, {tags: ['starbucks_']},
    {cliente: 'no-existe', tags: ['starbucks']}, {cliente: ' Starbucks México '}, {catalogo: {cliente: '365'}}, {cliente: 'admira', tags: ['starbucks']},
  ].map((extra, n) => ({id: id(n), ...extra}));
  comparar(navegador, muestras);
  // Que la muestra no pasa por casualidad: toca todos los clientes, ambiguas, grupos y genéricas.
  const vistos = muestras.map(m => P.clientesDe(m, {nombres: NOMBRES}));
  assert.deepEqual(new Set(vistos.flat()), new Set(Object.keys(MAPEO.clientes)));
  assert.ok(vistos.some(v => v.length > 1) && vistos.some(v => !v.length));
});

test('paridad sobre el índice real', {skip: process.env.REDES_INDICE ? false : 'define REDES_INDICE con un index.json descargado'}, async () => {
  const {items} = JSON.parse(fs.readFileSync(process.env.REDES_INDICE, 'utf8'));
  assert.ok(items.length > 1000);
  comparar(await cargarNavegador(), items);
});
