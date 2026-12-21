// Callao City Lights (Carlos, 21-dic-2026): proyecto y formatos del Circuito Gran Vía en el Adaptador.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateFicha, projectFormats, projectCampaigns, resolveProject, mergeProjects, indexForAccount, projectsForAccount,
  baseFormats, adaptationFormats, capProfileKbps} from '../adaptaciones/proyectos-core.mjs';
import {createCatalog} from '../adaptaciones/format-catalog.mjs';
import {perfilDeSalida} from '../assets/signage-perfiles.js';
import {clientesDe} from '../functions/_pieza-cliente.js';
import {exportJob, vbvSeconds, vbvArgs} from '../adaptaciones/adapter-core.mjs';
import {atlasJob, segmentsJob} from '../adaptaciones/especiales-core.mjs';
import {crearJob, crearDefaults} from '../adaptaciones/crear-core.mjs';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const ficha = read('adaptaciones/proyectos/callao-city-lights.json');
const index = read('adaptaciones/proyectos/index.json').proyectos;
const yokup = read('adaptaciones/proyectos/yokup.json').proyectos;
const mapeo = read('data/clientes-mapeo.json');
const lists = {estandar: ficha.formatos.estandar, especiales: []};
const generalIds = createCatalog(false).map(f => f.id);
const byId = Object.fromEntries(ficha.formatos.estandar.map(f => [f.id, f]));

// La especificación técnica oficial (2022, modificada en 2023): ancho × alto y cortes entre pantallas.
const OFICIAL = {
  'callao-city-lights-cines-callao-plaza': [[1696, 1664], null],
  'callao-city-lights-cines-callao-gran-via': [[2144, 1664], null],
  'callao-city-lights-rialto-marquesina': [[2256, 432], [480, 1392, 384]],
  'callao-city-lights-lope-de-vega-marquesina': [[3552, 432], [672, 2208, 672]],
  'callao-city-lights-lope-de-vega-hall': [[3816, 792], [1224, 1368, 1224]],
  'callao-city-lights-coliseum-marquesina': [[2592, 336], [576, 1440, 576]],
  'callao-city-lights-coliseum-hall': [[1800, 432], null],
};
// Renovadas con LG en noviembre de 2026 sin resolución publicada: llevan aviso de provisional.
const PROVISIONALES = ['callao-city-lights-lope-de-vega-marquesina', 'callao-city-lights-lope-de-vega-hall',
  'callao-city-lights-coliseum-marquesina', 'callao-city-lights-coliseum-hall'];

test('la ficha es válida, con el id de Yokup y sin pisar la biblioteca general', () => {
  assert.deepEqual(validateFicha(ficha, {lists, file: 'callao-city-lights.json', yokupIds: yokup.map(p => p.id), generalIds}), []);
  assert.ok(yokup.some(p => p.id === 'callao-city-lights' && p.nombre === 'Callao City Lights' && p.estado === 'activo'));
  for (const f of ficha.formatos.estandar) assert.ok(f.id.startsWith('callao-city-lights-'), f.id);
});

test('los 7 archivos de entrega son los de la especificación oficial, con sus cortes', () => {
  assert.deepEqual(Object.keys(byId).sort(), Object.keys(OFICIAL).sort());
  for (const [id, [size, tramos]] of Object.entries(OFICIAL)) {
    assert.deepEqual(byId[id].custom, size, id);
    assert.deepEqual(byId[id].tramos ?? null, tramos, id);
    assert.equal(!!byId[id].aviso, PROVISIONALES.includes(id), id);
  }
});

