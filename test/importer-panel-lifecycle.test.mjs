import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(process.env.ADMIRA_IMPORTER_SIDEPANEL_SOURCE ||
  new URL('../extensions/admira-studio-importer/sidepanel.js', import.meta.url), 'utf8');
const panelStart = source.indexOf('async function runPanelImport(target, openerTabId)');
const panelEnd = source.indexOf("\ndocument.getElementById('panelImport').addEventListener", panelStart);
assert.ok(panelStart >= 0 && panelEnd > panelStart, 'load the real panel lifecycle function');
const panelSource = source.slice(panelStart, panelEnd);

function eventTarget(fields = {}) {
  const listeners = new Map();
  return Object.assign(fields, {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    emit(type, event = {}) { for (const fn of [...listeners.get(type) || []]) fn(event); },
    listenerCount() { return [...listeners.values()].reduce((sum, fns) => sum + fns.size, 0); },
  });
}

function clock() {
  let now = 0, id = 0;
  const timers = new Map();
  return {
    setTimeout(fn, delay) { timers.set(++id, { fn, at: now + delay }); return id; },
    clearTimeout(key) { timers.delete(key); },
    advance(ms) {
      const end = now + ms;
      while (true) {
        const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        now = next[1].at;
        timers.delete(next[0]);
        next[1].fn();
      }
      now = end;
    },
    size() { return timers.size; },
  };
}

function panel({ confirmExit = true, openTabFails = false, openerTabId } = {}) {
  const time = clock();
  const edits=[],runtime={id:'extension',onMessage:{
    addListener(fn){runtime.edit=fn;},removeListener(fn){if(runtime.edit===fn)delete runtime.edit;}
  }};
  const frame = eventTarget({ contentWindow: {postMessage:(data,origin)=>edits.push({data,origin})}, removed: false, remove() { this.removed = true; } });
  const window = eventTarget();
  const back = eventTarget();
  const message = { textContent: '' };
  const view = { opened: false, showModal() { this.opened = true; }, append() {}, close() { this.opened = false; } };
  const statuses = [], tabs = [], marks = [];
  const context = {
    URL, window, document: {
      getElementById: id => ({ panelImport: view, panelImportBack: back, panelImportMessage: message })[id],
      createElement: () => frame,
    },
    setTimeout: time.setTimeout, clearTimeout: time.clearTimeout,
    confirm: () => confirmExit,
    showStatus: (text, kind) => statuses.push({ text, kind }),
    AdmiraImporter:{videoId:()=> 'fixture0001'},
    chrome: { runtime,tabs: { create: async tab => { if (openTabFails) throw new Error('tab unavailable'); tabs.push(tab); },sendMessage:async(tabId,message)=>marks.push({tabId,message}) } },
  };
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL('../extensions/admira-studio-importer/clip-marks.js', import.meta.url),'utf8'),context);
  vm.runInContext(panelSource, context);
  const outcome = { state: 'pending' };
  const done = context.runPanelImport('https://admira.studio/stock?importUrl=video&importSource=chrome&importProject=pa&importCustomFormat=all',openerTabId)
    .then(() => { outcome.state = 'resolved'; }, error => { outcome.state = 'rejected'; outcome.error = error; });
  return {
    time, frame, window, runtime, edits, back, view, message, statuses, tabs, marks, outcome, done,
    send(type, fields = {}, event = {}) {
      window.emit('message', { source: frame.contentWindow, origin: 'https://admira.studio', data: { type, ...fields }, ...event });
    },
    async flush() { for (let i = 0; i < 6; i++) await Promise.resolve(); },
  };
}

function assertClean(h) {
  assert.equal(h.frame.removed, true);
  assert.equal(h.runtime.edit,undefined);
  assert.equal(h.view.opened, false);
  assert.equal(h.window.listenerCount(), 0);
  assert.equal(h.back.listenerCount(), 0);
  assert.equal(h.frame.listenerCount(), 0);
  assert.equal(h.time.size(), 0);
}

