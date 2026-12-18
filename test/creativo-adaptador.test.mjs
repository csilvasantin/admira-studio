import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {NIVELES, ratioIA, lienzo, necesitaCreativo, peticion, bordes, mascaraRect, fundido, clave, ventanaEn, mensaje} from '../adaptaciones/creativo-adaptador.mjs';
import {aiJob, goodVideoJob} from '../adaptaciones/ia-core.mjs';
import {exportJob, stillJob} from '../adaptaciones/adapter-core.mjs';

const V = {ancho: 1080, alto: 1920}, H = {ancho: 1920, alto: 1080};

test('proporción admitida más cercana', () => {
  assert.equal(ratioIA(1920, 1080)[0], '16:9');
  assert.equal(ratioIA(1080, 1920)[0], '9:16');
  assert.equal(ratioIA(3840, 1080)[0], '21:9');
  assert.equal(ratioIA(1000, 1000)[0], '1:1');
  assert.equal(ratioIA(1080, 1350)[0], '4:5');
});

test('lienzo: vertical a horizontal, original centrado y laterales por inventar', () => {
  const g = lienzo(V, 1920, 1080);
  assert.equal(g.ratio, '16:9');
  assert.deepEqual([g.ancho, g.alto], [1536, 864]);
  assert.deepEqual(g.ventana, {x: 0, y: 0, w: 1536, h: 864});
  assert.deepEqual(g.original, {x: 525, y: 0, w: 486, h: 864});
  assert.ok(g.relleno > 0.68 && g.relleno < 0.69);
  assert.equal(g.extremo, false);
  assert.deepEqual(bordes(g), {izq: true, der: true, arr: false, aba: false});
  // BEST trabaja a 2K: lienzo mayor, misma geometría relativa.
  const b = lienzo(V, 1920, 1080, NIVELES.best);
  assert.deepEqual([b.ancho, b.alto], [2048, 1152]);
});

test('lienzo: banner 32:9 dentro de un 21:9, con aviso de extremo', () => {
  const g = lienzo(H, 3840, 1080);
  assert.equal(g.ratio, '21:9');
  assert.equal(g.ventana.w, 1536);
  assert.equal(g.ventana.h, 432);
  assert.deepEqual(g.original, {x: 384, y: g.ventana.y, w: 768, h: 432});
  assert.equal(g.extremo, true);
});

test('mismo formato que la fuente: no hay nada que inventar', () => {
  assert.equal(necesitaCreativo(H, 1920, 1080), false);
  assert.equal(necesitaCreativo(H, 1280, 720), false);
  assert.equal(necesitaCreativo(H, 1080, 1080), true);
});

test('petición: GOOD sin tamaño, BEST a 2K, ambiente acotado', () => {
  const g = lienzo(V, 1920, 1080);
  const good = peticion('data:image/jpeg;base64,AA==', g, NIVELES.good, 'luz cálida');
  assert.equal(good.model, 'gemini-2.5-flash-image');
  assert.equal(good.aspect_ratio, '16:9');
  assert.equal('image_size' in good, false);
  assert.match(good.prompt, /x=525, y=0, width=486, height=864/);
  assert.match(good.prompt, /Atmosphere for the new areas: luz cálida$/);
  const best = peticion('x', g, NIVELES.best, 'y'.repeat(900));
  assert.equal(best.model, 'gemini-3-pro-image-preview');
  assert.equal(best.image_size, '2K');
  assert.ok(best.prompt.length < good.prompt.length + 450);
});

test('máscara: funde solo los bordes que tocan contenido nuevo', () => {
  const px = fundido(1080, 1920);
  assert.equal(px, 16);
  const r = mascaraRect(486, 864, {izq: true, der: true, arr: false, aba: false}, px);
  assert.equal(r.x, 16); assert.equal(r.w, 486 - 32);
  assert.ok(r.y < 0 && r.y + r.h > 864);
});

test('ventana dentro de la imagen devuelta aunque cambie la resolución', () => {
  const g = lienzo(H, 3840, 1080);
  const w = ventanaEn(g, 3072, 1316);
  assert.deepEqual(w, {x: 0, y: Math.round(g.ventana.y * 2), w: 3072, h: 864});
});

test('clave estable y distinta por nivel', async () => {
  const a = await clave({fuente: 'stock:1', W: 1920, H: 1080, nivel: 'good'});
  assert.equal(a, await clave({fuente: 'stock:1', W: 1920, H: 1080, nivel: 'good', ambiente: ' '}));
  assert.notEqual(a, await clave({fuente: 'stock:1', W: 1920, H: 1080, nivel: 'best'}));
  assert.match(a, /^[a-f0-9]{64}$/);
});

