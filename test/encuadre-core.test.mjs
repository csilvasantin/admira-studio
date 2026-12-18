import test from 'node:test';
import assert from 'node:assert/strict';
import {interes, focoHacia, cobertura, firma, distancia, planos, ruta, focoEn, coberturaMedia, expresion, cropDinamico,
  instantes, detalle, rutaFija, seguirJob, claseDe, ENCUADRE} from '../adaptaciones/encuadre-core.mjs';
import {exportJob, cropWindow} from '../adaptaciones/adapter-core.mjs';

const H16 = {ancho: 1920, alto: 1080};
const cara = (x, y, w = 160, h = 160, score = 0.9) => ({clase: 'cara', x, y, w, h, score});
const persona = (x, y, w, h, score = 0.8) => ({clase: 'persona', x, y, w, h, score});

test('clases: persona, objetos y muebles de fondo', () => {
  assert.equal(claseDe('person'), 'persona');
  assert.equal(claseDe('dining table'), 'fondo');
  assert.equal(claseDe('bottle'), 'objeto');
});

test('interés: manda la cara; el detalle solo cuenta si no hay nada más', () => {
  const i = interes([persona(1300, 200, 400, 880), cara(1420, 260), {clase: 'objeto', x: 100, y: 800, w: 60, h: 60, score: 0.5}], H16);
  assert.equal(i.cara, true);
  assert.ok(Math.abs(i.punto.x - 1500) < 1 && Math.abs(i.punto.y - 340) < 1);
  // Una cara pequeña dentro de una persona grande también marca el punto.
  const p = interes([persona(1300, 100, 500, 950), cara(1500, 150, 70, 70, 0.7)], H16);
  assert.ok(p.cara && Math.abs(p.punto.y - 185) < 1);
  const d = interes([{clase: 'detalle', x: 100, y: 100, w: 300, h: 300, score: 0.7}, persona(1500, 300, 200, 600)], H16);
  assert.equal(d.principal.clase, 'persona');
  assert.equal(interes([], H16), null);
  // Un objeto dudoso (un plato de batería tomado por paraguas) no es sujeto; una persona dudosa sí.
  assert.equal(interes([{clase: 'objeto', categoria: 'umbrella', x: 1400, y: 300, w: 400, h: 180, score: 0.43}], H16), null);
  assert.ok(interes([persona(1400, 200, 300, 700, 0.42)], H16));
  // Lo que ocupa casi todo el fotograma no es un sujeto.
  assert.equal(interes([{clase: 'objeto', x: 0, y: 0, w: 1920, h: 1080, score: 0.9}], H16), null);
});

test('foco: un 16:9 a 9:16 sigue a la cara de la derecha y deja aire arriba', () => {
  const i = interes([cara(1500, 200)], H16);
  const s = focoHacia(H16, 1080, 1920, i);
  assert.ok(s.fx > 0.85, `fx ${s.fx}`);
  assert.equal(s.fy, 0.5); // en vertical no sobra alto: fy no importa
  assert.equal(cobertura(H16, 1080, 1920, i, {...s, zoom: 1}), 1);
  assert.ok(cobertura(H16, 1080, 1920, i, {fx: 0.5, fy: 0.5, zoom: 1}) < 0.2, 'centrado se pierde la cara');
  // 16:9 → banner 1:1 con zoom: la cara queda hacia el tercio superior.
  const z = focoHacia(H16, 1000, 1000, interes([cara(900, 500)], H16), 1.6);
  const c = cropWindow(H16, 1000, 1000, {...z, zoom: 1.6});
  assert.ok(580 - c.y < c.h * 0.5, 'la cara queda por encima del centro');
});