test('cada formato sale a su resolución nativa en 4K y con el tope de 8000 kbps', () => {
  assert.equal(ficha.ajustes.compatibilidad, 'uhd');
  assert.equal(ficha.ajustes.maxKbps, 8000);
  for (const f of projectFormats(ficha, lists)) {
    const p = capProfileKbps(perfilDeSalida({formato: 'custom', ancho: f.custom[0], alto: f.custom[1], compatibilidad: 'uhd'}), ficha.ajustes.maxKbps);
    assert.deepEqual([p.ancho, p.alto], f.custom, `${f.id} no se reduce`);
    assert.equal(p.reducida, false, f.id);
    assert.ok(p.techoKbps <= 8000 && p.sueloKbps <= 8000, f.id);
    assert.equal(p.topeKbps, 8000); assert.equal(p.vbvSegundos, 1);
    assert.equal(f.proyecto, 'callao-city-lights');
    assert.equal(f.fps, 25);
  }
});

test('capProfileKbps solo baja, nunca sube, y sin tope deja el perfil igual', () => {
  const uhd = perfilDeSalida({formato: 'custom', ancho: 3552, alto: 432, compatibilidad: 'uhd'});
  assert.equal(uhd.techoKbps, 20000);
  assert.equal(capProfileKbps(uhd, undefined), uhd);
  // Un tope por encima del techo no sube nada, pero el búfer de 1 s a medias se aplica igual.
  const alto = capProfileKbps(uhd, 30000);
  assert.deepEqual([alto.techoKbps, alto.sueloKbps, alto.topeKbps, alto.vbvSegundos, alto.vbvInicio], [20000, 6000, 30000, 1, 0.5]);
  const fhd = capProfileKbps(perfilDeSalida({formato: '16:9', compatibilidad: 'fhd'}), 8000);
  assert.deepEqual([fhd.techoKbps, fhd.topeKbps, fhd.vbvSegundos], [8000, 8000, 1]);
  assert.equal(capProfileKbps(uhd, 'x'), uhd);
  assert.equal(capProfileKbps(uhd, 100), uhd, 'fuera de rango: se ignora');
  const capped = capProfileKbps(uhd, 4000);
  assert.deepEqual([capped.techoKbps, capped.sueloKbps, capped.topeKbps, capped.vbvSegundos, capped.vbvInicio], [4000, 4000, 4000, 1, 0.5]);
  assert.equal(uhd.techoKbps, 20000, 'no muta el perfil original');
});

test('validateFicha rechaza tramos, avisos y topes mal escritos', () => {
  const broken = mutate => { const copy = JSON.parse(JSON.stringify(ficha)); mutate(copy); return validateFicha(copy, {lists: {estandar: copy.formatos.estandar, especiales: []}}); };
  const rialto = copy => copy.formatos.estandar.find(f => f.id === 'callao-city-lights-rialto-marquesina');
  assert.match(broken(c => { rialto(c).tramos = [480, 1392, 380]; }).join(), /tramos/);
  assert.match(broken(c => { rialto(c).tramos = [2256]; }).join(), /tramos/);
  assert.match(broken(c => { rialto(c).tramos = [480, -1392, 3168]; }).join(), /tramos/);
  assert.match(broken(c => { rialto(c).tramos = '480,1392,384'; }).join(), /tramos/);
  assert.match(broken(c => { rialto(c).aviso = {es: 'solo español'}; }).join(), /aviso/);
  assert.match(broken(c => { c.ajustes.maxKbps = 9000.5; }).join(), /maxKbps/);
  assert.match(broken(c => { c.ajustes.maxKbps = 100000; }).join(), /maxKbps/);
  assert.deepEqual(broken(c => { delete c.ajustes.maxKbps; }), []);
});

test('el índice cuadra con la ficha y el selector la marca como proyecto propio', () => {
  const entry = index.find(p => p.id === 'callao-city-lights');
  assert.equal(entry.archivo, 'callao-city-lights.json');
  assert.equal(entry.cliente, ficha.cliente);
  assert.deepEqual(entry.alias, ficha.alias);
  assert.deepEqual(entry.formatos, {estandar: 7, especiales: 0, myblu: 0});
  assert.deepEqual(entry.campanas, ficha.campanas.map(c => c.id));
  const merged = mergeProjects(yokup.map(p => ({id: p.id, nombre: p.nombre, estado: p.estado})), index);
  assert.equal(merged.find(p => p.id === 'callao-city-lights')?.propios, true);
  // El proyecto «callao» de Yokup (nº 206) es El Corte Inglés de Callao: no se confunde con este.
  assert.notEqual(resolveProject('callao', merged, index), 'callao-city-lights');
  const live = mergeProjects([...yokup, {id: 'callao', nombre: 'El Corte Inglés', estado: 'activo'}], index);
  assert.equal(resolveProject('callao', live, index), 'callao');
  for (const q of ['callao-city-lights', 'callaocitylights', 'circuito-gran-via', 'Callao-City-Lights']) assert.equal(resolveProject(q, merged, index), 'callao-city-lights', q);
});

