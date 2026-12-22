// Proyecto Callao (Carlos, 21-dic-2026): Palacio de la Prensa y Fnac · Callao 5 en el Adaptador, con El Corte Inglés de
// Callao. Lienzo con zonas, resolución nativa por encima de 3840 px y tope de bitrate por formato.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateFicha, projectFormats, resolveProject, mergeProjects, indexForAccount, capProfileKbps, nativoCabe} from '../adaptaciones/proyectos-core.mjs';
import {createCatalog} from '../adaptaciones/format-catalog.mjs';
import {perfilDeSalida} from '../assets/signage-perfiles.js';
import {geometry, segmentsJob, atlasJob, segmentKbps, segmentLevel, segmentFilename} from '../adaptaciones/especiales-core.mjs';
import {twinGeometry, localizedTwinWarnings} from '../adaptaciones/gemelo-core.mjs';
import {tagChip} from '../assets/etiquetas-funcionales.mjs';
import {displayPlacementForReference, recommendedReferenceId} from '../adaptaciones/gemelo-catalog.mjs';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const PF = read('adaptaciones/proyectos/prensa-fnac.json');
const ECI = read('adaptaciones/proyectos/callao.json');
const index = read('adaptaciones/proyectos/index.json').proyectos;
const yokup = read('adaptaciones/proyectos/yokup.json').proyectos;
const mapeo = read('data/clientes-mapeo.json');
const generalIds = createCatalog(false).map(f => f.id);
const byId = Object.fromEntries(PF.formatos.estandar.map(f => [f.id, f]));
const LIENZO = PF.formatos.especiales[0];
const clone = x => JSON.parse(JSON.stringify(x));
const tech = {bitrateKbps: 9000, h264Perfil: 'high', h264Nivel: '5.1', fps: 25, segmentPerfil: 'high', segmentNivel: '4.0', vbvSegundos: 1, vbvInicio: 0.5};

// Mapa de píxeles del operador: lienzo de composición de 4096 × 2160 con origen arriba a la izquierda.
const MAPA = {frontal: [0, 0, 4096, 512], 'left-up': [0, 1280, 1024, 512], 'right-up': [3072, 1280, 1024, 512],
  'left-down': [0, 512, 1024, 768], 'right-down': [3072, 512, 1024, 768]};

test('las dos fichas son válidas; El Corte Inglés usa su proyecto de Yokup y Prensa-Fnac espera el suyo', () => {
  const ids = yokup.map(p => p.id);
  assert.deepEqual(validateFicha(ECI, {lists: ECI.formatos, file: 'callao.json', yokupIds: ids, generalIds}), []);
  assert.ok(yokup.some(p => p.id === 'callao' && p.nombre === 'El Corte Inglés' && p.estado === 'activo'));
  // Alta en Yokup pendiente: cuando exista «prensa-fnac», va a yokup.json y esta comprobación pasa a ser la de arriba.
  assert.ok(!ids.includes('prensa-fnac'));
  assert.deepEqual(validateFicha(PF, {lists: PF.formatos, file: 'prensa-fnac.json', yokupIds: [...ids, 'prensa-fnac'], generalIds}), []);
  assert.match(PF.fuente.nota, /pendiente de alta/);
  for (const f of [...PF.formatos.estandar, ...PF.formatos.especiales]) assert.ok(f.id.startsWith('prensa-fnac-'), f.id);
});