test('firmas y cambios de plano', () => {
  const rojo = new Uint8ClampedArray(4 * 64).map((_, i) => i % 4 === 0 ? 220 : i % 4 === 3 ? 255 : 10);
  const azul = new Uint8ClampedArray(4 * 64).map((_, i) => i % 4 === 2 ? 220 : i % 4 === 3 ? 255 : 10);
  assert.equal(distancia(firma(rojo), firma(rojo)), 0);
  assert.equal(distancia(firma(rojo), firma(azul)), 1);
  const m = [rojo, rojo, azul, azul, rojo].map((px, i) => ({t: i * 0.5, firma: firma(px)}));
  assert.deepEqual(planos(m), [0, 2, 4]);
  m[4].continua = true; // el detector vio que el cambio no fue instantáneo
  assert.deepEqual(planos(m), [0, 2]);
});

test('ruta: plano fijo con la mediana, salto seco en el corte y foco interpolado', () => {
  const izq = firma(new Uint8ClampedArray(256).fill(40)), der = firma(new Uint8ClampedArray(256).fill(200));
  const muestras = [
    ...[0, 0.5, 1, 1.5].map(t => ({t, firma: izq, cajas: [cara(200 + t * 4, 300)]})),
    ...[2, 2.5, 3].map(t => ({t, firma: der, cajas: [cara(1600, 300)]})),
  ];
  muestras[4].inicio = 1.84; // corte afinado por el detector
  const r = ruta(muestras, H16, 1080, 1920);
  assert.equal(r[0].t, 0);
  assert.ok(r[0].fx < 0.1);
  const corte = r.find((p, i) => i && p.corte);
  assert.equal(corte.t, 1.84);
  assert.ok(corte.fx > 0.9);
  assert.equal(r.filter(p => p.corte).length, 2);
  assert.equal(focoEn(r, 1.83).fx, r[0].fx); // el plano 1 se mantiene hasta el corte
  assert.equal(focoEn(r, 1.85).fx, corte.fx);
  assert.equal(rutaFija(r), false);
  assert.ok(coberturaMedia(muestras, H16, 1080, 1920, {zoom: 1}, r) > 0.99);
  assert.ok(coberturaMedia(muestras, H16, 1080, 1920, {fx: 0.5, fy: 0.5, zoom: 1}, null) < 0.3);
});

test('ruta: un sujeto que cruza el plano se sigue con velocidad limitada y pocos puntos', () => {
  const f = firma(new Uint8ClampedArray(256).fill(90));
  const muestras = Array.from({length: 41}, (_, k) => ({t: k * 0.5, firma: f, cajas: [persona(100 + k * 40, 200, 200, 700)]}));
  const r = ruta(muestras, H16, 1080, 1920);
  assert.ok(r.length >= 2 && r.length <= ENCUADRE.claves);
  for (let i = 1; i < r.length; i++) {
    const v = Math.abs(r[i].fx - r[i - 1].fx) / (r[i].t - r[i - 1].t);
    assert.ok(v <= ENCUADRE.velocidad + 1e-6, `velocidad ${v}`);
  }
  assert.ok(r[r.length - 1].fx > r[0].fx + 0.5);
});

test('ruta sin detecciones: foco base y ruta fija', () => {
  const f = firma(new Uint8ClampedArray(256).fill(90));
  const r = ruta([0, 0.5, 1].map(t => ({t, firma: f, cajas: []})), H16, 1080, 1920, {base: {fx: 0.3, fy: 0.5}});
  assert.equal(rutaFija(r), true);
  assert.equal(r[0].fx, 0.3);
  assert.deepEqual(ruta([], H16, 1080, 1920), []);
});

