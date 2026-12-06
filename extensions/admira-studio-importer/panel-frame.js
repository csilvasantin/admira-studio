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
  document.addEventListener('DOMContentLoaded', () => {
    const dialog = document.getElementById('importModal');
    // Generic links and delivery requests redirect to this form instead of Stock's modal.
    if (!dialog) {
      const form = document.getElementById('link-form');
      const result = document.getElementById('stock-result');
      if (!form || !result) return;
      notify('IMPORT_PANEL_READY');
      result.addEventListener('click', event => {
        const target = new URL(result.href, location.href);
        if (result.hidden || target.origin !== location.origin || !/^\/stock(?:\.html)?\/?$/.test(target.pathname) || !target.searchParams.get('highlight')) return;
        event.preventDefault();
        // Keep delivery errors and their retry button visible until the user chooses Stock.
        notify('IMPORT_PANEL_RESULT', Object.fromEntries(['highlight', 'adapterProject', 'adapterFormat'].map(key => [key, target.searchParams.get(key)])));
      });
      return;
    }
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
