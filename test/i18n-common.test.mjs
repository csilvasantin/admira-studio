import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = name => readFileSync(new URL('../extensions/admira-studio-importer/' + name, import.meta.url), 'utf8');

function locale(initial = 'en') {
  const messages = {}, listeners = [];
  let language = initial;
  return {
    ready: Promise.resolve(),
    getLanguage: () => language,
    register: entries => Object.assign(messages, entries),
    subscribe: fn => listeners.push(fn),
    setLanguage(value) { language = value; for (const fn of listeners) fn(value); },
    t(text, vars) {
      const translated = language === 'en' ? messages[text] ?? text : text;
      return translated.replace(/\{(\w+)\}/g, (match, key) => vars?.[key] ?? match);
    },
  };
}

function helpers(language = 'en', files = ['shared.js', 'project-formats.js', 'update-check.js', 'youtube-search.js']) {
  const sandbox = { URL, AbortSignal, AdmiraI18n: locale(language) };
  vm.createContext(sandbox);
  vm.runInContext(source('i18n-common.js'), sandbox);
  for (const file of files) vm.runInContext(source(file), sandbox);
  return sandbox;
}

test('the real locale API restores English before shared update and validation messages are used', async () => {
  const h = { URL, chrome: {storage: {local: {get: async () => ({interfaceLanguage: 'en'})}}} };
  vm.createContext(h);
  for (const file of ['i18n.js', 'i18n-common.js', 'shared.js', 'update-check.js']) vm.runInContext(source(file), h);
  await h.AdmiraI18n.ready;
  assert.equal(h.AdmiraI18n.getLanguage(), 'en');
  assert.equal(h.AdmiraUpdate.notice({latest: '1.0.18'}, '1.0.17').title, 'New version 1.0.18 available');
  assert.throws(() => h.AdmiraImporter.tagsForImport({projectId: '!'}), /Invalid project/);
  await h.AdmiraI18n.setLanguage('es');
  assert.equal(h.AdmiraUpdate.notice({latest: '1.0.18'}, '1.0.17').title, 'Nueva versión 1.0.18 disponible');
});

test('English validation errors keep functional import tags and URLs unchanged', () => {
  const h = helpers();
  const data = {url: 'https://youtu.be/dQw4w9WgXcQ', format: 'audio', tags: 'cliente, #ventilador 3', projectId: 'cafeteria', projectName: 'Cafetería'};
  const english = h.AdmiraImporter.handoffUrl(data);
  assert.throws(() => h.AdmiraImporter.tagsForImport({projectId: '!'}), /Invalid project/);
  assert.throws(() => h.AdmiraImporter.tagsForImport({format: 'video', subtitleLanguage: 'fr'}), /valid subtitle language/);
  assert.throws(() => h.AdmiraImporter.handoffUrl({...data, priority: 8}), /Invalid priority/);
  const tags = new URL(english).searchParams.get('importTags');
  assert.match(tags, /winamp/);
  assert.match(tags, /ventilador3/);
  assert.match(tags, /proyecto-cafeteria/);
  h.AdmiraI18n.setLanguage('es');
  assert.equal(h.AdmiraImporter.handoffUrl(data), english);
  assert.throws(() => h.AdmiraImporter.tagsForImport({projectId: '!'}), /Proyecto no válido/);
});

test('format counts are translated while project names remain data', () => {
  const h = helpers();
  const project = {name: 'Cafetería del Mar', hasCustom: true, formats: [{}, {}]};
  assert.equal(h.AdmiraProjectFormats.label(project), 'Cafetería del Mar (2) formats');
  h.AdmiraI18n.setLanguage('es');
  assert.equal(h.AdmiraProjectFormats.label(project), 'Cafetería del Mar (2) formatos');
});

test('all update notices use the selected language and interpolate the version', () => {
  const h = helpers();
  const available = h.AdmiraUpdate.notice({latest: '1.0.18', install: 'store'}, '1.0.17');
  assert.equal(available.title, 'New version 1.0.18 available');
  assert.equal(available.action, 'Update');
  assert.match(available.detail, /^Chrome installs/);
  const ready = h.AdmiraUpdate.notice({ready: '1.0.18', downloaded: true, install: 'store'}, '1.0.17');
  assert.equal(ready.title, 'Version 1.0.18 ready');
  assert.equal(ready.action, 'Update now');
  const unpacked = h.AdmiraUpdate.notice({latest: '1.0.18', install: 'unpacked'}, '1.0.17');
  assert.equal(unpacked.action, 'Open Web Store');
  assert.match(unpacked.detail, /unpacked extension/);
  h.AdmiraI18n.setLanguage('es');
  assert.equal(h.AdmiraUpdate.notice({latest: '1.0.18'}, '1.0.17').title, 'Nueva versión 1.0.18 disponible');
});

test('YouTube errors are translated before returning to the panel', async () => {
  const h = helpers();
  assert.throws(() => h.initialSearchData('<html>'), /YouTube did not return/);
  assert.throws(() => h.youtubeSearchResults({}), /YouTube changed/);
  await assert.rejects(h.searchYouTube(''), /between 1 and 200 characters/);
  h.AdmiraI18n.setLanguage('es');
  await assert.rejects(h.searchYouTube(''), /entre 1 y 200 caracteres/);
});