test('expresión de FFmpeg: escalones en los cortes y rampas dentro del plano', () => {
  const r = [{t: 0, fx: 0, fy: 0.5, corte: true}, {t: 2, fx: 0.5, fy: 0.5}, {t: 3, fx: 1, fy: 0.5, corte: true}];
  assert.equal(expresion(r, 'fx', f => f * 840), 'if(lt(t,2),0+420*(t-0)/2,if(lt(t,3),420,840))');
  // Muchos planos: árbol equilibrado, poca anidación (FFmpeg no pasa de ~100 niveles) y mismo valor.
  const largo = Array.from({length: 300}, (_, k) => ({t: k, fx: (k % 7) / 6, fy: 0.5, corte: k % 3 === 0}));
  const e = expresion(largo, 'fx', f => f * 840);
  let prof = 0, max = 0; for (const ch of e) { if (ch === '(') max = Math.max(max, ++prof); else if (ch === ')') prof--; }
  assert.ok(max < 40, `anidación ${max}`);
  const evalua = (ex, t) => Function('t', `const lt=(a,b)=>a<b?1:0,iff=(c,a,b)=>c?a:b;return ${ex.replace(/if\(/g, 'iff(')};`)(t);
  for (const tt of [0, 0.5, 1, 2.5, 150.2, 299, 400]) {
    const f = focoEn(largo, tt), esperado = Math.round(f.fx * 840 / 2) * 2;
    assert.ok(Math.abs(evalua(e, tt) - esperado) <= 2, `t=${tt}`);
  }
  assert.equal(expresion([{t: 0, fx: 1, fy: 0.5, corte: true}, {t: 2, fx: 0, fy: 0.5}], 'fx', f => f * 840), 'if(lt(t,2),840-840*(t-0)/2,0)');
  const crop = cropDinamico(H16, 1080, 1920, {zoom: 1, fx: 0.5, fy: 0.5}, r);
  assert.match(crop, /^crop=606:1080:x='if\(lt\(t,2\),0\+/);
  assert.match(crop, /:y='0'$/);
});

test('seguirJob cambia solo el recorte fijo del grafo', () => {
  const s = {modo: 'cover', fx: 0.5, fy: 0.5, zoom: 1};
  const job = exportJob(H16, {ancho: 1080, alto: 1920, techoKbps: 8000, h264: 'high@4.1'}, {fps: 25, bitrateKbps: 6000}, 'cover', s, 'clip.mp4', 'vertical');
  const r = [{t: 0, fx: 0.1, fy: 0.5, corte: true}, {t: 4, fx: 0.9, fy: 0.5, corte: true}];
  const nuevo = seguirJob(job, H16, 1080, 1920, s, r);
  const g = nuevo.args[nuevo.args.indexOf('-filter_complex') + 1];
  assert.match(g, /crop=606:1080:x='if\(lt\(t,4\),\d+,\d+\)':y='0',scale=1080:1920:/);
  assert.equal(nuevo.encuadre, 'sujeto');
  assert.equal(seguirJob(job, H16, 1080, 1920, s, [{t: 0, fx: 0.2, fy: 0.5, corte: true}]), job);
  const blur = exportJob(H16, {ancho: 1080, alto: 1920, techoKbps: 8000, h264: 'high@4.1'}, {fps: 25, bitrateKbps: 6000}, 'blur', s, 'clip.mp4', 'vertical');
  assert.equal(seguirJob(blur, H16, 1080, 1920, s, r), blur);
});

test('instantes: paso de 0,5 s y como mucho ENCUADRE.muestras', () => {
  assert.deepEqual(instantes(2), [0, 0.5, 1, 1.5]);
  const largo = instantes(600);
  assert.ok(largo.length <= ENCUADRE.muestras && largo.length >= ENCUADRE.muestras - 1);
  assert.deepEqual(instantes(0), [0]);
});

test('detalle: encuentra la zona con textura y descarta la imagen plana', () => {
  const w = 64, h = 36, g = new Uint8Array(w * h).fill(120);
  assert.equal(detalle(g, w, h), null);
  for (let y = 8; y < 20; y++) for (let x = 44; x < 58; x++) g[y * w + x] = (x + y) % 2 ? 250 : 10;
  const d = detalle(g, w, h);
  assert.ok(d && d.x > 38 && d.x + d.w < 62 && d.y > 3 && d.y + d.h < 25, JSON.stringify(d));
});
