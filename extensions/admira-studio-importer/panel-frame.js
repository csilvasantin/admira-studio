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
  window.addEventListener?.('message',event=>{
    if(event.source!==parent||event.origin!==extensionOrigin||event.data?.type!=='IMPORT_PANEL_EDIT')return;
    const edit=globalThis.AdmiraClipMarks.edit(event.data.edit);
    if(edit)document.dispatchEvent(new CustomEvent('admira:clip-edit',{detail:{edit,videoId:event.data.videoId}}));
  });
  document.addEventListener('admira:clip-selection', event => {
    const selection = globalThis.AdmiraClipMarks.selection(event.detail);
    if (selection) notify('IMPORT_PANEL_CLIP', {selection});
  });
  const i18n = globalThis.AdmiraI18n;
  i18n?.register({
    "Importa MP3 o MP4 desde un enlace. Varias URLs: una por línea.": "Import MP3 or MP4 from a link. Multiple URLs: one per line.",
    "Servicios compatibles": "Supported services",
    '📥 IMPORTAR DESDE URL': '📥 IMPORT FROM URL',
    'Importador en Mac Studio, con respaldo (audio mp3 + video mp4). Hosts permitidos: YouTube, Vimeo, Twitter/X, TikTok, Instagram, LinkedIn, Telegram (t.me). Se pueden pegar VARIAS URLs a la vez, una por línea.': 'Mac Studio importer with backup (MP3 audio + MP4 video). Supported hosts: YouTube, Vimeo, Twitter/X, TikTok, Instagram, LinkedIn, Telegram (t.me). Paste multiple URLs, one per line.',
    '(una o varias, una por línea)': '(one or more, one per line)',
    'Comentarios': 'Comments',
    '(opcional · indexable por búsqueda en Stock)': '(optional · searchable in Stock)',
    'Formato': 'Format',
    'Formato de importación': 'Import format',
    '— ESPERANDO —': '— WAITING —',
    'Importar': 'Import',
    'Cerrar': 'Close',
    '↻ Reintentar': '↻ Retry',
    '📂 Archivos locales → Stock': '📂 Local files → Stock',
    'Sube uno o varios archivos de este dispositivo directo al Stock (no depende del Mac Mini)': 'Upload files from this device directly to Stock (does not depend on the Mac Mini)',
    'Etiquetas': 'Tags',
    'Etiquetas de esta pieza, separadas por comas o espacios. La del cliente (#starbucks) decide quién la ve; la de un centro o una pantalla (#starbucks_paseodegracia_103_pantalla1) la emite sola allí.': 'Tags for this piece, separated by commas or spaces. The client tag (#starbucks) decides who sees it; a venue or screen tag (#starbucks_paseodegracia_103_pantalla1) airs it there automatically.',
    '🎬 VIDEO · descargando': '🎬 VIDEO · downloading',
    '🎵 AUDIO · descargando': '🎵 AUDIO · downloading',
    '🎬 VIDEO · subiendo a Stock': '🎬 VIDEO · uploading to Stock',
    '🎵 AUDIO · subiendo a Stock': '🎵 AUDIO · uploading to Stock',
    '🎬 VIDEO · ✅ listo': '🎬 VIDEO · ✅ ready',
    '🎵 AUDIO · ✅ listo': '🎵 AUDIO · ✅ ready',
    'fallo al publicar': 'publication failed',
    '// comprobando {node}…': '// checking {node}…',
    '{prefix}✓ Importado ({size} MB en {seconds}s) · subiendo a Stock…': '{prefix}✓ Imported ({size} MB in {seconds}s) · uploading to Stock…',
    '{prefix}✓ Importado ({size} MB en {seconds}s) · subiendo a Stock… {percent} %': '{prefix}✓ Imported ({size} MB in {seconds}s) · uploading to Stock… {percent} %',
    '{prefix}✓ Importado ({size} MB en {seconds}s) · ✅ en Stock': '{prefix}✓ Imported ({size} MB in {seconds}s) · ✅ in Stock',
    '// {count} de {total} en el Stock': '// {count} of {total} in Stock',
    'No se ha podido completar la importación. La URL queda preparada para reintentar.': 'The import could not be completed. The URL is kept for a retry.',
    'Los nodos de importación no responden': 'The import nodes are not responding',
    'El archivo supera el límite de Stock de 2 GiB': 'The file exceeds the Stock limit of 2 GiB',
    'La descarga excedió el tiempo de espera': 'The download timed out',
    'El nodo respondió, pero falló la descarga del contenido': 'The node responded, but the media download failed',
    '// AdmiraStudioImporter conectado · iniciando importación…': '// AdmiraStudioImporter connected · starting import…',
    '// AdmiraStudioImporter conectado · revisa los datos y pulsa Importar.': '// AdmiraStudioImporter connected · check the details and click Import.',
    'Importar enlace': 'Import link',
    'Enlace público': 'Public link',
    'Comentario': 'Comment',
    'Etiquetas y proyecto': 'Tags and project',
    'Prioridad de emisión': 'Playback priority',
    '2 · Normal': '2 · Normal',
    '1 · Emitir primero': '1 · Play first',
    '0 · Emergencia exclusiva': '0 · Exclusive emergency',
    'Añadir a una playlist': 'Add to a playlist',
    'Pantalla de destino': 'Destination screen',
    'Importar en Stock': 'Import to Stock',
    'Importar y activar emergencia': 'Import and activate emergency',
    'Importar y emitir primero': 'Import and play first',
    'Importar y añadir al final': 'Import and add to the end',
    'Reintentar el envío a la playlist': 'Retry sending to the playlist',
    'Ver contenido en Stock': 'View media in Stock',
    'Cargando pantallas…': 'Loading screens…',
    'Selecciona una pantalla': 'Select a screen',
    'Sin pantallas disponibles': 'No screens available',
    'Pantallas no disponibles': 'Screens unavailable',
    'No se pudo cargar el destino. Vuelve a seleccionarlo para reintentar.': 'The destination could not be loaded. Select it again to retry.',
    'El archivo ya está en Stock. Usa «Reintentar el envío a la playlist».': 'The file is already in Stock. Use “Retry sending to the playlist”.',
    'Selecciona la pantalla de destino.': 'Select the destination screen.',
    'Preparando la importación…': 'Preparing the import…',
    'Buscando el vídeo original…': 'Finding the original video…',
    'Buscando el contenido multimedia en la página de origen…': 'Finding the media on the source page…',
    'Descargando · {size} MB': 'Downloading · {size} MB',
    'Guardando en Stock…': 'Saving to Stock…',
    'Guardando en Stock · {percent} %': 'Saving to Stock · {percent} %',
    'Guardado en Stock.': 'Saved in Stock.',
    'Este contenido ya estaba en Stock.': 'This media was already in Stock.',
    'Guardado en Stock. Envío pendiente · {reason}': 'Saved in Stock. Delivery pending · {reason}',
    'Guardado en Stock. Envío a la pantalla pendiente ({reason}).': 'Saved in Stock. Screen delivery pending ({reason}).',
    'Guardado en Stock. Emergencia activa en {device}.': 'Saved in Stock. Emergency active on {device}.',
    'Guardado en Stock. Emisión prioritaria enviada a {device}.': 'Saved in Stock. Priority playback sent to {device}.',
    'Guardado en Stock. Añadido al final de la playlist de {device}.': 'Saved in Stock. Added to the end of the playlist on {device}.',
    'Importación sin completar. {reason}': 'Import incomplete. {reason}',
    'El enlace no devolvió un archivo multimedia válido.': 'The link did not return a valid media file.',
    'No se ha confirmado la publicación en Stock.': 'Publication in Stock has not been confirmed.',
    'El máximo es de 22 etiquetas.': 'The maximum is 22 tags.',
  });
  function localize(root) {
    if (!i18n || !root) return;
    document.getElementById('importStatus')?.setAttribute('data-i18n-ui', '');
    void i18n.ready.then(async () => {
      const language = params.get('importLanguage');
      if (['es', 'en'].includes(language) && i18n.getLanguage() !== language) await i18n.setLanguage(language);
      document.documentElement.lang = i18n.getLanguage();
      i18n.observe(root);
    });
  }
  document.addEventListener('DOMContentLoaded', () => {
    const dialog = document.getElementById('importModal');
    // Generic links and delivery requests redirect to this form instead of Stock's modal.
    if (!dialog) {
      const form = document.getElementById('link-form');
      const result = document.getElementById('stock-result');
      if (!form || !result) return;
      localize(document.querySelector('main') || form);
      const style = document.createElement('style');
      style.textContent = 'body>header{display:none} main{margin:12px auto;padding:0 12px} h1{font-size:1.4rem;margin:0 0 12px}';
      document.head.append(style);
      notify('IMPORT_PANEL_READY');
      const retry = document.getElementById('retry-delivery');
      let sent = false;
      const stockTarget = () => {
        if (result.hidden || !result.href) return null;
        const target = new URL(result.href, location.href);
        return target.origin === location.origin && /^\/stock(?:\.html)?\/?$/.test(target.pathname) && target.searchParams.get('highlight') ? target : null;
      };
      const send = target => {
        sent = true;
        observer.disconnect();
        notify('IMPORT_PANEL_RESULT', Object.fromEntries(['highlight', 'adapterProject', 'adapterFormat'].map(key => [key, target.searchParams.get(key)])));
      };
      // 1.0.18: al guardar en Stock se cierra solo y abre la ficha, como en YouTube; así Stock genera
      // la otra orientación. Si el envío a la pantalla queda pendiente, espera al reintento o al clic.
      const observer = new MutationObserver(() => {
        const target = stockTarget();
        if (sent || !target || (retry && !retry.hidden)) return;
        notify('IMPORT_PANEL_COMPLETE');
        send(target);
      });
      observer.observe(result, { attributes: true, attributeFilter: ['hidden', 'href'] });
      if (retry) observer.observe(retry, { attributes: true, attributeFilter: ['hidden'] });
      result.addEventListener('click', event => {
        const target = stockTarget();
        if (!target) return;
        event.preventDefault();
        // Keep delivery errors and their retry button visible until the user chooses Stock.
        if (!sent) send(target);
      });
      return;
    }
    localize(dialog);
    const style = document.createElement('style');
    style.textContent = '#importModal[open]{box-sizing:border-box;width:100%;max-width:100%;max-height:100dvh;margin:auto;padding:12px;overflow:auto} #importModal::backdrop{background:#020806} #importModal :is(textarea,input,select){max-width:100%;box-sizing:border-box}';
    document.head.append(style);
    // Delivery can open its destination picker before the import dialog.
    notify('IMPORT_PANEL_READY');
    // A successful batch closes this dialog immediately before its result navigation.
    function completion() {
      const status = document.getElementById('importStatus')?.textContent || '';
      const batch = status.match(/(\d+) (?:de|of) (\d+) (?:en el|in) Stock/i);
      // An individual success inside [1/2] is not the end of a dual import.
      return batch ? Number(batch[1]) > 0 && batch[1] === batch[2]
        : !/\[\d+\/\d+\]/.test(status) && /✅ (?:en|in) Stock/.test(status);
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