test('only the current Studio frame can paint the opener, and closing clears its markers',async()=>{
  const h=panel({openerTabId:7});
  const selection={videoId:'fixture0001',enabled:true,start:42.31,end:223.087};
  h.send('IMPORT_PANEL_CLIP',{selection},{origin:'https://other.invalid'});
  h.send('IMPORT_PANEL_CLIP',{selection},{source:{}});
  assert.equal(h.marks.length,0);
  h.send('IMPORT_PANEL_CLIP',{selection});
  assert.equal(h.marks.length,1);
  assert.equal(h.marks[0].tabId,7);
  assert.equal(h.marks[0].message.selection.end,223.087);
  const edit={type:'ADMIRA_CLIP_EDIT',videoId:'fixture0001',edit:{kind:'end',from:40,to:120}};
  const sender={id:'extension',frameId:0,tab:{id:7}};
  h.runtime.edit(edit,{...sender,tab:{id:8}});
  h.runtime.edit({...edit,videoId:'fixture0002'},sender);
  h.runtime.edit({...edit,edit:{kind:'start',to:'x'}},sender);
  assert.equal(h.edits.length,0);
  h.runtime.edit(edit,sender);
  assert.equal(h.edits[0].data.edit.to,120);assert.equal(h.edits[0].origin,'https://admira.studio');
  h.send('IMPORT_PANEL_CLIP',{selection:{videoId:'invalid'}});
  assert.equal(h.marks.length,1);
  h.back.emit('click');await h.done;
  assert.equal(h.marks.at(-1).message.selection.enabled,false);
  assertClean(h);
});

test('a panel that never becomes ready ends with an uncertain-result warning and releases resources', async () => {
  const h = panel();
  h.time.advance(20000);
  await h.flush();
  assert.equal(h.outcome.state, 'rejected');
  assert.match(h.outcome.error.message, /sesi[oó]n/i);
  assert.match(h.outcome.error.message, /Stock.*antes.*importar/i);
  assert.equal(h.tabs.length, 0);
  assertClean(h);
});

test('an iframe loading error ends with a recoverable warning and releases resources', async () => {
  const h = panel();
  h.frame.emit('error');
  await h.flush();
  assert.equal(h.outcome.state, 'rejected');
  assert.match(h.outcome.error.message, /Stock.*antes.*importar/i);
  assert.equal(h.tabs.length, 0);
  assertClean(h);
});

test('a ready import can run for hours without an arbitrary total timeout', async () => {
  const h = panel();
  h.send('IMPORT_PANEL_READY');
  h.time.advance(2 * 60 * 60 * 1000);
  await h.flush();
  assert.equal(h.outcome.state, 'pending');
  assert.equal(h.frame.hidden, false);
  h.back.emit('click');
  await h.done;
  assertClean(h);
});

test('a completed import without its result opens Stock after ten seconds and explains the missing card', async () => {
  const h = panel();
  h.send('IMPORT_PANEL_READY');
  h.send('IMPORT_PANEL_COMPLETE');
  h.time.advance(9999);
  await h.flush();
  assert.equal(h.outcome.state, 'pending');
  h.time.advance(1);
  await h.flush();
  assert.equal(h.outcome.state, 'resolved');
  assert.equal(h.tabs.length, 1);
  const destination = new URL(h.tabs[0].url);
  assert.equal(destination.pathname, '/stock');
  assert.equal(destination.searchParams.has('highlight'), false);
  assert.equal(destination.searchParams.get('adapterProject'), 'pa');
  assert.equal(destination.searchParams.get('adapterFormat'), 'all');
  assert.match(h.statuses.at(-1).text, /completada.*no se pudo recuperar.*ficha/i);
  assertClean(h);
});

test('a repeated completion notification does not extend the result deadline', async () => {
  const h = panel();
  h.send('IMPORT_PANEL_READY');
  h.send('IMPORT_PANEL_COMPLETE');
  h.time.advance(9000);
  h.send('IMPORT_PANEL_COMPLETE');
  h.time.advance(1000);
  await h.flush();
  assert.equal(h.outcome.state, 'resolved');
  assertClean(h);
});