test('Palacio de la Prensa: el lienzo reproduce el mapa de píxeles del operador y la fachada no se solapa', () => {
  assert.deepEqual(LIENZO.entrega, [4096, 2160]);
  assert.deepEqual(Object.fromEntries(LIENZO.zonas.map(z => [z.id, z.entrega])), MAPA);
  const g = geometry(LIENZO);
  assert.equal(g.zonas, true); assert.equal(g.segments.length, 5); assert.deepEqual(g.unused, []);
  assert.deepEqual([g.pared.ancho, g.pared.alto], [6144, 1280]);
  // Laterales a los lados del frontal (la caja, desplegada) y las bajas debajo de sus extremos.
  const wall = Object.fromEntries(g.segments.map(s => [s.zona, [s.wall.x, s.wall.y, s.wall.w, s.wall.h]]));
  assert.deepEqual(wall, {frontal: [1024, 0, 4096, 512], 'left-up': [0, 0, 1024, 512], 'right-up': [5120, 0, 1024, 512],
    'left-down': [1024, 512, 1024, 768], 'right-down': [4096, 512, 1024, 768]});
  // 74 m² a 3,9 mm ≈ 4,86 Mpx; las 5 zonas suman 4,72 Mpx (el 53 % del lienzo).
  const px = g.segments.reduce((a, s) => a + s.atlas.w * s.atlas.h, 0);
  assert.equal(px, 4096 * 512 + 2 * 1024 * 512 + 2 * 1024 * 768);
  assert.ok(Math.abs(px / 1e6 - 74 / (0.0039 ** 2) / 1e6) < 0.2);
  // Cada pantalla de Palacio tiene además su formato propio, del tamaño de su zona.
  for (const z of LIENZO.zonas) assert.deepEqual(byId[`prensa-fnac-palacio-${z.id}`].custom, z.entrega.slice(2), z.id);
});

test('las pantallas del Palacio se numeran como sus etiquetas de emisión, #palacioPrensaCallao01 a 05', () => {
  // Lo que dice cada etiqueta en Importar («01: abajo izquierda, pantalla principal») ↔ la zona del operador.
  const SITIO = {'left-down': 'abajo izquierda', 'right-down': 'abajo derecha', 'left-up': 'arriba, lateral izquierdo', frontal: 'arriba, central', 'right-up': 'arriba, lateral derecho'};
  const propios = PF.formatos.estandar.filter(f => f.id.startsWith('prensa-fnac-palacio-')), piezas = PF.campanas.find(c => c.id === 'prensa-fnac-palacio-piezas');
  geometry(LIENZO).segments.forEach((s, i) => {
    const nn = `0${i + 1}`, titulo = tagChip('palacioPrensaCallao' + nn).title;
    assert.ok(titulo.includes(`${nn}: ${SITIO[s.zona]}`), `${s.zona} no es la ${nn} · ${titulo}`);
    assert.equal(s.n, i + 1); assert.ok(s.nombre.startsWith(nn + ' ') && s.nameEn.startsWith(nn + ' '), s.nombre);
    assert.equal(propios[i].id, 'prensa-fnac-palacio-' + s.zona); assert.ok(propios[i].nombre.startsWith(`Palacio de la Prensa · ${nn} `), propios[i].nombre);
    assert.equal(piezas.incluye[i], propios[i].id);
  });
});

test('por pantalla: su parte del bitrate según sus píxeles, nivel 4.0 y el nombre con la zona', () => {
  const g = geometry(LIENZO), rates = g.segments.map(s => segmentKbps(LIENZO, 9000, s));
  assert.deepEqual(rates, [1500, 1500, 1000, 4000, 1000], 'los 9000 kbps repartidos por los píxeles activos');
  assert.ok(Math.abs(rates[3] / rates[2] - 4) < 0.01, 'el frontal tiene 4 veces los píxeles de un lateral');
  for (const s of g.segments) assert.equal(segmentLevel(s, '4.0'), '4.0', s.zona);
  assert.equal(segmentLevel({wall: {w: 4112, h: 512}}, '4.0'), '5.1', 'pasa de 8192 macrobloques');
  assert.deepEqual(g.segments.map(s => segmentFilename(LIENZO, s.n)), ['palacio-prensa-1de5-left-down-1024x768.mp4',
    'palacio-prensa-2de5-right-down-1024x768.mp4', 'palacio-prensa-3de5-left-up-1024x512.mp4',
    'palacio-prensa-4de5-frontal-4096x512.mp4', 'palacio-prensa-5de5-right-up-1024x512.mp4']);
  const job = segmentsJob({ancho: 1920, alto: 1080}, LIENZO, 'cover', {fx: .5, fy: .5, zoom: 1}, tech);
  assert.equal(job.outputs.length, 5); assert.equal(job.bitrateKbps, rates.reduce((a, r) => a + r, 0));
  assert.deepEqual(job.args.filter(a => /^\d+k$/.test(a)).filter((_, i) => i % 3 === 0), rates.map(r => `${r}k`), 'cada pantalla con su bitrate');
  assert.ok(!job.args.includes('5.1'), 'ninguna pantalla pide 5.1');
});