test('una cuenta de Callao City Lights ve solo su proyecto, con vertical y horizontal de siempre', () => {
  assert.deepEqual(indexForAccount(index, ['callaocitylights']).map(p => p.id), ['callao-city-lights']);
  const projects = mergeProjects([], index);
  assert.deepEqual(projectsForAccount(projects, ['callaocitylights']).map(p => p.id), ['callao-city-lights']);
  assert.ok(!indexForAccount(index, ['altadis']).some(p => p.id === 'callao-city-lights'));
  const formats = [...createCatalog(false), ...projectFormats(ficha, lists)];
  // Ningún formato de Callao mide 1080 × 1920 ni 1920 × 1080: entran los de la biblioteca, delante de los suyos.
  assert.deepEqual(baseFormats('callao-city-lights', formats).map(f => f.id), ['9:16', '16:9']);
  const own = adaptationFormats('callao-city-lights', formats).map(f => f.id);
  assert.deepEqual(own, ['9:16', '16:9', ...ficha.formatos.estandar.map(f => f.id)]);
});

test('las campañas eligen los archivos de cada sede', () => {
  const campaigns = Object.fromEntries(projectCampaigns(ficha).map(c => [c.id, c]));
  assert.ok(campaigns['callao-city-lights-circuito']);
  assert.deepEqual(ficha.campanas.find(c => c.id === 'callao-city-lights-cines-callao').incluye,
    ['callao-city-lights-cines-callao-plaza', 'callao-city-lights-cines-callao-gran-via']);
  assert.equal(ficha.campanas.find(c => c.id === 'callao-city-lights-teatros').incluye.length, 5);
});

test('el Stock reconoce el contenido de Callao City Lights sin quedarse con lo que solo dice «Callao»', () => {
  assert.ok(mapeo.clientes.callaocitylights);
  assert.deepEqual(clientesDe({id: 'a', title: 'Spot navidad Callao City Lights'}), ['callaocitylights']);
  assert.deepEqual(clientesDe({id: 'b', title: 'Pieza', tags: ['callao-city-lights']}), ['callaocitylights']);
  assert.deepEqual(clientesDe({id: 'c', title: 'Pieza', tags: ['callaocitylights_cines_callao']}), ['callaocitylights']);
  assert.deepEqual(clientesDe({id: 'f', title: 'Spot Callao-City-Lights navidad'}), ['callaocitylights']);
  assert.deepEqual(clientesDe({id: 'g', title: 'callao_city_lights spot'}), ['callaocitylights']);
  assert.deepEqual(clientesDe({id: 'd', title: 'Correos · Plaza de Callao 2'}), []);
  // «CallaoCityLights» todo junto es como se titulan piezas del Stock etiquetadas #callao (El Corte Inglés de Callao):
  // no cambian de dueño por este cliente.
  assert.deepEqual(clientesDe({id: 'h', title: 'CallaoCityLights · El Corte Inglés · contenido + PortAventura 50/50', tags: ['callao', 'callaoeci']}), ['elcorteingles']);
  assert.deepEqual(clientesDe({id: 'i', title: 'CallaoCityLights · Fnac', tags: ['callao', 'callaofnac']}), []);
  assert.deepEqual(clientesDe({id: 'e', title: 'Cartel de El Corte Inglés en Callao'}), ['elcorteingles']);
});