test('helpers loaded without i18n preserve Spanish and interpolate placeholders', () => {
  const h = { URL, AbortSignal };
  vm.createContext(h);
  for (const file of ['shared.js', 'project-formats.js', 'update-check.js']) vm.runInContext(source(file), h);
  assert.equal(h.AdmiraProjectFormats.label({name: 'Proyecto', hasCustom: true, formats: [{}, {}]}), 'Proyecto (2) formatos');
  assert.equal(h.AdmiraUpdate.notice({latest: '1.0.18'}, '1.0.17').title, 'Nueva versión 1.0.18 disponible');
  assert.throws(() => h.AdmiraImporter.tagsForImport({projectId: '!'}), /Proyecto no válido/);
});

function background() {
  const events = {}, calls = { menus: [], titles: [], panels: [] };
  const on = name => ({addListener: fn => (events[name] ||= []).push(fn)});
  const store = {};
  const chrome = {
    runtime: { id: 'fixture', getURL: name => 'chrome-extension://fixture/' + name,
      getManifest: () => ({version: '1.0.17'}), onInstalled: on('installed'), onStartup: on('startup'),
      onMessage: on('message'), onUpdateAvailable: on('update'), onConnect: on('connect') },
    storage: { local: {get: async key => ({[key]: store[key]}), set: async patch => Object.assign(store, patch)}, session: {set: async () => {}} },
    action: {setTitle: async data => calls.titles.push(data.title), setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {}},
    sidePanel: {setPanelBehavior: async () => {}, open: options => {calls.panels.push(options); return Promise.resolve();}},
    contextMenus: {removeAll: fn => fn(), create: data => calls.menus.push(data.title),
      update: (_id, data, callback) => {calls.menus.push(data.title); callback();}, onClicked: on('menu')},
    commands: {onCommand: on('command')},
    declarativeNetRequest: {updateSessionRules: async () => {}},
  };
  const h = {chrome, URL, AbortSignal, setTimeout, clearTimeout, AdmiraI18n: locale(),
    fetch: async () => ({ok: true, json: async () => ({version: '1.0.17'})})};
  vm.createContext(h);
  h.importScripts = (...files) => files.filter(name => name !== 'i18n.js').forEach(name => vm.runInContext(source(name), h));
  vm.runInContext(source('background.js'), h);
  return {h, events, calls};
}

test('Chrome menu and action title follow the current language without changing import gestures', async () => {
  const {h, events, calls} = background();
  events.installed[0]();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.menus.at(-1), 'Import to Admira Studio');
  assert.equal(calls.titles.at(-1), 'Open AdmiraStudioImporter');
  h.AdmiraI18n.setLanguage('es');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.menus.at(-1), 'Importar en Admira Studio');
  assert.equal(calls.titles.at(-1), 'Abrir AdmiraStudioImporter');
  h.AdmiraI18n.ready = new Promise(() => {});
  events.message[0]({type: 'OPEN_PANEL', context: {url: 'https://youtu.be/dQw4w9WgXcQ'}}, {tab: {id: 7}}, () => {});
  assert.equal(calls.panels.length, 1, 'opening stays inside the original synchronous user gesture');
});

test('the floating YouTube button switches language without losing its temporary state', async () => {
  const timers = [], nodes = new Map();
  function element(tag) {
    return {tagName: tag, dataset: {}, children: [], attrs: {}, addEventListener() {},
      setAttribute(key, value) {this.attrs[key] = value;},
      append(...items) {this.children.push(...items);}, appendChild(item) {this.children.push(item);},
      querySelector(selector) {return this.children.find(item => selector.startsWith('.') ? item.className === selector.slice(1) : item.tagName === selector)?.querySelector(selector)
        || this.children.find(item => selector.startsWith('.') ? item.className === selector.slice(1) : item.tagName === selector) || null;}};
  }
  const document = {getElementById: id => nodes.get(id), createElement: element, addEventListener() {},
    querySelector: selector => selector.startsWith('#admira-studio-importer-root') ? nodes.get('admira-studio-importer-root')?.querySelector('button') : null,
    documentElement: {appendChild(node) {nodes.set(node.id, node);}}};
  const h = {document, location: {href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', pathname: '/watch'},
    window: {addEventListener() {}}, MutationObserver: class {observe() {}},
    setTimeout: fn => timers.push(fn), clearTimeout() {}, URL,
    chrome: {runtime: {onMessage: {addListener() {}}, sendMessage: async () => ({ok: true})}}, AdmiraI18n: locale()};
  vm.createContext(h);
  for (const file of ['i18n-common.js', 'shared.js', 'content.js']) vm.runInContext(source(file), h);
  timers.shift()();
  const button = nodes.get('admira-studio-importer-root').querySelector('button');
  const copy = button.querySelector('.asi-copy');
  assert.equal(copy.textContent, 'IMPORT TO ADMIRA');
  assert.equal(button.attrs['aria-label'], 'Import this video to Admira Studio');
  h.setButtonState('ENVIADO A ADMIRA ✓', 'ok');
  assert.equal(copy.textContent, 'SENT TO ADMIRA ✓');
  h.AdmiraI18n.setLanguage('es');
  assert.equal(copy.textContent, 'ENVIADO A ADMIRA ✓');
  assert.equal(button.dataset.state, 'ok');
  assert.equal(button.attrs['aria-label'], 'Importar este vídeo en Admira Studio');
});