test('la entrega en lienzo: 4096 × 2160 a High@5.1, cada pantalla en su zona y el resto en negro', () => {
  const job = atlasJob({ancho: 1920, alto: 1080}, LIENZO, 'cover', {fx: .5, fy: .5, zoom: 1}, tech), fc = job.args[job.args.indexOf('-filter_complex') + 1];
  assert.deepEqual([job.W, job.H], [4096, 2160]);
  for (const [x, y, w, h] of Object.values(MAPA)) assert.ok(fc.includes(`crop=${w}:${h}:`), `${w}×${h}`);
  assert.match(fc, /\[c1\]pad=4096:2160:0:512:color=black/, 'la 01, baja izquierda (0,512), abre el lienzo en negro');
  for (const [x, y] of LIENZO.zonas.slice(1).map(z => MAPA[z.id])) assert.ok(fc.includes(`overlay=x=${x}:y=${y}:`), `${x},${y}`);
  assert.equal(job.args[job.args.indexOf('-level:v') + 1], '5.1');
  // Y cada pantalla sale de su sitio en la fachada de 6144 × 1280.
  for (const c of ['crop=4096:512:1024:0', 'crop=1024:512:0:0', 'crop=1024:512:5120:0', 'crop=1024:768:1024:512', 'crop=1024:768:4096:512']) assert.ok(fc.includes(c), c);
});

test('resolución nativa: Palacio y Fnac salen a su tamaño exacto; sin ella, el 4K los reduciría', () => {
  for (const [w, h] of [[4096, 2160], [4096, 512], [1008, 4156], [1008, 5936]]) {
    assert.deepEqual([perfilDeSalida({formato: 'custom', ancho: w, alto: h, compatibilidad: 'uhd', nativo: true})].map(p => [p.ancho, p.alto, p.reducida])[0], [w, h, false], `${w}×${h}`);
    assert.equal(perfilDeSalida({formato: 'custom', ancho: w, alto: h, compatibilidad: 'uhd'}).reducida, true, `${w}×${h} sin nativo`);
  }
  // Solo aplica a medidas propias y sigue el techo del códec: 7680×4320 se reduce aunque pida nativo.
  assert.equal(perfilDeSalida({formato: '16:9', compatibilidad: 'uhd', nativo: true}).ancho, 3840);
  assert.equal(perfilDeSalida({formato: 'custom', ancho: 7680, alto: 4320, compatibilidad: 'uhd', nativo: true}).reducida, true);
  assert.equal(nativoCabe(4096, 2160, 25), true); assert.equal(nativoCabe(4096, 2160, 30), false); assert.equal(nativoCabe(1008, 5936, 25), true);
  const nativos = [...PF.formatos.estandar, LIENZO].filter(f => f.nativo).map(f => f.id).sort();
  assert.deepEqual(nativos, ['prensa-fnac-callao5-publicidad', 'prensa-fnac-callao5-torre', 'prensa-fnac-palacio-frontal', 'prensa-fnac-palacio-lienzo']);
});

test('tope por formato: Palacio a 9000 kbps y Fnac a 18 000, con búfer de 1 s a medio llenar', () => {
  assert.equal(PF.ajustes.maxKbps, undefined, 'sin tope común: cada edificio el suyo');
  for (const f of projectFormats(PF, PF.formatos)) {
    const tope = f.id.includes('-palacio-') ? 9000 : 18000;
    assert.equal(f.maxKbps, tope, f.id);
    const size = f.especial ? f.layout.entrega : f.custom;
    const p = capProfileKbps(perfilDeSalida({formato: 'custom', ancho: size[0], alto: size[1], compatibilidad: 'uhd', nativo: !!f.nativo}), f.maxKbps);
    assert.deepEqual([p.ancho, p.alto], size, f.id);
    assert.ok(p.techoKbps <= tope && p.sueloKbps <= tope, f.id);
    assert.equal(p.topeKbps, tope); assert.equal(p.vbvSegundos, 1); assert.equal(p.vbvInicio, 0.5);
  }
  const lienzo = projectFormats(PF, PF.formatos).find(f => f.especial);
  assert.equal(lienzo.nativo, true); assert.equal(lienzo.maxKbps, 9000);
});

