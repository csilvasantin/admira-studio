// Ventana «Publicar en redes»: lógica pura de assets/publicar-redes.mjs y contrato de publicar/index.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {
  ERRORES, ErrorApi, MAX_FALLOS, MAX_QUIETOS, REDES, TEXTOS, caducidad, crearApi, direccionSegura, esShort, esperaReintento, guardarBorrador,
  idiomaInicial, imagenSegura, leerBorrador, medir, mensajeCampo, mensajeError, motivoIncompatible, nombreVersion, pendientes, presentar,
  seguirPublicacion, t, tamano, terminosYoutube, textoInicial, ultimaPublicacion, validarCampos,
} from '../assets/publicar-redes.mjs';

const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const html = leer('publicar/index.html'), modulo = leer('assets/publicar-redes.mjs'), css = leer('assets/publicar-redes.css');
const huecos = texto => [...texto.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
const DIA = 864e5;

// ------------------------------------------------------------------------------------------- Textos

test('español e inglés tienen las mismas claves, sin vacíos y con los mismos huecos', () => {
  for (const tabla of [TEXTOS, ERRORES]) {
    assert.deepEqual(Object.keys(tabla.en).sort(), Object.keys(tabla.es).sort());
    for (const clave of Object.keys(tabla.es)) {
      for (const idioma of ['es', 'en']) assert.ok(tabla[idioma][clave].trim(), `${idioma}/${clave}`);
      assert.deepEqual(huecos(tabla.en[clave]), huecos(tabla.es[clave]), clave);
    }
  }
});

test('cada texto que piden el HTML y el módulo existe, y el HTML arranca con el mismo español', () => {
  const pares = [...html.matchAll(/data-t="([^"]+)"[^>]*>([^<]*)</g)];
  assert.ok(pares.length > 15);
  for (const [, clave, texto] of pares) {
    assert.ok(Object.hasOwn(TEXTOS.es, clave), clave);
    if (clave !== 'intro') assert.equal(texto, TEXTOS.es[clave], clave);
  }
  for (const [, clave] of modulo.matchAll(/\bT\('([a-z0-9A-Z-]+)'/g)) assert.ok(Object.hasOwn(TEXTOS.es, clave), clave);
});

test('una clave que falta se nota; un código de error desconocido se enseña limpio', () => {
  assert.throws(() => t('es', 'no-esta'), /falta el texto/);
  assert.equal(mensajeError('es', 'codigo-nuevo'), 'No se ha podido completar. Código: codigo-nuevo.');
  assert.ok(!mensajeError('es', '<img src=x>').includes('<'));
  assert.ok(!mensajeError('en', 'constructor').includes('function'));
  assert.equal(mensajeError('en', undefined), 'It could not be completed. Code: undefined.');
});

/* Los códigos salen del propio código del servidor: si un proveedor estrena uno, aquí se pide su mensaje. */
test('hay mensaje para cada código de error que el servidor puede devolver', () => {
  // Internos: anotarError con el turno perdido no escribe nada, así que nunca llegan a la ventana.
  const internos = new Set(['turno-perdido']);
  // De campo: mensajeCampo dice qué falta en lugar de enseñar el código.
  // Motivos de desconectar: la ventana tiene una frase para cada uno (desconectada-otras y desconectada-manual). Lo de
  // «próximamente» es un texto de la interfaz.
  for (const c of ['otras-conexiones', 'retirar-a-mano', 'proximamente']) internos.add(c);
  const deCampo = new Set(['obligatorio', 'no-valido', 'demasiado-largo', 'caracteres-no-admitidos']);
  const codigos = new Set();
  const recoger = (texto, patron) => { for (const m of texto.matchAll(patron)) codigos.add(m[1]); };
  for (const f of ['_redes.js', '_redes-comun.js', '_redes-youtube.js', '_redes-linkedin.js', '_pieza-cliente.js', 'api/redes/[[ruta]].js']) {
    const fuente = leer(`functions/${f}`);
    recoger(fuente, /(?:ErrorRed|Rechazo)\('([a-z0-9-]+)'/g);
    recoger(fuente, /: \[\s*'([a-z0-9-]+)',\s*'(?:fallo|limite|reconectar|reintentar|dudoso|reabrir)'\]/g);
    recoger(fuente, /ir\(\{(?:\.\.\.contexto, )?error: '([a-z0-9-]+)'/g);
    if (f === 'api/redes/[[ruta]].js') recoger(fuente.slice(fuente.indexOf('const CODIGOS'), fuente.indexOf('class Rechazo')), /^ {2}'?([a-z0-9-]+)'?: \[/gm);
    // Rechazos de YouTube: se eligen de una tabla por motivo.
    recoger(fuente, /\b(video-[a-z-]+)'/g);
    recoger(fuente, /\berror: ?'([a-z0-9-]+)'/g);
    recoger(fuente, /\berror='([a-z0-9-]+)'/g);
    // Por qué no se puede publicar una pieza o usar una red.
    recoger(fuente, /\bmotivo(?::| =) '([a-z0-9-]+)'/g);
    for (const [, aviso] of fuente.matchAll(/\baviso(?:: |=)'([a-z0-9-]+)'/g)) {
      assert.ok(Object.hasOwn(TEXTOS.es, `aviso-${aviso}`), `aviso ${aviso}`);
    }
  }
  assert.ok(codigos.size > 60, `solo ${codigos.size}`);
  const faltan = [...codigos].filter(c => !internos.has(c) && !deCampo.has(c) && !Object.hasOwn(ERRORES.es, c));
  assert.deepEqual(faltan, []);
});

test('el aviso de YouTube lleva el texto de la cláusula 9.1 y el botón se llama como dice el aviso', () => {
  assert.equal(TEXTOS.en['legal-youtube'].replace('{url}', terminosYoutube(false)),
    'By clicking \'upload,\' you certify that the content you are uploading complies with the YouTube Terms of Service (including the YouTube Community Guidelines) at https://www.youtube.com/t/terms. Please be sure not to violate others\' copyright or privacy rights.');
  assert.equal(terminosYoutube(true), 'http://m.youtube.com/terms');
  assert.equal(TEXTOS.en.subir, 'Upload');
  assert.ok(TEXTOS.es['legal-youtube'].includes(`«${TEXTOS.es.subir}»`));
});

test('idioma: manda la dirección, luego lo recordado, luego el navegador', () => {
  assert.equal(idiomaInicial({pedido: 'en', guardado: 'es', navegador: 'es-ES'}), 'en');
  assert.equal(idiomaInicial({pedido: 'fr', guardado: 'en', navegador: 'es-ES'}), 'en');
  assert.equal(idiomaInicial({navegador: 'en-GB'}), 'en');
  assert.equal(idiomaInicial({navegador: 'ca-ES'}), 'es');
});

// ------------------------------------------------------------------------------------------- Campos

/* Antes se esperaba el comentario de la ficha como texto inicial. Era el fallo SEG-3: el Stock no sabe quién lo escribió y
 * acababa, sin que nadie lo pidiera, en el formulario de un cliente. Ahora solo entra con «Usar la descripción de la ficha». */
test('el texto inicial quita el formato del título, empieza vacío y nunca usa el prompt', () => {
  const pieza = {titulo: 'Otoño · Plaza Mayor · 9:16', comentario: ' Ven ', prompt: 'Adaptación · origen 1797…'};
  assert.deepEqual(textoInicial(pieza), {titulo: 'Otoño · Plaza Mayor', texto: ''});
  assert.equal(textoInicial({titulo: 'Abrimos a las 9:30'}).titulo, 'Abrimos a las 9:30');
  assert.deepEqual(textoInicial(null), {titulo: '', texto: ''});
});

test('del título solo se quitan los formatos que pone el Adaptador: una hora o un resultado se quedan', () => {
  for (const titulo of ['Cata de café · 18:30', 'Reto 24 - 7:30', 'Barça - Madrid · 2:1', 'Cartel · 50×70', 'Promo - 3x2']) assert.equal(textoInicial({titulo}).titulo, titulo);
  for (const formato of ['16:9', '9:16', '1:1', '4:5', '5:4', '4:3', '3:4', '21:9', 'Personalizado 1080×1920', 'Custom 1080×1920']) {
    assert.equal(textoInicial({titulo: `Otoño · ${formato}`}).titulo, 'Otoño', formato);
  }
});

test('YouTube cuenta el texto en bytes y LinkedIn en caracteres', () => {
  const texto = 'ñ'.repeat(2501);
  assert.deepEqual(medir('youtube', {titulo: 'a', texto})[1], {campo: 'texto', n: 5002, max: 5000, excede: true});
  assert.deepEqual(medir('linkedin', {titulo: 'a', texto})[1], {campo: 'texto', n: 2501, max: 3000, excede: false});
});

const correctos = {youtube: {titulo: 'Hola', texto: '', privacidad: 'private', infantil: false}, linkedin: {titulo: '', texto: 'Hola', privacidad: 'PUBLIC'}};

test('validarCampos: lo correcto pasa y la privacidad y lo infantil hay que decirlos', () => {
  for (const red of ['youtube', 'linkedin']) {
    assert.deepEqual(validarCampos(red, correctos[red]), []);
    assert.deepEqual(validarCampos(red, {...correctos[red], privacidad: ''}), [{campo: 'privacidad', error: 'obligatorio'}]);
  }
  assert.deepEqual(validarCampos('youtube', {...correctos.youtube, infantil: undefined}), [{campo: 'infantil', error: 'obligatorio'}]);
  // Una opción de otra red no vale: en YouTube «PUBLIC» no existe.
  assert.equal(validarCampos('youtube', {...correctos.youtube, privacidad: 'PUBLIC'}).length, 1);
  assert.deepEqual(validarCampos('youtube', {...correctos.youtube, titulo: ' '}).map(e => e.error), ['obligatorio']);
  assert.deepEqual(validarCampos('youtube', {...correctos.youtube, titulo: '<b>'}).map(e => e.error), ['caracteres-no-admitidos']);
  assert.deepEqual(validarCampos('linkedin', {...correctos.linkedin, texto: 'a < b'}), []);
  assert.deepEqual(validarCampos('youtube', {...correctos.youtube, titulo: 'x'.repeat(101)}), [{campo: 'titulo', error: 'demasiado-largo'}]);
});

/* La ventana y los proveedores tienen las reglas escritas por separado: aquí se comparan caso a caso. */
test('la ventana y el servidor aceptan y rechazan los mismos campos', async () => {
  const {youtube} = await import('../functions/_redes-youtube.js'), {linkedin} = await import('../functions/_redes-linkedin.js');
  const pieza = {tipo: 'video', mime: 'video/mp4', bytes: 5e6, duracion: 20};
  const titulos = ['', 'Hola', 'x'.repeat(100), 'x'.repeat(101), 'x'.repeat(200), 'x'.repeat(201), '👍'.repeat(51), 'a<b'];
  const textos = ['', 'ñ'.repeat(2500), 'ñ'.repeat(2501), 'x'.repeat(3000), 'x'.repeat(3001), 'a>b'];
  for (const [proveedor, privacidades] of [[youtube, ['', 'public', 'unlisted', 'private', 'PUBLIC']], [linkedin, ['', 'PUBLIC', 'CONNECTIONS', 'public']]]) {
    for (const titulo of titulos) for (const texto of textos) for (const privacidad of privacidades) for (const infantil of [undefined, true, false]) {
      const campos = {titulo, texto, privacidad, infantil};
      const culpables = lista => [...new Set(lista.map(e => e.campo))].sort();
      assert.deepEqual(culpables(validarCampos(proveedor.id, campos)), culpables(proveedor.validar({pieza, campos})), JSON.stringify({red: proveedor.id, titulo: titulo.length, texto: texto.length, privacidad, infantil}));
    }
  }
});

test('mensajeCampo entiende los errores propios y los de un 422', () => {
  assert.equal(mensajeCampo('es', {campo: 'titulo', error: 'demasiado-largo'}), 'acortar el título');
  assert.equal(mensajeCampo('es', {campo: 'pieza', error: 'tamano-no-admitido'}), ERRORES.es['tamano-no-admitido']);
  assert.equal(mensajeCampo('en', {campo: 'sintetico', error: 'no-valido'}), 'check the details');
});

test('qué piezas caben en cada red', () => {
  const mp4 = {tipo: 'video', mime: 'video/mp4', duracion: 20};
  assert.equal(motivoIncompatible('youtube', mp4), '');
  assert.equal(motivoIncompatible('youtube', {tipo: 'imagen', mime: 'image/png'}), 'solo-video');
  assert.equal(motivoIncompatible('linkedin', mp4), '');
  assert.equal(motivoIncompatible('linkedin', {...mp4, duracion: null}), '');
  assert.equal(motivoIncompatible('linkedin', {...mp4, duracion: 1801}), 'duracion-no-admitida');
  assert.equal(motivoIncompatible('linkedin', {...mp4, mime: 'video/webm'}), 'video-no-mp4');
  assert.equal(motivoIncompatible('linkedin', {tipo: 'imagen', mime: 'image/webp'}), 'imagen-no-admitida');
  assert.equal(motivoIncompatible('linkedin', {tipo: 'imagen', mime: 'image/png'}), '');
});

test('Short: vertical o cuadrado de hasta 3 minutos; sin datos no se afirma nada', () => {
  assert.equal(esShort({ancho: 720, alto: 1280}, 180), true);
  assert.equal(esShort({ancho: 1080, alto: 1080}, 20), true);
  assert.equal(esShort({formato: '9:16'}, 181), false);
  assert.equal(esShort({formato: '16:9'}, 20), false);
  assert.equal(esShort({formato: ''}, 20), null);
  assert.equal(esShort({formato: '9:16'}, null), null);
  assert.equal(nombreVersion({id: 'a', num: 7, formato: '9:16', ancho: 720, alto: 1280}), '9:16 · 720×1280 · #7');
  assert.equal(nombreVersion({id: 'a'}), 'a');
});

test('lo que falta sale en el orden de la pantalla y dice dónde ir', () => {
  assert.deepEqual(pendientes({cliente: '', pieza: null, destinos: [], certifico: false}).map(f => f.clave),
    ['falta-cliente', 'falta-pieza', 'falta-cuenta', 'falta-certifico']);
  const destino = {nombre: 'Canal', errores: [{campo: 'privacidad', error: 'obligatorio'}], foco: campo => `op-1-${campo}`};
  assert.deepEqual(pendientes({cliente: 'a', pieza: {publicable: true}, destinos: [destino], certifico: true}),
    [{clave: 'falta-campo', cuenta: 'Canal', campo: 'privacidad', error: 'obligatorio', foco: 'op-1-privacidad'}]);
  assert.deepEqual(pendientes({cliente: 'a', pieza: {publicable: false}, destinos: [{...destino, errores: []}], certifico: true}).map(f => f.clave), ['falta-pieza-valida']);
  assert.deepEqual(pendientes({cliente: 'a', pieza: {publicable: true}, destinos: [{...destino, errores: []}], certifico: true}), []);
});

// ------------------------------------------------------------------------------------------- Estados

test('caducidad: avisa diez días antes y no inventa nada si no hay fecha', () => {
  const ahora = 1e12;
  assert.equal(caducidad(null, ahora), '');
  assert.equal(caducidad(0, ahora), '');
  assert.equal(caducidad(ahora + 11 * DIA, ahora), '');
  assert.equal(caducidad(ahora + 10 * DIA, ahora), 'pronto');
  assert.equal(caducidad(ahora, ahora), 'caducada');
});

const publicacion = {id: 'p', red: 'youtube', destino: 'd', pieza: 'v', estado: 'en_curso', fase: 'subir', enviados: 50, total: 200, url: '', error: '', aviso: '', creada: 1, esperar_ms: 0};

test('cada estado se presenta con un texto que existe y sus acciones', () => {
  const casos = [
    [{}, {siguiendo: true}, 'curso', 'fase-subir', 25, []],
    [{fase: 'abrir'}, {siguiendo: true}, 'curso', 'fase-abrir', 'indefinida', []],
    [{fase: 'procesar', url: 'https://youtu.be/a'}, {siguiendo: true}, 'curso', 'fase-procesar', 'indefinida', ['ver']],
    [{red: 'linkedin', fase: 'creando'}, {siguiendo: true}, 'curso', 'fase-crear', 'indefinida', []],
    // Al volver con la pestaña cerrada: el vídeo ya es visible, así que no se dice que quedó a medias. En LinkedIn todavía
    // falta crear la publicación.
    [{fase: 'procesar', url: 'https://youtu.be/a'}, {}, 'aviso', 'aviso-sigue-procesando', null, ['ver', 'continuar']],
    [{fase: 'procesar', url: 'https://youtu.be/a', aviso: 'limite-diario'}, {}, 'aviso', 'aviso-sigue-procesando', null, ['ver', 'continuar']],
    [{red: 'linkedin', fase: 'procesar'}, {}, 'aviso', 'estado-a-medias', 25, ['continuar']],
    [{aviso: 'limite-diario'}, {siguiendo: true}, 'aviso', 'espera-limite', 25, []],
    [{aviso: 'limite-diario'}, {}, 'aviso', 'aviso-limite-diario', 25, ['continuar']],
    [{}, {}, 'aviso', 'estado-a-medias', 25, ['continuar']],
    [{}, {pausa: 'sesion-requerida'}, 'aviso', 'pausa-sesion', 25, ['entrar', 'continuar']],
    [{}, {pausa: 'sin-avance'}, 'aviso', 'pausa-sin-avance', 25, ['continuar']],
    [{}, {pausa: 'sin-conexion'}, 'aviso', 'pausa-red', 25, ['continuar']],
    [{estado: 'publicado', url: 'https://youtu.be/a'}, {}, 'bien', 'estado-publicado', null, ['ver', 'copiar']],
    [{estado: 'publicado', url: 'https://youtu.be/a'}, {existente: true}, 'bien', 'estado-ya-publicado', null, ['ver', 'copiar']],
    [{estado: 'publicado', aviso: 'sigue-procesando'}, {}, 'aviso', 'aviso-sigue-procesando', null, []],
    [{estado: 'publicado', aviso: 'sin-enlace'}, {}, 'aviso', 'aviso-sin-enlace', null, []],
    [{estado: 'dudoso'}, {}, 'aviso', 'estado-dudoso', null, ['abrir-red', 'dudoso-si', 'dudoso-no']],
  ];
  for (const [cambios, local, tono, texto, barra, acciones] of casos) {
    const v = presentar({...publicacion, ...cambios}, local);
    assert.deepEqual([v.tono, v.texto, v.barra, v.acciones], [tono, texto, barra, acciones], texto);
    assert.ok(Object.hasOwn(TEXTOS.es, v.texto), v.texto);
  }
  const fallida = presentar({...publicacion, estado: 'fallido', error: 'cuota-youtube'});
  assert.deepEqual([fallida.tono, fallida.error, fallida.acciones], ['mal', 'cuota-youtube', ['reintentar']]);
  assert.equal(presentar(publicacion, {pausa: 'piloto-cerrado'}).error, 'piloto-cerrado');
  assert.equal(tamano(312e6, 'es'), '312 MB');
  assert.equal(tamano(1.25e6, 'es'), '1,3 MB');
});

test('la última publicación de la versión en el destino decide, no una anterior', () => {
  const lista = [{...publicacion, id: 'vieja', estado: 'publicado', creada: 1}, {...publicacion, id: 'nueva', estado: 'fallido', creada: 2}, {...publicacion, id: 'otra', pieza: 'w', creada: 3}];
  assert.equal(ultimaPublicacion(lista, 'd', 'v').id, 'nueva');
  assert.equal(ultimaPublicacion(lista, 'x', 'v'), null);
});

test('solo se usan direcciones https del sitio esperado', () => {
  assert.equal(direccionSegura('https://accounts.google.com/o', REDES.youtube.hosts), 'https://accounts.google.com/o');
  for (const mala of ['javascript:alert(1)', 'http://accounts.google.com/', 'https://accounts.google.com.malo.es/', 'https://u:p@accounts.google.com/', 'https://accounts.google.com:8443/', '', null]) {
    assert.equal(direccionSegura(mala, REDES.youtube.hosts), '', String(mala));
  }
  assert.equal(imagenSegura('https://yt3.ggpht.com/a'), 'https://yt3.ggpht.com/a');
  assert.equal(imagenSegura('https://img.youtube.com/a'), '');
});

// ------------------------------------------------------------------------------------------- API, esperas y reintentos

const respuesta = (status, datos) => ({status, ok: status < 300, type: 'basic', json: async () => datos});
function esperas() {
  const lista = [];
  return {lista, dormir: async ms => { lista.push(ms); }};
}

test('un 401 se reintenta tres veces, con espera creciente, y después se dice', async () => {
  const {lista, dormir} = esperas();
  let veces = 0;
  const llamar = crearApi({fetch: async () => { veces++; return respuesta(401, {ok: false, error: 'sesion-requerida'}); }, dormir});
  await assert.rejects(llamar('avanzar', {cuerpo: {}}), e => e instanceof ErrorApi && e.codigo === 'sesion-requerida' && !e.pasajero);
  assert.equal(veces, 4);
  assert.deepEqual(lista, [2000, 4000, 8000]);
  veces = 0;
  const recupera = crearApi({fetch: async () => (++veces < 3 ? respuesta(401, null) : respuesta(200, {ok: true, a: 1})), dormir});
  assert.equal((await recupera('estado')).a, 1);
});

test('llamar: petición correcta y cada tipo de fallo con su código', async () => {
  const vistas = [];
  const con = r => crearApi({fetch: async (...a) => { vistas.push(a); return r instanceof Error ? Promise.reject(r) : r; }, dormir: async () => {}});
  await con(respuesta(200, {ok: true}))('publicar', {cuerpo: {a: 1}});
  assert.equal(vistas[0][0], '/api/redes/publicar');
  assert.deepEqual([vistas[0][1].method, vistas[0][1].headers['Content-Type'], vistas[0][1].body, vistas[0][1].redirect], ['POST', 'application/json', '{"a":1}', 'manual']);
  const codigo = async (r, opciones = {reintentosSesion: 0}) => { try { await con(r)('estado', opciones); } catch (e) { return [e.codigo, e.pasajero]; } };
  assert.deepEqual(await codigo(new TypeError('fetch failed')), ['sin-conexion', true]);
  assert.deepEqual(await codigo(respuesta(200, null)), ['respuesta-no-valida', true]);
  assert.deepEqual(await codigo(respuesta(502, {ok: false, error: 'stock-no-disponible'})), ['stock-no-disponible', true]);
  assert.deepEqual(await codigo(respuesta(503, {ok: false, error: 'piloto-cerrado'})), ['piloto-cerrado', false]);
  assert.deepEqual(await codigo(respuesta(429, {ok: false, error: 'tope-diario'})), ['tope-diario', false]);
  // La verja responde con una redirección a la pantalla de entrada: es falta de sesión, no un JSON roto.
  assert.deepEqual(await codigo({type: 'opaqueredirect', status: 0, ok: false, json: async () => null}), ['sesion-requerida', false]);
  await assert.rejects(con(respuesta(422, {ok: false, error: 'campos', campos: [{campo: 'titulo', error: 'obligatorio'}]}))('publicar', {cuerpo: {}}), e => e.campos.length === 1);
});

// Cada paso es una vista parcial, o un Error que lanza `llamar`.
function bucle(pasos, inicial = {...publicacion, fase: 'abrir', enviados: 0}) {
  const {lista, dormir} = esperas(), vistos = [];
  let i = 0, actual = inicial;
  const llamar = async (ruta, {cuerpo}) => {
    assert.deepEqual([ruta, cuerpo], ['avanzar', {publicacion: 'p'}]);
    const paso = pasos[Math.min(i++, pasos.length - 1)];
    if (paso instanceof Error) throw paso;
    actual = {...actual, ...paso};
    return {ok: true, publicacion: actual, esperar_ms: actual.esperar_ms};
  };
  return seguirPublicacion({publicacion: inicial, llamar, dormir, alCambiar: p => vistos.push(p.fase), ahora: () => 0}).then(r => ({...r, esperas: lista, vistos, llamadas: i}));
}

test('el bucle respeta la espera que pide el servidor y acaba con la publicación', async () => {
  const r = await bucle([{fase: 'subir'}, {enviados: 100}, {fase: 'procesar', enviados: 200, esperar_ms: 15000}, {esperar_ms: 30000}, {estado: 'publicado', esperar_ms: 0}]);
  assert.equal(r.publicacion.estado, 'publicado');
  assert.equal(r.pausa, '');
  assert.deepEqual(r.esperas, [15000, 30000]);
  assert.deepEqual(r.vistos, ['subir', 'subir', 'procesar', 'procesar', 'procesar']);
});

/* Antes se esperaban cinco esperas, 62 s en total. Era el fallo MOTOR-5: un turno sin soltar dura 2 minutos en el servidor y
 * la ventana se rendía antes de que venciera. */
test('procesar puede repetirse sin límite; las demás fases sin avance esperan más y se paran', async () => {
  const procesa = await bucle([...Array(20).fill({fase: 'procesar', esperar_ms: 1000}), {estado: 'publicado'}]);
  assert.equal(procesa.publicacion.estado, 'publicado');
  const quieta = await bucle([{fase: 'subir', enviados: 10}, {esperar_ms: 2000}]);
  assert.equal(quieta.pausa, 'sin-avance');
  assert.equal(quieta.publicacion.estado, 'en_curso');
  assert.deepEqual(quieta.esperas, [2000, 4000, 8000, 16000, 32000, 60000, 60000]);
  assert.equal(quieta.esperas.length, MAX_QUIETOS - 1);
});

test('la ventana aguanta más que un turno que el servidor dejó sin soltar, y la subida termina sola', async () => {
  const minutos = Number(/^const TURNO_MS = (\d+) \* MINUTO;/m.exec(leer('functions/_redes.js'))?.[1]);
  assert.ok(minutos > 0, 'no se ha encontrado TURNO_MS en functions/_redes.js');
  let reloj = 0;
  const inicial = {...publicacion, fase: 'subir', enviados: 10};
  const r = await seguirPublicacion({publicacion: inicial, ahora: () => reloj, dormir: async ms => { reloj += ms; },
    llamar: async () => ({ok: true, publicacion: reloj > minutos * 60_000 ? {...inicial, estado: 'publicado'} : inicial, esperar_ms: 2000})});
  assert.deepEqual([r.publicacion.estado, r.pausa], ['publicado', '']);
});

test('el límite diario se espera sin dar la publicación por parada', async () => {
  const hora = 3600e3;
  const r = await bucle([...Array(8).fill({aviso: 'limite-diario', esperar_ms: hora}), {aviso: '', estado: 'publicado', esperar_ms: 0}]);
  assert.equal(r.publicacion.estado, 'publicado');
  assert.deepEqual(new Set(r.esperas), new Set([hora]));
});

test('fallos pasajeros: seis seguidos y pausa; uno suelto se olvida', async () => {
  const corte = new ErrorApi('sin-conexion', 0);
  const parada = await bucle([corte]);
  assert.deepEqual([parada.pausa, parada.llamadas, parada.publicacion.estado], ['sin-conexion', MAX_FALLOS, 'en_curso']);
  assert.deepEqual(parada.esperas, [2000, 4000, 8000, 16000, 32000]);
  const sigue = await bucle([corte, corte, {fase: 'subir', enviados: 1}, corte, {estado: 'publicado'}]);
  assert.equal(sigue.publicacion.estado, 'publicado');
  assert.deepEqual(sigue.esperas, [2000, 4000, 2000]);
});

test('sin sesión o con la red cerrada se para a la primera y nunca se da por fallida', async () => {
  for (const [codigo, estado] of [['sesion-requerida', 401], ['piloto-cerrado', 503], ['no-existe', 404]]) {
    const r = await bucle([new ErrorApi(codigo, estado)]);
    assert.deepEqual([r.pausa, r.llamadas, r.publicacion.estado], [codigo, 1, 'en_curso']);
  }
  // Un error de programación no se disfraza de fallo de red.
  await assert.rejects(bucle([new TypeError('bug')]), TypeError);
  assert.deepEqual([1, 2, 3, 10].map(esperaReintento), [2000, 4000, 8000, 60000]);
});

// ------------------------------------------------------------------------------------------- Borrador

test('el borrador vuelve tras conectar, sin la certificación y sin fiarse de lo guardado', () => {
  const datos = new Map(), almacen = {getItem: k => datos.get(k) ?? null, setItem: (k, v) => datos.set(k, v)};
  guardarBorrador(almacen, 'p1', {titulo: 'T', texto: 'X', marcados: new Set(['d1']), opciones: {d1: {privacidad: 'private', infantil: false, repetir: true}}});
  assert.deepEqual(leerBorrador(almacen, 'p1'), {titulo: 'T', texto: 'X', marcados: ['d1'], opciones: {d1: {privacidad: 'private', infantil: false}}});
  assert.ok(![...datos.values()].join().includes('certifico'));
  assert.equal(leerBorrador(almacen, 'p2'), null);
  for (const roto of ['{', 'null', '{"titulo":1}', '[]']) {
    datos.set([...datos.keys()][0], roto);
    assert.equal(leerBorrador(almacen, 'p1'), null, roto);
  }
  // Sin almacenamiento la página tiene que seguir funcionando.
  assert.doesNotThrow(() => guardarBorrador(null, 'p1', {titulo: '', texto: '', marcados: [], opciones: {}}));
  assert.equal(leerBorrador(null, 'p1'), null);
});

// ------------------------------------------------------------------------------------------- Página

test('la página cumple su CSP: nada en línea ni de fuera, y nada se pinta como HTML', () => {
  assert.ok(!/<style|\sstyle=|\son[a-z]+=|<iframe|<base/i.test(html));
  const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.match(scripts[0][1], /src="\/assets\/publicar-redes\.mjs"/);
  assert.equal(scripts[0][2], '');
  assert.ok(!/(?:src|href)="(?:https?:)?\/\//.test(html));
  assert.ok(!/@import|url\(/.test(css));
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(/.test(modulo));
  for (const [, ruta] of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) assert.ok(existsSync(new URL(`..${ruta}`, import.meta.url)), ruta);
});

test('accesibilidad básica: etiquetas, avisos en voz alta y los tres pasos en orden', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'ids repetidos');
  for (const [, id] of html.matchAll(/<(?:input|select|textarea)[^>]*\bid="([^"]+)"/g)) assert.ok(html.includes(`for="${id}"`), `sin etiqueta: ${id}`);
  for (const [, lista] of html.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)) for (const id of lista.split(' ')) assert.ok(ids.includes(id), id);
  assert.match(html, /id="anuncio" aria-live="polite"/);
  assert.match(html, /id="aviso" role="alert"/);
  const orden = ['id="paso-pieza"', 'id="paso-cuentas"', 'id="paso-texto"', 'id="actividad"'].map(x => html.indexOf(x));
  assert.deepEqual(orden, [...orden].sort((a, b) => a - b));
  // Los ids que usa el módulo existen en la página.
  for (const [, id] of modulo.matchAll(/\$\('([a-z0-9-]+)'\)/g)) assert.ok(ids.includes(id) || modulo.includes(`id: '${id}'`), id);
});
