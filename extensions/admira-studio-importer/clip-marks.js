'use strict';

// Shared by the first-party preview and the YouTube content script. No media access.
(() => {
  if (globalThis.AdmiraClipMarks) return;
  const origins = new Set(['https://admira.studio', 'https://www.admira.studio']);
  function selection(value) {
    if (!value || typeof value !== 'object' || !/^[\w-]{11}$/.test(value.videoId || '')) return null;
    const time = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 604800 ? n : null;
    return {videoId:value.videoId, enabled:value.enabled === true, start:time(value.start), end:time(value.end)};
  }
  function clock(n) {
    const ms = Math.round(n * 1000), seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}${ms % 1000 ? '.' + String(ms % 1000).padStart(3, '0').replace(/0+$/, '') : ''}`;
  }
  function mount(track, {en=false}={}) {
    const doc = track.ownerDocument;
    if (!doc.getElementById('admira-clip-marks-css')) {
      const style = doc.createElement('style'); style.id = 'admira-clip-marks-css';
      style.textContent = `.admira-clip-marks{position:absolute;inset:0;pointer-events:none;z-index:40;overflow:visible;font:700 11px/1.2 Arial,sans-serif}.admira-clip-marks[hidden],.admira-clip-marks [hidden]{display:none!important}.admira-clip-band{position:absolute;top:-2px;bottom:-2px;background:#00e87999;box-shadow:0 0 0 1px #baffd1}.admira-clip-point{position:absolute;top:-8px;bottom:-6px;width:3px;background:#00ff86;box-shadow:0 0 0 1px #001c10}.admira-clip-point[data-point="end"]{background:#ffcf53}.admira-clip-label{position:absolute;bottom:calc(100% + 5px);left:0;transform:translateX(-10%);white-space:nowrap;color:#001a0c;background:#00ff86;border:1px solid #001c10;border-radius:3px;padding:2px 4px;box-shadow:0 1px 5px #000b}.admira-clip-point[data-point="end"] .admira-clip-label{background:#ffcf53;transform:translateX(-90%)}.admira-clip-marks[data-close="true"] .admira-clip-point[data-point="end"] .admira-clip-label{bottom:calc(100% + 26px)}`;
      doc.head.append(style);
    }
    const root = doc.createElement('div'); root.className = 'admira-clip-marks'; root.hidden = true;
    root.setAttribute('role', 'img');
    const band = doc.createElement('span'); band.className = 'admira-clip-band'; root.append(band);
    const points = {};
    for (const name of ['start', 'end']) {
      const point = doc.createElement('span'); point.className = 'admira-clip-point'; point.dataset.point = name;
      const label = doc.createElement('span'); label.className = 'admira-clip-label'; point.append(label); root.append(point);
      points[name] = {point, label};
    }
    const originalPosition = track.style.position;
    const positioned = doc.defaultView.getComputedStyle(track).position === 'static';
    if (positioned) track.style.position = 'relative';
    track.append(root);
    return {
      element:root,
      update(value, duration) {
        const state = selection(value), valid = state?.enabled && Number.isFinite(duration) && duration > 0;
        root.hidden = !valid;
        if (!valid) return;
        let visible = 0;
        for (const name of ['start', 'end']) {
          const n = state[name], {point, label} = points[name];
          point.hidden = n === null || n > duration + 0.05;
          if (point.hidden) continue;
          visible++;
          point.style.left = `${Math.min(100, n / duration * 100)}%`;
          const text = `${name === 'start' ? (en ? 'IN' : 'ENTRADA') : (en ? 'OUT' : 'SALIDA')} ${clock(n)}`;
          if (label.textContent !== text) label.textContent = text;
        }
        root.hidden = !visible;
        const range = visible === 2 && state.end > state.start;
        band.hidden = !range;
        if (range) {
          band.style.left = `${state.start / duration * 100}%`;
          band.style.width = `${Math.min(100, (state.end - state.start) / duration * 100)}%`;
        }
        root.dataset.close = String(visible === 2 && (state.end - state.start) / duration * track.getBoundingClientRect().width < 155);
        root.setAttribute('aria-label', [points.start, points.end].filter(x => !x.point.hidden).map(x => x.label.textContent).join(' → '));
      },
      destroy() { root.remove(); if (positioned && track.style.position === 'relative') track.style.position = originalPosition; }
    };
  }
  globalThis.AdmiraClipMarks = {selection, mount, origins};
})();