test('el lienzo trae sus supuestos y los nombres de zona en español e inglés', () => {
  for (const a of LIENZO.ambiguedades) assert.ok(a.es && a.en, JSON.stringify(a));
  for (const z of LIENZO.zonas) assert.ok(z.nameEn && z.nameEn !== z.nombre, z.id);
  const g = twinGeometry(projectFormats(PF, PF.formatos).find(x => x.especial));
  const en = localizedTwinWarnings(g, (es, en) => en), es = localizedTwinWarnings(g, es => es);
  assert.match(en[0], /^The façade is modelled flat/); assert.match(es[0], /^La fachada se modela plana/);
  // Los avisos de Altadis, en texto, siguen traduciéndose como antes.
  assert.equal(localizedTwinWarnings({warnings: ['VIDEOWALL 2X3 H: nombre y proporción del PDF pendientes de confirmar / PDF name and aspect require confirmation.']}, (es, en) => en)[0], 'VIDEOWALL 2X3 H: PDF name and aspect ratio require confirmation.');
});

test('Fnac: la publicidad y la torre completa llevan aviso; los marcos de la propuesta también', () => {
  assert.deepEqual(byId['prensa-fnac-callao5-publicidad'].custom, [1008, 4156]);
  assert.deepEqual(byId['prensa-fnac-callao5-torre'].custom, [1008, 4156 + 1780]);
  assert.equal(2016 + 2016 + 1904, 4156 + 1780, 'el plano de procesado suma la torre entera');
  assert.deepEqual(byId['prensa-fnac-callao5-programatica'].custom, [1008, 1792]);
  assert.equal(1008 / 1080, 1792 / 1920, 'un mupi de 1080 × 1920 al 93,3 %, sin recorte');
  for (const id of ['publicidad', 'programatica', 'ayuntamiento', 'torre']) {
    const f = byId[`prensa-fnac-callao5-${id}`]; assert.ok(f.aviso?.es && f.aviso?.en, id);
  }
  for (const id of Object.keys(MAPA)) assert.equal(byId[`prensa-fnac-palacio-${id}`].aviso, undefined, id);
});

test('validateFicha rechaza zonas que se solapan, impares, fuera del lienzo o mal contadas', () => {
  const zona = (l, id) => l.zonas.find(z => z.id === id), frontal = f => f.formatos.estandar.find(x => x.id === 'prensa-fnac-palacio-frontal');
  const err = mut => { const f = clone(PF); mut(f.formatos.especiales[0], f); return validateFicha(f, {lists: f.formatos, generalIds}).join(' | '); };
  assert.match(err(l => { zona(l, 'left-up').entrega = [0, 400, 1024, 512]; }), /se solapa con otra zona en la entrega/);
  assert.match(err(l => { zona(l, 'left-down').pared = [1100, 400]; }), /se solapa con otra zona en la pared/);
  assert.match(err(l => { zona(l, 'frontal').entrega = [0, 0, 4095, 512]; }), /píxeles pares/);
  assert.match(err(l => { zona(l, 'right-up').entrega = [3200, 1280, 1024, 512]; }), /se sale de la entrega/);
  assert.match(err(l => { zona(l, 'right-up').pared = [5200, 0]; }), /se sale de la pared/);
  assert.match(err(l => { l.pantallas = 4; }), /pantallas debe ser el número de zonas/);
  assert.match(err(l => { zona(l, 'right-down').entrega = [3072, 512, 32, 768]; }), /64 px o más/);
  assert.match(err(l => { zona(l, 'right-down').id = 'frontal'; }), /id no válido o repetido/);
  assert.match(err(l => { l.maxKbps = 90000; }), /maxKbps/);
  assert.match(err((l, f) => { f.ajustes.compatibilidad = 'fhd'; }), /nativo pide compatibilidad uhd/);
  assert.match(err((l, f) => { frontal(f).custom = [8192, 4320]; }), /nativo pide compatibilidad uhd y caber/);
  assert.match(err((l, f) => { frontal(f).nativo = false; }), /nativo solo puede ser true/);
  assert.match(err((l, f) => { frontal(f).maxKbps = 100; }), /maxKbps/);
  assert.match(err(l => { l.zonas = l.zonas.slice(0, 1); l.pantallas = 1; }), /de 2 a 32 pantallas/);
  assert.match(err(l => { l.ambiguedades = [{es: 'solo en español'}]; }), /ambiguedades debe ser una lista de textos o de \{es, en\}/);
  assert.match(err(l => { zona(l, 'frontal').nameEn = 7; }), /nameEn/);
  // Una tira muy alargada es válida: el Adaptador no la pasa por el perfil fhd (ver la prueba en navegador).
  assert.equal(err(l => { l.zonas.find(z => z.id === 'frontal').entrega = [0, 0, 4096, 128]; }), '');
});

