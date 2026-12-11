/* Comprobación de versiones de AdmiraStudioImporter (1.0.13). Sin dependencias ni red: solo lógica pura. */
'use strict';
(function (root) {
  const translateUpdate = (text, vars) => root.AdmiraI18n?.t?.(text, vars)
    ?? text.replace(/\{(\w+)\}/g, (match, key) => vars?.[key] ?? match);
  const EXTENSION_ID = 'empmdckpifcmhnlalcmkpceanaehedhl';
  const STORE_URL = `https://chromewebstore.google.com/detail/admirastudioimporter/${EXTENSION_ID}`;
  // Versión publicada en la Chrome Web Store. Se sirve desde admira.studio (ya incluido en host_permissions).
  const RELEASE_URL = 'https://admira.studio/extensions/admira-studio-importer/release.json';

  function parse(value) {
    const match = /^\s*v?(\d{1,5}(?:\.\d{1,5}){0,3})\s*$/.exec(String(value ?? ''));
    return match ? match[1].split('.').map(Number) : null;
  }

  // Compara número a número: 1.0.12 > 1.0.9 (como texto saldría al revés).
  function compare(a, b) {
    const left = parse(a), right = parse(b);
    if (!left || !right) return NaN;
    for (let i = 0; i < 4; i++) {
      const diff = (left[i] || 0) - (right[i] || 0);
      if (diff) return diff > 0 ? 1 : -1;
    }
    return 0;
  }

  const isNewer = (candidate, current) => compare(candidate, current) === 1;

  function newest(...versions) {
    return versions.filter(v => parse(v)).reduce((best, v) => (!best || isNewer(v, best) ? String(v).trim() : best), '');
  }

  // 'store': instalada desde la Web Store (Chrome añade update_url al manifest).
  // 'unpacked': cargada como descomprimida; Chrome no la actualiza nunca.
  function installKind(manifest, self) {
    if (self?.installType === 'development') return 'unpacked';
    if (self?.installType === 'admin') return 'admin';
    if (!manifest?.update_url) return 'unpacked';
    return 'store';
  }

  // Qué debe mostrar el panel. null = nada que avisar.
  function notice(state, currentVersion) {
    const target = newest(state?.ready, state?.latest);
    if (!isNewer(target, currentVersion)) return null;
    if (state?.install === 'unpacked') {
      return { version: target, kind: 'unpacked', title: translateUpdate('Nueva versión {version} disponible', {version: target}),
        detail: translateUpdate('Esta copia está cargada como «descomprimida» y Chrome no la actualiza. Instálala desde la Chrome Web Store.'),
        action: translateUpdate('Abrir Web Store') };
    }
    if (state?.downloaded && state.ready === target) {
      return { version: target, kind: 'ready', title: translateUpdate('Versión {version} lista', {version: target}),
        detail: translateUpdate('Se aplicará sola al cerrar este panel.'), action: translateUpdate('Actualizar ahora') };
    }
    return { version: target, kind: 'available', title: translateUpdate('Nueva versión {version} disponible', {version: target}),
      detail: translateUpdate('Chrome la instala automáticamente. Si tarda, actualízala desde la Web Store.'), action: translateUpdate('Actualizar') };
  }

  root.AdmiraUpdate = Object.freeze({ EXTENSION_ID, STORE_URL, RELEASE_URL, parse, compare, isNewer, newest, installKind, notice });
})(globalThis);
