// Carlos (10-dic-2026): en la Demo Ventiladores de admira.live el visor de Stock pedía sesión aunque Carlos estaba dentro
// (la cookie __Host-pixeria_session es SameSite=Lax y no viaja en un iframe de otro sitio). La confirmación pasa a venir
// de ESTA página (que sí tiene la sesión) por postMessage a un origen admira.live concreto.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app = readFileSync('app.js', 'utf8');
const src = app.slice(app.indexOf('    const IMPORT_HOSTS'), app.indexOf('    // ── FIN AVISO AL ANFITRIÓN'));
const api = new Function(src + '; return {IMPORT_HOSTS, importHostVideoId, importHostDetect, importHostReport, setOrigins:o=>{importHostOrigins=o;}, get origins(){return importHostOrigins;}};')();

const mkWin = (opts = {}) => {
  const sent = [];
  const ventana = { postMessage: (m, o) => sent.push({ m, o }), closed: false };
  const store = {};
  const win = { name: opts.name || '', opener: opts.opener ? ventana : null, parent: null, location: { ancestorOrigins: opts.ancestors || [] },
    sessionStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } } };
  win.parent = opts.framed ? ventana : win;
  return { win, sent };
};

test('importHostVideoId: v= y youtu.be, 11 caracteres', () => {
  assert.equal(api.importHostVideoId('https://www.youtube.com/watch?v=LYH6KEhfGvc'), 'LYH6KEhfGvc');
  assert.equal(api.importHostVideoId('https://youtu.be/LYH6KEhfGvc?t=3'), 'LYH6KEhfGvc');
  assert.equal(api.importHostVideoId('https://example.com/x'), '');
});

test('importHostDetect: solo orígenes admira.live; referrer, ancestorOrigins o nombre de la ventana', () => {
  const { win } = mkWin();
  assert.deepEqual(api.importHostDetect(win, { referrer: 'https://www.admira.live/windows95/' }), ['https://www.admira.live']);
  assert.deepEqual(api.importHostDetect(mkWin({ ancestors: ['https://admira.live'] }).win, { referrer: '' }), ['https://admira.live']);
  assert.deepEqual(api.importHostDetect(mkWin().win, { referrer: 'https://evil.example/' }), [], 'un origen ajeno nunca recibe nada');
  assert.deepEqual(api.importHostDetect(mkWin({ name: 'admira-importer' }).win, { referrer: '' }), api.IMPORT_HOSTS);
  // tras redirecciones (login) el referrer se pierde: se recuerda de la pestaña
  const m = mkWin(); api.importHostDetect(m.win, { referrer: 'https://www.admira.live/' });
  assert.deepEqual(api.importHostDetect(m.win, { referrer: '' }), ['https://www.admira.live']);
});

test('importHostReport: opener y parent, con targetOrigin concreto (nunca *) y sin origen no hay envío', () => {
  const a = mkWin({ opener: true });
  api.setOrigins([]); assert.equal(api.importHostReport('result', { ok: true }, a.win, {}), 0);
  api.setOrigins(['https://www.admira.live']);
  assert.equal(api.importHostReport('result', { ok: true, id: 'X', videoId: 'LYH6KEhfGvc' }, a.win, {}), 1);
  assert.equal(a.sent[0].o, 'https://www.admira.live');
  assert.deepEqual({ s: a.sent[0].m.source, t: a.sent[0].m.type, ok: a.sent[0].m.ok, id: a.sent[0].m.id, v: a.sent[0].m.videoId }, { s: 'admira-studio-importer', t: 'result', ok: true, id: 'X', v: 'LYH6KEhfGvc' });
  const b = mkWin({ framed: true });
  assert.equal(api.importHostReport('session', {}, b.win, {}), 1);
  assert.ok(b.sent.every(x => x.o !== '*'));
  api.setOrigins(api.IMPORT_HOSTS.slice());
  assert.equal(api.importHostReport('start', {}, mkWin({ opener: true }).win, {}), 2);
  assert.equal(api.importHostReport('start', {}, mkWin().win, {}), 0, 'sin opener ni parent no hay a quién avisar');
});

test('el handoff y runImport avisan: sesión, inicio y resultado de cada vídeo (también sin sesión / sin nodos)', () => {
  assert.match(app, /importHostOrigins = importHostDetect\(window, document\);\s*importHostReport\('session'/);
  assert.match(app, /importHostReport\('start', \{ videoId: importHostVideoId\(url\)/);
  assert.match(app, /importHostReport\('result', \{ videoId: importHostVideoId\(url\), formato: fmt, ok: !!\(r && r\.ok\), id: \(r && r\.id\)/);
  assert.match(app, /reason: 'sesion'/);
  assert.match(app, /reason: 'nodos'/);
});