test('los videowalls de Altadis no cambian: rejilla, nivel 4.0 y un mismo bitrate por pantalla', () => {
  const altadis = read('adaptaciones/perfil-cliente-especiales.json').layouts;
  for (const L of altadis) {
    const g = geometry(L), rates = g.segments.map(s => segmentKbps(L, 8000, s));
    assert.equal(g.zonas, undefined, L.id);
    assert.ok(rates.every(r => r === segmentKbps(L, 8000)), L.id);
    for (const s of g.segments) assert.equal(segmentLevel(s, '4.0'), '4.0', L.id);
    assert.match(segmentFilename(L, 1), new RegExp(`^${L.slug}-1de\\d+-\\d+x\\d+\\.mp4$`), L.id);
  }
});

test('el gemelo 3D acepta la fachada del Palacio con sus huecos, y no una pared incompleta cualquiera', () => {
  const f = projectFormats(PF, PF.formatos).find(x => x.especial), g = twinGeometry(f);
  assert.equal(g.allowGaps, true);
  const ref = recommendedReferenceId(f);
  const placed = displayPlacementForReference(g, ref, {formatId: f.id});
  assert.equal(placed.native.screens, 5); assert.equal(placed.pieces.length >= 5, true);
  const roto = {...g, zonas: undefined};
  assert.throws(() => displayPlacementForReference(roto, ref, {formatId: f.id}), /incomplete-wall/);
});

test('El Corte Inglés · Callao: 1044 × 1800 sin reducir, aviso de confirmar y la cuenta de El Corte Inglés lo ve', () => {
  const f = ECI.formatos.estandar[0];
  assert.deepEqual(f.custom, [1044, 1800]); assert.ok(f.aviso?.es && f.aviso?.en);
  const p = perfilDeSalida({formato: 'custom', ancho: 1044, alto: 1800, compatibilidad: ECI.ajustes.compatibilidad});
  assert.deepEqual([p.ancho, p.alto, p.reducida], [1044, 1800, false]);
  assert.match(ECI.notas.es, /Marca Madrid abajo a la derecha/);
  assert.deepEqual(indexForAccount(index, ['elcorteingles']).map(p => p.id), ['callao']);
  assert.deepEqual(indexForAccount(index, ['prensafnac']).map(p => p.id), ['prensa-fnac']);
  assert.ok(!indexForAccount(index, ['callaocitylights']).some(p => ['callao', 'prensa-fnac'].includes(p.id)));
  const merged = mergeProjects(yokup.map(p => ({id: p.id, nombre: p.nombre, estado: p.estado})), index);
  for (const q of ['callao', 'eci-callao', 'callaoeci']) assert.equal(resolveProject(q, merged, index), 'callao', q);
  for (const q of ['prensa-fnac', 'prensafnac', 'palacio-prensa-fnac']) assert.equal(resolveProject(q, merged, index), 'prensa-fnac', q);
  assert.equal(resolveProject('callao-city-lights', merged, index), 'callao-city-lights');
});

test('el índice cuenta bien los formatos y el Stock gana un cliente sin patrones', () => {
  const e = index.find(p => p.id === 'prensa-fnac'), c = index.find(p => p.id === 'callao');
  assert.deepEqual(e.formatos, {estandar: PF.formatos.estandar.length, especiales: 1, myblu: 0});
  assert.deepEqual(e.campanas, PF.campanas.map(x => x.id));
  assert.deepEqual(c.formatos, {estandar: 1, especiales: 0, myblu: 0});
  assert.deepEqual(mapeo.clientes.prensafnac, {tags: ['prensafnac', 'prensa-fnac'], patrones: []});
  // Nunca «palacio»: es otro cliente del Stock.
  assert.ok(mapeo.clientes.palacio, 'el cliente palacio existe');
  assert.ok(!mapeo.clientes.prensafnac.tags.some(t => /^palacio/.test(t)));
});