test('a verified result preserves the highlighted card and custom formats', async () => {
  const h = panel();
  h.send('IMPORT_PANEL_READY');
  h.send('IMPORT_PANEL_COMPLETE');
  h.send('IMPORT_PANEL_RESULT', { highlight: '2236', adapterProject: 'pa', adapterFormat: 'custom:panorama' });
  await h.done;
  const destination = new URL(h.tabs[0].url);
  assert.equal(destination.searchParams.get('highlight'), '2236');
  assert.equal(destination.searchParams.get('adapterProject'), 'pa');
  assert.equal(destination.searchParams.get('adapterFormat'), 'custom:panorama');
  assert.equal(h.statuses.at(-1).kind, 'ok');
  assertClean(h);
});

test('a result can recover the card even when the completion notification was lost', async () => {
  const h = panel();
  h.send('IMPORT_PANEL_RESULT', { highlight: '2236', adapterProject: 'pa', adapterFormat: 'all' });
  await h.done;
  assert.equal(new URL(h.tabs[0].url).searchParams.get('highlight'), '2236');
  assert.equal(h.statuses.at(-1).kind, 'ok');
  assertClean(h);
});

test('a failure opening the Stock tab does not turn a verified import into an import error', async () => {
  const h = panel({ openTabFails: true });
  h.send('IMPORT_PANEL_COMPLETE');
  h.send('IMPORT_PANEL_RESULT', { highlight: '2236' });
  await h.done;
  assert.equal(h.outcome.state, 'resolved');
  assert.equal(h.statuses.at(-1).kind, 'ok');
  assert.match(h.statuses.at(-1).text, /completada.*no se pudo abrir.*pestaña/i);
  assertClean(h);
});

test('cancelling while loading does not claim that anything was imported', async () => {
  const h = panel();
  h.back.emit('click');
  await h.done;
  assert.equal(h.tabs.length, 0);
  assert.match(h.statuses.at(-1).text, /salido/i);
  assertClean(h);
});

test('a declined cancellation keeps the live import open', async () => {
  const h = panel({ confirmExit: false });
  h.send('IMPORT_PANEL_READY');
  h.back.emit('click');
  await h.flush();
  assert.equal(h.outcome.state, 'pending');
  assert.equal(h.view.opened, true);
  h.send('IMPORT_PANEL_CLOSED');
  await h.done;
  assertClean(h);
});

test('other windows and origins cannot complete the import or bypass the loading deadline', async () => {
  const h = panel();
  h.send('IMPORT_PANEL_READY', {}, { source: {} });
  h.send('IMPORT_PANEL_COMPLETE', {}, { origin: 'https://other.invalid' });
  h.send('IMPORT_PANEL_RESULT', { highlight: 'fake' }, { source: {} });
  h.time.advance(20000);
  await h.flush();
  assert.equal(h.outcome.state, 'rejected');
  assert.equal(h.tabs.length, 0);
  assertClean(h);
});

test('each panel connection restores its current busy state, including after a worker disconnect', () => {
  const time = clock(), ports = [];
  const context = {
    setTimeout: time.setTimeout,
    chrome: { runtime: { connect() {
      const port = { sent: [], postMessage(message) { this.sent.push(message); }, onDisconnect: { addListener(fn) { port.disconnect = fn; } } };
      ports.push(port);
      return port;
    } } },
  };
  const start = source.indexOf('function connectPanelPort()');
  const end = source.indexOf('function renderUpdateNotice(', start);
  vm.createContext(context);
  vm.runInContext(`let panelPort = null; let importing = true;\n${source.slice(start, end)}`, context);
  context.connectPanelPort();
  assert.equal(ports[0].sent.at(-1)?.importing, true);
  ports[0].disconnect();
  time.advance(1000);
  assert.equal(ports[1].sent.at(-1)?.importing, true);
});
