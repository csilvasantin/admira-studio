'use strict';

(() => {
  const extensionOrigin = new URL(chrome.runtime.getURL('/')).origin;
  if (window.parent === window || location.ancestorOrigins[0] !== extensionOrigin) return;

  const params = new URLSearchParams(location.search);
  const notify = (type, fields = {}) => parent.postMessage({ type, ...fields }, extensionOrigin);
  // Stock navigates to the result only after every requested format was saved.
  if (!params.has('importUrl')) {
    notify('IMPORT_PANEL_RESULT', Object.fromEntries(['highlight', 'adapterProject', 'adapterFormat'].map(key => [key, params.get(key)])));
    return;
  }
  if (params.get('importPanel') !== '1' || params.get('importSource') !== 'chrome') return;
  // 1.0.18: LinkedIn y otros enlaces públicos (y cualquier importación con destino a pantalla) no pasan
  // por el diálogo de Stock. Stock los redirige a /importar-enlace/, que guarda sin navegar y enseña
  // «Ver contenido en Stock». Sin esto el panel nunca recibía READY y se quedaba en negro.
  if (/^\/importar-enlace\/?$/.test(location.pathname)) {
    document.addEventListener('DOMContentLoaded', () => {
      const result = document.getElementById('stock-result');
      const retry = document.getElementById('retry-delivery');
      if (!result) return;
      const style = document.createElement('style');
      style.textContent = 'header{display:none} main{margin:12px auto;padding:0 12px} h1{font-size:1.4rem;margin:0 0 12px}';
      document.head.append(style);
      notify('IMPORT_PANEL_READY');
      let sent = false;
      // Termina cuando el contenido está en Stock y no queda un envío a pantalla por reintentar.
      const check = () => {
        if (sent || result.hidden || !result.href || (retry && !retry.hidden)) return;
        sent = true;
        observer.disconnect();
        const target = new URL(result.href, location.href);
        notify('IMPORT_PANEL_COMPLETE');
        notify('IMPORT_PANEL_RESULT', Object.fromEntries(['highlight', 'adapterProject', 'adapterFormat'].map(key => [key, target.searchParams.get(key)])));
      };
      const observer = new MutationObserver(check);
      observer.observe(result, { attributes: true, attributeFilter: ['hidden', 'href'] });
      if (retry) observer.observe(retry, { attributes: true, attributeFilter: ['hidden'] });
      check();
    }, { once: true });
    return;
  }
  document.addEventListener('DOMContentLoaded', () => {
    const dialog = document.getElementById('importModal');
    if (!dialog) return;
    const style = document.createElement('style');
    style.textContent = '#importModal[open]{box-sizing:border-box;width:100%;max-width:100%;max-height:100dvh;margin:auto;padding:12px;overflow:auto} #importModal::backdrop{background:#020806} #importModal :is(textarea,input,select){max-width:100%;box-sizing:border-box}';
    document.head.append(style);
    // Delivery can open its destination picker before the import dialog.
    notify('IMPORT_PANEL_READY');
    // A successful batch closes this dialog immediately before its result navigation.
    function completion() {
      const status = document.getElementById('importStatus')?.textContent || '';
      const batch = status.match(/(\d+) de (\d+) en el Stock/i);
      // An individual success inside [1/2] is not the end of a dual import.
      return batch ? Number(batch[1]) > 0 && batch[1] === batch[2]
        : !/\[\d+\/\d+\]/.test(status) && /✅ en Stock/.test(status);
    }
    window.addEventListener('pagehide', () => {
      if (completion()) notify('IMPORT_PANEL_COMPLETE');
    });
    dialog.addEventListener('close', () => {
      if (completion()) notify('IMPORT_PANEL_COMPLETE');
      else notify('IMPORT_PANEL_CLOSED');
    });
  }, { once: true });
})();