// Medidas con FFmpeg nativo y vídeo con mucho ruido: ver la tabla de docs/callao-city-lights-formatos.md.
test('con tope, Adaptar, Crear y los videowalls codifican con búfer de 1 s que arranca a medias; sin tope, como siempre', () => {
  const arg = (args, flag) => args[args.indexOf(flag) + 1];
  const src = {ancho: 1920, alto: 1080, fps: 25, bitrateKbps: 0};
  const f = byId['callao-city-lights-lope-de-vega-hall'];
  const profile = capProfileKbps(perfilDeSalida({formato: 'custom', ancho: f.custom[0], alto: f.custom[1], compatibilidad: 'uhd'}), 8000);
  const technical = {bitrateKbps: profile.techoKbps, vbvSegundos: profile.vbvSegundos, vbvInicio: profile.vbvInicio, h264Perfil: 'high', h264Nivel: '5.1', fps: 25};
  const FLAGS = ['-b:v', '-maxrate', '-bufsize', '-rc_init_occupancy'], TOPE = ['8000k', '8000k', '8000k', '4000000'];
  const job = exportJob(src, profile, technical, 'cover', {fx: .5, fy: .5, zoom: 1}, 'pieza', f.id);
  assert.deepEqual(FLAGS.map(x => arg(job.args, x)), TOPE);
  const crea = crearJob({src, profile, technical, kind: 'video', s: {fx: .5, fy: .5, zoom: 1}, cfg: {...crearDefaults(), receta: 'barrido'}, seconds: 10, name: 'pieza', id: f.id});
  assert.deepEqual(FLAGS.map(x => arg(crea.args, x)), TOPE);
  // Sin tope, todo como antes: búfer de 2 s y sin -rc_init_occupancy.
  const libre = exportJob(src, perfilDeSalida({formato: '16:9', compatibilidad: 'fhd'}), {bitrateKbps: 8000}, 'cover', {fx: .5, fy: .5, zoom: 1}, 'pieza', '16:9');
  assert.equal(arg(libre.args, '-bufsize'), '16000k'); assert.ok(!libre.args.includes('-rc_init_occupancy'));
  // Videowall segmentado (el ESPECIAL 5x1 de Altadis): con un tope hipotético, también la entrega y cada pantalla.
  const wall = read('adaptaciones/perfil-cliente-especiales.json').layouts[0];
  const wallTech = {bitrateKbps: 8000, h264Perfil: 'high', h264Nivel: '5.1', segmentPerfil: 'high', segmentNivel: '4.0'};
  const atlasLibre = atlasJob(src, wall, 'cover', {fx: .5, fy: .5, zoom: 1}, wallTech);
  assert.equal(arg(atlasLibre.args, '-bufsize'), '16000k'); assert.ok(!atlasLibre.args.includes('-rc_init_occupancy'));
  const atlasTope = atlasJob(src, wall, 'cover', {fx: .5, fy: .5, zoom: 1}, {...wallTech, vbvSegundos: 1, vbvInicio: 0.5});
  assert.deepEqual(FLAGS.map(x => arg(atlasTope.args, x)), TOPE);
  const seg = segmentsJob(src, wall, 'cover', {fx: .5, fy: .5, zoom: 1}, {...wallTech, vbvSegundos: 1, vbvInicio: 0.5});
  const at = seg.args.indexOf('-bufsize'); assert.equal(seg.args[at + 1], seg.args[seg.args.indexOf('-maxrate') + 1]); assert.equal(seg.args[at + 2], '-rc_init_occupancy');
  assert.equal(vbvSeconds({}), 2); assert.equal(vbvSeconds({vbvSegundos: 1}), 1); assert.equal(vbvSeconds({vbvSegundos: 0}), 2); assert.equal(vbvSeconds({vbvSegundos: 7}), 2);
  assert.deepEqual(vbvArgs({vbvSegundos: 1, vbvInicio: 1}, 8000), ['-bufsize', '8000k'], 'vbvInicio fuera de (0, 1): no se toca');
});
