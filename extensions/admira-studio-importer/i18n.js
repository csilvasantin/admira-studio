/* Local interface language only. Media, project names, tags and form values stay intact. */
'use strict';
(function (root) {
  const messages = Object.assign(Object.create(null), {
    'Logo de Admira': 'Admira logo',
    'Entrar con Google': 'Sign in with Google',
    'Proyecto de destino': 'Destination project',
    'Nueva versión disponible': 'New version available',
    'Actualizar': 'Update',
    'Buscar en YouTube o pegar enlace público': 'Search YouTube or paste a public link',
    'Busca en YouTube o pega un enlace': 'Search YouTube or paste a link',
    'Buscar': 'Search',
    'Resultados de YouTube': 'YouTube results',
    'Miniatura del vídeo actual': 'Current video thumbnail',
    'Reproducir vídeo en el panel': 'Play video in the panel',
    'Reproducir vídeo': 'Play video',
    'VÍDEO DETECTADO': 'VIDEO DETECTED',
    'VÍDEO ELEGIDO': 'SELECTED VIDEO',
    'ENLACE ELEGIDO': 'SELECTED LINK',
    'ETIQUETAS': 'TAGS',
    'Analizar vídeo': 'Analyze video',
    'Añadir etiqueta': 'Add tag',
    'Añade etiquetas con Intro o coma': 'Add tags with Enter or a comma',
    'Por qué estas etiquetas': 'Why these tags',
    'Título': 'Title',
    'Subtítulos': 'Captions',
    'Descripción': 'Description',
    'Fuente': 'Source',
    'Créditos': 'Credits',
    'Palabras clave': 'Keywords',
    'Etiqueta original': 'Original tag',
    'Época': 'Period',
    'Fotogramas': 'Frames',
    'Sugerencias': 'Suggestions',
    'Añadir todas': 'Add all',
    'Quitar {tag}': 'Remove {tag}',
    'Añadir {tag}': 'Add {tag}',
    'Ver menos': 'Show less',
    'Ver {n} más': 'Show {n} more',
    'Vídeo y texto': 'Video and text',
    'Descargar IA local': 'Download local AI',
    'Cancelar': 'Cancel',
    'Reduce las etiquetas antes de añadir más.': 'Shorten or remove some tags to add more.',
    'Análisis cancelado.': 'Analysis canceled.',
    'Abre este vídeo en YouTube para analizarlo.': 'Open this video on YouTube to analyze it.',
    'Analizando el vídeo abierto…': 'Analyzing the open video…',
    'Preparando la IA local de Chrome…': 'Preparing Chrome’s on-device AI…',
    'Abre este vídeo en YouTube y espera a que se vea la imagen.': 'Open this video on YouTube and wait for the picture to appear.',
    'Para analizar imágenes, descarga el modelo de Chrome en este equipo.': 'To analyze images, download Chrome’s model on this device.',
    'Texto y subtítulos visibles. Chrome no ofrece IA visual en este equipo.': 'Text and visible captions. Chrome visual AI is unavailable on this device.',
    'Solo texto. Chrome no ofrece IA visual en este equipo.': 'Text only. Chrome visual AI is unavailable on this device.',
    'No se pudo leer la imagen. Se mantienen las sugerencias de texto.': 'The frame was unavailable. Text suggestions are still shown.',
    'Fotogramas analizados · {n}': 'Frames analyzed · {n}',
    'Sin sugerencias visuales nuevas.': 'No new visual suggestions.',
    'No se pudo completar el análisis. Puedes reintentarlo.': 'Analysis failed. You can try again.',
    'Se agotó el tiempo. Puedes reintentarlo.': 'Analysis timed out. You can try again.',
    'Las sugerencias usan el título, la descripción, las palabras clave y los subtítulos visibles. Con la IA local de Chrome puedes analizar hasta tres fotogramas del vídeo abierto. Solo se importan las etiquetas que elijas en este panel, junto con los ajustes de importación.': 'Suggestions use the title, description, keywords and visible captions. On-device AI in Chrome can analyze up to three frames of the open video. Only the tags you select in this panel are sent with your import settings.',
    'Añade o edita etiquetas': 'Add or edit tags',
    'VENTILADORES ADMIRANEXT05': 'ADMIRANEXT05 FANS',
    'Añadir destino…': 'Add destination…',
    'Todos los ventiladores · #AdmiraMediaPlayer (directo)': 'All fans · #AdmiraMediaPlayer (live)',
    'Ventilador {number} al momento (superdirecto)': 'Fan {number} immediately (exclusive)',
    'Los ventiladores solo enseñan vídeo o imagen: marca VÍDEO, o el audio solo sonará en Winamp.': 'The fan displays show video or images only: select VIDEO, or audio will only play in Winamp.',
    'Stock detectará la imagen, el vídeo o el audio del enlace.': 'Stock will detect the image, video or audio from the link.',
    'IMPORTAR COMO': 'IMPORT AS',
    'VÍDEO': 'VIDEO',
    'SUBTÍTULOS / SUBTITLES': 'SUBTITLES',
    'Sin subtítulos': 'No subtitles',
    'Originales · CC':'Original tracks · CC',
    'Generar en castellano':'Generate Spanish',
    'Generar en inglés':'Generate English',
    'Ayuda de formatos':'Format help',
    'Ayuda de envío':'Delivery help',
    '✂ Recortar y unir':'✂ Trim and join',
    'Castellano': 'Spanish',
    'FORMATOS': 'FORMATS',
    'Conservar formato original': 'Keep original format',
    'Vertical y horizontal': 'Portrait and landscape',
    'Vertical · 9:16': 'Portrait · 9:16',
    'Horizontal · 16:9': 'Landscape · 16:9',
    'Todos los formatos del proyecto': 'All project formats',
    'Todos · vertical y horizontal': 'All · portrait and landscape',
    'IMPORTAR EN ADMIRA STUDIO': 'IMPORT INTO ADMIRA STUDIO',
    'Prioridad de emisión': 'Playback priority',
    '2 · Normal': '2 · Normal',
    '1 · Emitir primero': '1 · Play first',
    '0 · Emergencia exclusiva': '0 · Exclusive emergency',
    'Añadir al final de una playlist': 'Add to the end of a playlist',
    'Sin destino, se guarda en Stock.': 'With no destination, it is saved to Stock.',
    'Elige la pantalla en el panel antes de empezar.': 'Choose the screen in the panel before starting.',
    'COMENTARIO': 'COMMENT',
    'opcional': 'optional',
    'Título o notas para encontrarlo en Stock': 'Title or notes to find it in Stock',
    'Duración': 'Duration',
    'Peso': 'File size',
    'Sin datos': 'No data',
    'Importación automática': 'Automatic import',
    'Empieza en este panel sin otra confirmación.': 'Start in this panel without another confirmation.',
    'Listo para importar.': 'Ready to import.',
    'Al continuar, la URL, el título y los datos que añadas se envían de forma segura a Admira Studio para realizar la importación.': 'Continuing securely sends the URL, title and any details you add to Admira Studio to perform the import.',
    'Privacidad': 'Privacy',
    'ABRIR STOCK ↗': 'OPEN STOCK ↗',
    'SOPORTE ↗': 'SUPPORT ↗',
    'Importación': 'Import',
    'Volver': 'Back',
    'Etiqueta automática: #{tag}': 'Automatic tag: #{tag}',
    'No se pudo comprobar la sesión.': 'Could not verify the session.',
    'Todos los proyectos': 'All projects',
    'Elegir proyecto': 'Choose a project',
    'Sin proyectos': 'No projects',
    'Reintentar': 'Retry',
    'Todos los formatos de {project} ({count})': 'All formats for {project} ({count})',
    'Formatos de {project}': 'Formats for {project}',
    '{name} · {pattern} · {count} pantallas': '{name} · {pattern} · {count} screens',
    'No se pudieron verificar los formatos custom. Vuelve a cargar los proyectos.': 'Could not verify the custom formats. Reload the projects.',
    'No se pudo abrir el acceso con Google.': 'Could not open Google sign-in.',
    'Vídeo listo para importar.': 'Video ready to import.',
    'Enlace listo para importar.': 'Link ready to import.',
    'Busca un título en YouTube o pega un enlace público.': 'Search for a YouTube title or paste a public link.',
    'Introduce una URL pública HTTP o HTTPS.': 'Enter a public HTTP or HTTPS URL.',
    'Buscando en YouTube…': 'Searching YouTube…',
    'YouTube no está disponible.': 'YouTube is unavailable.',
    'Elige un vídeo para importarlo.': 'Choose a video to import.',
    'No se encontraron vídeos. Prueba otra búsqueda.': 'No videos found. Try another search.',
    'No se pudo cargar el reproductor. Vuelve a intentarlo.': 'Could not load the player. Try again.',
    'Vista previa de YouTube': 'YouTube preview',
    '{size} MB (última importación)': '{size} MB (last import)',
    'Consultando…': 'Checking…',
    'Tras convertir a MP3': 'After MP3 conversion',
    'Supera 1 GB': 'Exceeds 1 GB',
    '{size} · Hasta {time} aprox.': '{size} · Up to about {time}',
    'Vídeo de YouTube': 'YouTube video',
    'Todos los formatos del proyecto. Los formatos custom se revisan y exportan desde Adaptador.': 'All project formats. Review and export custom formats in the Adapter.',
    'De izquierda a derecha: {layout}': 'From left to right: {layout}',
    'Formato propio del proyecto. Se prepara para revisar en Adaptador.': 'Custom project format. Prepared for review in the Adapter.',
    'Original horizontal · {width} × {height}': 'Original landscape · {width} × {height}',
    'Original vertical · {width} × {height}': 'Original portrait · {width} × {height}',
    'Original cuadrado · {width} × {height}': 'Original square · {width} × {height}',
    'Orientación original pendiente. Puedes elegir la adaptación.': 'Original orientation pending. You can choose an adaptation.',
    'Importación en curso': 'Import in progress',
    'Mantén abierto el panel hasta que termine la importación.': 'Keep the panel open until the import finishes.',
    'Comprobando tu sesión de Admira Studio…': 'Checking your Admira Studio session…',
    'No se pudo comprobar tu sesión. Pulsa «Reintentar» arriba.': 'Your session could not be checked. Click “Retry” above.',
    'Tu sesión de Admira Studio ha caducado: pulsa «Entrar con Google» arriba.': 'Your Admira Studio session has expired: click “Sign in with Google” above.',
    'Tu cuenta no tiene proyectos en Admira Studio.': 'Your account has no projects in Admira Studio.',
    'Elige un proyecto arriba para importar.': 'Choose a project above to import.',
    'Marca VÍDEO, AUDIO o los dos.': 'Select VIDEO, AUDIO or both.',
    'Admira Studio no responde. Pulsa «Reintentar».': 'Admira Studio is not responding. Click “Retry”.',
    'Se guarda el original y Stock crea la otra orientación con fondo difuminado: listo para players horizontales y verticales.': 'The original is kept and Stock creates the other orientation with a blurred background, ready for landscape and portrait players.',
    'No se pudo cargar el formulario de importación. Comprueba tu sesión y revisa Stock antes de volver a importar; no se ha podido confirmar el resultado.': 'Could not load the import form. Check your session and Stock before importing again; the result could not be confirmed.',
    '¿Salir de la importación en curso?': 'Leave the import in progress?',
    'Importación guardada en Stock. Recuperando la ficha…': 'Import saved to Stock. Opening the item…',
    'Importación completada en Stock; no se pudo recuperar la ficha. Revisa Stock antes de volver a importar.': 'Import completed in Stock; the item could not be opened. Check Stock before importing again.',
    'Importación completada en Stock.': 'Import completed in Stock.',
    'Importación completada en Stock; no se pudo abrir la pestaña. Abre Stock para consultar el resultado antes de volver a importar.': 'Import completed in Stock; the tab could not be opened. Open Stock to check the result before importing again.',
    'Has salido de la importación.': 'You have left the import.',
    'Preparando la importación…': 'Preparing the import…',
    'No se pudo abrir Admira Studio': 'Could not open Admira Studio',
    'No se pudo abrir: {error}': 'Could not open: {error}',
    'Termina la importación en curso y vuelve a pulsar Actualizar.': 'Finish the current import, then select Update again.',
    'Comprobando la actualización…': 'Checking for an update…',
    'No se pudo comprobar la actualización.': 'Could not check for an update.',
    'Actualizando… el panel se cerrará un momento.': 'Updating… the panel will close briefly.',
    'Se ha abierto la Chrome Web Store: pulsa allí para actualizar o reinstalar.': 'The Chrome Web Store is open: update or reinstall there.',
  });
  let language = 'es';
  let preferenceRevision = 0;
  const listeners = new Set(), observed = new Map(), textSources = new WeakMap(), attributeSources = new WeakMap();
  const attributes = ['placeholder', 'title', 'aria-label', 'alt', 'label'];
  let patterns = [];
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function templatePattern(template) {
    const names = [], chunks = [];
    let cursor = 0;
    for (const match of template.matchAll(/\{([A-Za-z]\w*)\}/g)) {
      chunks.push(escape(template.slice(cursor, match.index)), '(.+?)');
      names.push(match[1]); cursor = match.index + match[0].length;
    }
    chunks.push(escape(template.slice(cursor)));
    return names.length ? { regex: new RegExp('^' + chunks.join('') + '$'), names } : null;
  }
  function rebuildPatterns() {
    patterns = Object.entries(messages).flatMap(([es, en]) => {
      const source = templatePattern(es), target = templatePattern(en);
      return source ? [{ es, en, source, target }] : [];
    });
  }
  function interpolate(template, vars) {
    return template.replace(/\{([A-Za-z]\w*)\}/g, (all, key) => Object.hasOwn(vars, key) ? String(vars[key]) : all);
  }
  function matchTemplate(text, direction) {
    for (const entry of patterns) {
      const pattern = direction === 'en' ? entry.source : entry.target;
      const match = pattern?.regex.exec(text);
      if (match) {
        const vars = Object.fromEntries(pattern.names.map((name, index) => [name, match[index + 1]]));
        for (const key of ['error', 'reason']) if (vars[key]) vars[key] = direction === 'en' ? translateString(vars[key], 'en') : canonical(vars[key]);
        return interpolate(direction === 'en' ? entry.en : entry.es, vars);
      }
    }
    return null;
  }
  function canonical(text) {
    const exact = Object.entries(messages).find(([, en]) => en === text);
    if (exact) return exact[0];
    const matched = matchTemplate(text, 'es');
    if (matched) return matched;
    if (text.includes('\n')) return text.split('\n').map(line => {
      const trimmed = line.trim();
      return trimmed ? line.replace(trimmed, () => canonical(trimmed)) : line;
    }).join('\n');
    return text;
  }
  function translateString(text, target = language) {
    const source = String(text ?? '');
    if (target === 'es') return source;
    if (Object.hasOwn(messages, source)) return messages[source];
    const matched = matchTemplate(source, 'en');
    if (matched) return matched;
    if (source.includes('\n')) return source.split('\n').map(line => {
      const trimmed = line.trim();
      return trimmed ? line.replace(trimmed, () => translateString(trimmed, target)) : line;
    }).join('\n');
    return source;
  }
  function t(text, vars = {}) {
    return interpolate(translateString(text), vars);
  }
  function ignored(node) {
    for (let element = node.nodeType === 1 ? node : node.parentElement; element; element = element.parentElement) {
      if (element.hasAttribute?.('data-i18n-ignore') || element.getAttribute?.('translate') === 'no' ||
          /^(SCRIPT|STYLE|NOSCRIPT)$/.test(element.tagName || '') ||
          (/^(CODE|PRE)$/.test(element.tagName || '') && !element.hasAttribute?.('data-i18n-ui')) ||
          (element.tagName === 'TEXTAREA' && node.nodeType === 3)) return true;
    }
    return false;
  }
  function valueSource(records, key, current) {
    const previous = records.get(key);
    if (previous && current === previous.last) return previous.source;
    return canonical(current);
  }
  function translateNode(node) {
    if (!node || ignored(node)) return;
    if (node.nodeType === 3) {
      const current = node.nodeValue;
      if (!current?.trim()) return;
      const previous = textSources.get(node);
      const source = previous && current === previous.last ? previous.source : canonical(current.trim());
      const translated = translateString(source);
      const next = current.replace(current.trim(), () => translated);
      textSources.set(node, { source, last: next });
      if (current !== next) node.nodeValue = next;
      return;
    }
    if (node.nodeType === 1) {
      let records = attributeSources.get(node);
      if (!records) { records = new Map(); attributeSources.set(node, records); }
      for (const name of attributes) {
        const current = node.getAttribute(name);
        if (current === null) continue;
        const source = valueSource(records, name, current), next = translateString(source);
        records.set(name, { source, last: next });
        if (current !== next) node.setAttribute(name, next);
      }
    }
    for (const child of Array.from(node.childNodes || [])) translateNode(child);
  }
  function translate(target = root.document) {
    if (target) translateNode(target);
    return target;
  }
  function observe(target) {
    if (!target || !root.MutationObserver) { translate(target); return () => {}; }
    if (observed.has(target)) return observed.get(target).disconnect;
    const observer = new root.MutationObserver(() => translate(target));
    const disconnect = () => { observer.disconnect(); observed.delete(target); };
    observed.set(target, { observer, disconnect });
    observer.observe(target, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: attributes });
    translate(target);
    return disconnect;
  }
  function panelDocument() {
    return root.document?.body?.hasAttribute?.('data-admira-importer-panel') ? root.document : null;
  }
  function applyLanguage(value) {
    language = value;
    const document = panelDocument();
    if (document) document.documentElement.lang = value;
    for (const target of observed.keys()) translate(target);
    for (const listener of listeners) listener(value);
    return value;
  }
  async function setLanguage(value) {
    if (!['es', 'en'].includes(value)) throw new TypeError('Interface language must be es or en');
    ++preferenceRevision;
    applyLanguage(value);
    try { await root.chrome?.storage?.local?.set({ interfaceLanguage: value }); } catch { /* The active language remains usable if local storage is unavailable. */ }
    return value;
  }
  function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
  function register(extra) {
    for (const [es, en] of Object.entries(extra || {})) if (typeof en === 'string') messages[es] = en;
    rebuildPatterns();
    for (const target of observed.keys()) translate(target);
  }
  rebuildPatterns();
  const ready = (async () => {
    const revision = preferenceRevision;
    let saved;
    try { saved = (await root.chrome?.storage?.local?.get('interfaceLanguage'))?.interfaceLanguage; } catch {}
    // A user choice or storage event received during the read is newer than its snapshot.
    if (revision === preferenceRevision) applyLanguage(['es', 'en'].includes(saved) ? saved : 'es');
    const start = () => { if (panelDocument()) observe(root.document.body); };
    if (root.document?.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
    return language;
  })();
  root.chrome?.storage?.onChanged?.addListener((changes, area) => {
    const value = changes?.interfaceLanguage?.newValue;
    if (area === 'local' && ['es', 'en'].includes(value)) {
      ++preferenceRevision;
      if (value !== language) applyLanguage(value);
    }
  });
  root.AdmiraI18n = Object.freeze({ ready, getLanguage: () => language, setLanguage, t, translate, observe, subscribe, register,
    get messages() { return Object.freeze({ ...messages }); } });
})(globalThis);