test('mensajes humanos', () => {
  assert.match(mensaje('session'), /Inicia sesión/);
  assert.match(mensaje('dudoso'), /cobrado/);
  assert.match(mensaje('gemini-404'), /Usa GOOD/);
});

test('FFmpeg: fondo generado + original intacto con fundido (imagen fija)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'creativo-'));
  const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], {cwd: dir});
  ff('-f', 'lavfi', '-i', 'color=c=red:s=1080x1920', '-frames:v', '1', 'input.png');       // original vertical
  ff('-f', 'lavfi', '-i', 'color=c=blue:s=1536x864', '-frames:v', '1', 'ai-background.png'); // «lo generado»
  // Máscara del original a tamaño de salida (608×1080): blanco con 16 px de fundido a izquierda y derecha.
  ff('-f', 'lavfi', '-i', 'color=c=black:s=608x1080', '-vf', "drawbox=x=16:y=0:w=576:h=1080:c=white:t=fill,gblur=sigma=6", '-frames:v', '1', 'ai-mask.png');
  const base = exportJob(V, {ancho: 1920, alto: 1080, techoKbps: 8000, h264: 'high@4.1'}, {fps: 25, bitrateKbps: 4000}, 'blur', {fx: .5, fy: .5, zoom: 1}, 'x', '16:9');
  const job = stillJob(aiJob(base, V, {ancho: 1920, alto: 1080}, {fx: .5, fy: .5, zoom: 1}, 'blob:bg', {mascara: 'blob:mask'}), 1, 'input.png');
  assert.equal(job.extraFiles.length, 2);
  const g = job.args[job.args.indexOf('-filter_complex') + 1];
  assert.match(g, /alphamerge/);
  ff(...job.args.map(a => a === 'output.mp4' ? 'out.mp4' : a));
  ff('-i', 'out.mp4', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'f.rgb');
  const px = readFileSync(join(dir, 'f.rgb')), at = (x, y) => [...px.subarray((y * 1920 + x) * 3, (y * 1920 + x) * 3 + 3)];
  const [r1, , b1] = at(960, 540), [r2, , b2] = at(100, 540), [r3, , b3] = at(672, 540);
  assert.ok(r1 > 200 && b1 < 60, `centro ${at(960, 540)}`);  // original
  assert.ok(b2 > 200 && r2 < 60, `margen ${at(100, 540)}`);  // generado
  assert.ok(r3 > 40 && b3 > 40, `costura ${at(672, 540)}`);  // mezcla en el borde
  writeFileSync(join(dir, 'ok'), '1');
});

test('FFmpeg: Creativo vídeo GOOD se exporta tal cual, con el audio de la fuente', () => {
  const dir = mkdtempSync(join(tmpdir(), 'creativo-good-'));
  const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], {cwd: dir});
  ff('-f', 'lavfi', '-i', 'color=c=red:s=540x960:r=30:d=2', '-f', 'lavfi', '-i', 'sine=f=440:d=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', '-f', 'mp4', 'input');
  ff('-f', 'lavfi', '-i', 'color=c=green:s=1920x1080:r=25:d=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-f', 'mp4', 'good-video.mp4');
  const V2 = {ancho: 540, alto: 960, duracion: 2};
  const base = exportJob(V2, {ancho: 1920, alto: 1080, techoKbps: 8000, h264: 'high@4.1'}, {fps: 25, bitrateKbps: 4000}, 'blur', {fx: .5, fy: .5, zoom: 1}, 'x', '16:9');
  const job = goodVideoJob(base, {ancho: 1920, alto: 1080}, 'blob:good');
  assert.deepEqual(job.extraFiles, [{name: 'good-video.mp4', url: 'blob:good'}]);
  assert.match(job.args[job.args.indexOf('-filter_complex') + 1], /^\[1:v\]scale=1920:1080:flags=[^,]+,fps=25,setsar=1\[out\]$/);
  ff(...job.args.map(a => a === 'output.mp4' ? 'out.mp4' : a));
  const info = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height', '-of', 'csv=p=0', 'out.mp4'], {cwd: dir}).toString();
  assert.match(info, /video,1920,1080/); assert.match(info, /audio/);
  ff('-i', 'out.mp4', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'f.rgb');
  const px = readFileSync(join(dir, 'f.rgb')), [r, g] = [...px.subarray((540 * 1920 + 960) * 3, (540 * 1920 + 960) * 3 + 2)];
  assert.ok(g > 100 && r < 60, `el vídeo de GOOD, no la fuente: ${r},${g}`);
});
