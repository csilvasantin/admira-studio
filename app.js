(function () {
  const STORAGE_KEY = 'pixer-brief-v.2026.05.02-r35';
  const KEYS_STORE = 'pixer-keys';
  const VERSION = 'v.2026.05.02-r35';
  const COSTES_FECHA = '2026-05-15';
  const ELEVEN_WORKER_URL = 'https://api.admira.store';
  const XAI_WORKER_URL    = 'https://api.admira.store';
  let _pxTok = '', _pxExp = 0;
  async function pixeriaApiToken() {
    const now = Date.now() / 1000;
    if (_pxTok && _pxExp > now + 20) return _pxTok;
    const r = await fetch('/auth/api-token', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } });
    if (!r.ok) return '';
    const data = await r.json().catch(() => ({}));
    _pxTok = data.token || '';
    _pxExp = Number(data.exp) || 0;
    return _pxTok;
  }
  async function paidFetch(url, init) {
    const next = Object.assign({}, init);
    const headers = new Headers(next.headers || {});
    const tok = await pixeriaApiToken();
    if (tok && !headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + tok);
    next.headers = headers;
    return fetch(url, next);
  }

  // ─── API keys (localStorage) ───────────────────────────────────────
  function loadKeys() {
    try { return JSON.parse(localStorage.getItem(KEYS_STORE) || '{}'); }
    catch { return {}; }
  }
  function saveKeys(k) {
    try { localStorage.setItem(KEYS_STORE, JSON.stringify(k)); } catch {}
  }
  function hasKeyFor(motorId) {
    const k = loadKeys();
    if (motorId === 'elevenlabs-v2') return true; // proxied vía worker pixer-eleven
    if (motorId === 'elevenlabs-flash-v2-5') return true; // proxied vía worker pixer-eleven
    if (motorId === 'elevenlabs-v3' || motorId === 'grok-voice') return true; // ruta ElevenLabs vía proxy; no verifica sesión ni saldo
    if (motorId === 'grok-imagine-image-pro') return true; // proxied vía worker
    if (motorId === 'grok-imagine-video') return true; // xAI vídeo · proxied vía worker (/xai/video)
    if (motorId === 'imagen-4.0-ultra-generate-001') return true; // Gemini API key
    if (motorId === 'nano-banana') return true; // Gemini 2.5 Flash Image via worker
    if (motorId === 'nano-banana-pro') return true; // Gemini 3 Pro Image via worker
    if (motorId.startsWith('veo-3.0-')) return true; // Gemini API key (worker pixer-eleven) · incl. @1080p
    if (motorId === 'veo-3.1-fast-generate-preview') return true; // Gemini API key
    if (motorId === 'gemini-omni-flash') return false; // API aún no pública (Google I/O 2026) — sin endpoint todavía
    if (motorId === 'suno-local-v45') return true; // depende del proxy local, se chequea aparte
    if (motorId === 'suno-local-v5') return true; // depende del proxy local, se chequea aparte
    if (motorId === 'suno-web') return true; // cola /api/suno-queue + suno-local execute
    if (motorId === 'lyria-3-pro-preview' || motorId === 'pixer-loop') return true; // rutas Suno configuradas; no verifica sesión ni saldo
    if (motorId === 'runway-gen3' || motorId === 'openai-tts-hd' || motorId === 'openai-sora') return false;
    return true;
  }
  function bindSettingsModal() {
    const dlg = document.getElementById('keysModal');
    const open = document.getElementById('openSettings');
    if (!dlg || !open) return;
    const inEL = document.getElementById('key-elevenlabs');
    const inELV = document.getElementById('key-elevenlabs-voice');
    const inX = document.getElementById('key-xai');
    function refresh() {
      const k = loadKeys();
      if (inEL) inEL.value = k.elevenlabs || '';
      if (inELV) inELV.value = k.elevenlabs_voice || '';
      if (inX) inX.value = k.xai || '';
    }
    open.addEventListener('click', () => { refresh(); dlg.showModal(); });
    document.getElementById('closeKeys')?.addEventListener('click', () => dlg.close());
    document.getElementById('saveKeys')?.addEventListener('click', () => {
      const k = {
        elevenlabs: inEL?.value.trim() || undefined,
        elevenlabs_voice: inELV?.value.trim() || undefined,
        xai: inX?.value.trim() || undefined,
      };
      saveKeys(k);
      showToast('Keys guardadas');
      dlg.close();
      renderMotorSelectors();
    });
    document.getElementById('clearKeys')?.addEventListener('click', () => {
      if (!confirm(providerCopy('¿Borrar todas las API keys de este navegador?', 'Delete all API keys from this browser?'))) return;
      localStorage.removeItem(KEYS_STORE);
      refresh();
      showToast('Keys borradas');
      renderMotorSelectors();
    });
  }

  // Defaults por sección. Se aplican solo si la sección está vacía en localStorage.
  const DEFAULTS = {
    cliente: 'Admira Studio',
    audio: {
      personaje: 'Voz adulta cálida',
      idioma: 'Espanol (ES)',
      tono: 'Cercano',
      ritmo: '8s, ritmo medio',
      guion: 'Esto es una prueba',
      cta: 'Visita admira.xp',
    },
    musica: {
      bpm: '92',
      tonalidad: 'C menor',
      versiones: 'Loop 8s · Stinger 2s',
      uso: 'Bed de menú + stinger de cierre',
      emocion: ['Calma', 'Marca'],
      capas: ['Base', 'Pad'],
    },
    imagenes: {
      paleta: 'Verde fósforo + negro profundo',
      encuadre: 'Cuadrado 1:1',
      luz: 'Atardecer suave, contraste medio',
      realismo: 'Foto realista',
      prompt: 'Una pantalla de terminal vintage estilo Matrix con código verde cayendo, luz cinematográfica',
      assets: '1 imagen 1024x1024',
    },
    video: {
      hook: 'Una pregunta directa al espectador en 3 segundos',
      desarrollo: 'Mostrar producto con planos cortos y cierre con logo',
      cierre: 'Logo + claim',
      cta: 'Visita admira.xp',
      canal: 'Reel vertical 9:16',
      duracion: '15s',
      reusa: ['audio', 'musica'],
    },
    publicidad: {
      source: 'Simulador local',
      screen: 'escaparate',
      privacy: 'No guardar imagen, no identificar personas, usar solo señal efímera agregada',
      product: 'Colección XpaceOS Retail',
      context: 'Escaparate interactivo en tienda física',
      offerMale: 'Rendimiento, tecnología y estilo urbano',
      offerFemale: 'Diseño, comodidad y expresión personal',
      offerNeutral: 'Nueva colección disponible hoy',
      cta: 'Toca la pantalla y pruébalo en el gemelo',
      style: 'Matrix retail, neón verde, producto hero, texto alto contraste',
      segment: 'neutral',
      confidence: '0.64',
      // Nuevo modelo Target (creación con Target completo)
      mode: 'batch', // 'batch' | 'live'
      targets: [],   // array de {id, gender, ageBand, persona, label, headline?, offer?, visual?, tone?}
    },
  };

  function applyDefaults() {
    const store = loadStore();
    let changed = false;
    // Migracion: el default antiguo era 'Demo Admira Studio'. Si nadie lo edito,
    // lo movemos al nuevo default de marca 'Admira Studio' (el separador "//"
    // se aplica via deriveAssetTitle, no aqui).
    if (!store.cliente || store.cliente === 'Demo Admira Studio') { store.cliente = DEFAULTS.cliente; changed = true; }
    for (const key of ['audio', 'musica', 'imagenes', 'video', 'publicidad']) {
      if (!store[key] || Object.keys(store[key]).length === 0) {
        store[key] = JSON.parse(JSON.stringify(DEFAULTS[key]));
        changed = true;
      }
    }
    if (changed) saveStore(store);
  }

  // Texto de proveedor según el idioma de la página; los IDs guardados no cambian.
  function providerCopy(es, en) { return document.documentElement.lang === 'en' ? en : es; }

  // Catálogo de motores por sección. Default = primer elemento; no implica gratuidad.
  const MOTORES = {
    audio: [
      { id: 'web-speech', nombre: 'Google TTS', tipo: 'free', badge: 'Good', coste: providerCopy('TTS gratuito vía proxy', 'Free TTS via proxy'), desc: providerCopy('MP3 de Google TTS; respaldo Web Speech local sin fichero', 'Google TTS MP3; local Web Speech fallback without a file') },
      { id: 'grok-voice', nombre: 'ElevenLabs Flash v2.5', tipo: 'pro', badge: 'Better', coste: providerCopy('crédito ElevenLabs · vía proxy', 'ElevenLabs credit · via proxy'), desc: 'eleven_flash_v2_5' },
      { id: 'elevenlabs-v3', nombre: 'ElevenLabs v3', tipo: 'pro', badge: 'Best', coste: providerCopy('crédito ElevenLabs · vía proxy', 'ElevenLabs credit · via proxy'), desc: providerCopy('expresividad · etiquetas emocionales', 'Expressiveness · emotion tags') },
    ],
    musica: [
      { id: 'pixer-loop', nombre: 'Suno v4.5', tipo: 'pro', badge: 'Good', coste: providerCopy('créditos Suno · cuenta Pro', 'Suno credits · Pro account'), desc: 'chirp-v4-5 · '+providerCopy('generación vía proxy Suno', 'Generation via Suno proxy'), use: providerCopy('Borrador', 'Draft') },
      { id: 'lyria-3-pro-preview', nombre: 'Suno v5', tipo: 'pro', badge: 'Better', coste: providerCopy('créditos Suno · cuenta Pro', 'Suno credits · Pro account'), desc: 'chirp-v5 · '+providerCopy('generación vía proxy Suno', 'Generation via Suno proxy'), use: providerCopy('Alternativa', 'Alternative') },
      { id: 'suno-local-v5', nombre: 'Suno v5.5', tipo: 'pro', badge: 'Best', coste: providerCopy('créditos Suno · cuenta Pro', 'Suno credits · Pro account'), desc: 'chirp-v5-5 · '+providerCopy('generación vía proxy Suno', 'Generation via Suno proxy'), use: 'Master' },
      { id: 'suno-web', nombre: 'Suno', tipo: 'pro', badge: 'Suno', coste: providerCopy('créditos Suno · cuenta Pro', 'Suno credits · Pro account'), desc: providerCopy('cola Suno · ESP/ENG · ejecutar → Stock', 'Suno queue · ESP/ENG · execute → Stock'), use: providerCopy('Cápsula', 'Capsule') },
    ],
    imagenes: [
      { id: 'nano-banana',                   nombre: 'Nano Banana (Gemini 2.5)', tipo: 'free', badge: 'Good',   coste: providerCopy('gratis (free tier)', "free tier"),   desc: providerCopy('generación + edición · Gemini 2.5 Flash Image', "generation + editing · Gemini 2.5 Flash Image") },
      { id: 'nano-banana-pro',               nombre: 'Nano Banana Pro (Gemini 3)', tipo: 'pro', badge: 'Best', coste: 'premium · Gemini 3 Pro Image', desc: providerCopy('máxima calidad y seguimiento de prompt', "maximum quality and prompt adherence") },
      { id: 'grok-imagine-image-pro',        nombre: 'Grok Imagine Pro (xAI)',  tipo: 'pro',  badge: 'Better', coste: providerCopy('$0.07 / imagen', "$0.07 / image"),       desc: providerCopy('mayor calidad · vía worker', "higher quality · via worker") },
    ],
    video: [
      { id: 'pollinations-wan-fast',         nombre: providerCopy('Pollinations · Wan (gratis)', "Pollinations · Wan (free)"), tipo: 'free', badge: 'Good',   coste: providerCopy('gratis · vía worker', "free · via worker"), desc: providerCopy('texto→vídeo gratis · Wan-Fast · 720p', "free text-to-video · Wan-Fast · 720p") },
      { id: 'veo-3.0-generate-001',          nombre: 'Veo 3 (Google)',       tipo: 'pro', badge: 'Better', coste: providerCopy('~$0.40 / segundo', "~$0.40 / second"), desc: providerCopy('audio nativo · 720p', "native audio · 720p") },
      { id: 'grok-imagine-video',            nombre: 'Grok Imagine Video (xAI)', tipo: 'pro', badge: 'Best', coste: providerCopy('premium · vía worker xAI', "premium · via xAI worker"), desc: providerCopy('Grok Imagine · vídeo cinemático · 720p', "Grok Imagine · cinematic video · 720p") },
    ],
  };

  function loadStore() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); }
    catch { return {}; }
  }
  function saveStore(data) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch {}
  }
  function setNested(obj, path, value) {
    const keys = path.split('.');
    let ref = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      ref[keys[i]] = ref[keys[i]] || {};
      ref = ref[keys[i]];
    }
    if (value === undefined || value === null || value === '' ||
        (Array.isArray(value) && value.length === 0)) {
      delete ref[keys[keys.length - 1]];
    } else {
      ref[keys[keys.length - 1]] = value;
    }
  }
  function getNested(obj, path) {
    return path.split('.').reduce((o, k) => (o && o[k] !== undefined ? o[k] : undefined), obj);
  }
  function pruneEmpty(obj) {
    if (Array.isArray(obj)) return obj;
    if (obj && typeof obj === 'object') {
      const out = {};
      for (const k of Object.keys(obj)) {
        const v = pruneEmpty(obj[k]);
        if (v === undefined) continue;
        if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) continue;
        if (Array.isArray(v) && v.length === 0) continue;
        out[k] = v;
      }
      return out;
    }
    return obj;
  }

  // Hidratar inputs desde localStorage
  function hydrate(scope) {
    const store = loadStore();
    scope.querySelectorAll('input[type=text], select, textarea').forEach(el => {
      if (!el.name) return;
      const v = getNested(store, el.name);
      if (v !== undefined) el.value = v;
    });
    scope.querySelectorAll('.chips[data-name]').forEach(group => {
      const arr = getNested(store, group.dataset.name) || [];
      group.querySelectorAll('input').forEach(i => {
        i.checked = arr.includes(i.value);
        const chip = i.closest('.chip');
        if (chip) chip.classList.toggle('active', i.checked);
      });
    });
  }

  // Render del selector de motor IA en placeholders [data-motor-section="<seccion>"]
  function renderMotorSelectors() {
    document.querySelectorAll('[data-motor-section]').forEach(host => {
      const seccion = host.dataset.motorSection;
      const opciones = MOTORES[seccion];
      if (!opciones) return;
      const store = loadStore();
      // imagenes y video admiten multi-select: click cada motor para añadir/quitar.
      // Para comparar 2-3 motores en paralelo basta con marcar varias.
      const isMulti = (seccion === 'imagenes' || seccion === 'video');
      const inputType = isMulti ? 'checkbox' : 'radio';
      let selected;
      if (isMulti) {
        const m = store[seccion] && store[seccion].motors;
        if (Array.isArray(m) && m.length) {
          selected = m.filter(id => opciones.some(o => o.id === id));
        }
        if (!selected || !selected.length) {
          const single = (store[seccion] && store[seccion].motor) || opciones[0].id;
          selected = [opciones.some(o => o.id === single) ? single : opciones[0].id];
        }
      } else {
        selected = [(store[seccion] && store[seccion].motor) || opciones[0].id];
      }
      const groupName = `motor-${seccion}-${Math.random().toString(36).slice(2, 8)}`;
      const opts = opciones.map(o => {
        const badgeText = o.soon ? 'Próximamente' : (o.badge || o.tipo);
        const badgeCls = o.soon ? 'soon' : (o.badge ? o.badge : o.tipo).toLowerCase();
        return `
        <div class="motor-opt${o.soon ? ' soon' : ''}">
          <input type="${inputType}" id="${groupName}-${o.id}" name="${groupName}" value="${o.id}" ${selected.includes(o.id) ? 'checked' : ''}${o.soon ? ' disabled' : ''}>
          <label for="${groupName}-${o.id}">
            <span class="motor-name">${o.nombre}<span class="motor-tag ${o.tipo} ${badgeCls}">${badgeText}</span></span>
            ${o.use ? `<span class="motor-use">${o.use}</span>` : ''}
            <span class="motor-cost">${o.coste}</span>
            <span class="motor-desc">${o.desc}</span>
          </label>
        </div>`;
      }).join('');
      const titleHint = isMulti
        ? `<span style="color:#75aab9;font-weight:normal;font-size:11px;margin-left:8px">· ${providerCopy('multi-click para comparar', 'select multiple engines to compare')}</span>`
        : '';
      host.innerHTML = `
        <div class="motor-section" data-section="${seccion}">
          <div class="motor-head">
            <span class="motor-title">${providerCopy('Motor', 'Engine')} · ${providerCopy(seccion, ({ audio: 'audio', musica: 'music', imagenes: 'images', video: 'video' })[seccion] || seccion)}${titleHint}</span>
            <span class="motor-disclaimer">${seccion === 'audio' || seccion === 'musica' ? providerCopy('Crédito según cuenta del proveedor', 'Credit depends on provider account') : providerCopy('Costes orientativos a ', 'Indicative costs as of ') + COSTES_FECHA}</span>
          </div>
          <div class="motor-grid" data-count="${opciones.length}">${opts}</div>
          <div class="motor-warning" data-warning hidden></div>
        </div>`;
      function renderWarning() {
        const wrap = host.querySelector('[data-warning]');
        if (!wrap) return;
        const motor = opciones.find(o => o.id === ((loadStore()[seccion] && loadStore()[seccion].motor) || opciones[0].id));
        if (!motor || motor.tipo !== 'pro') { wrap.hidden = true; wrap.innerHTML = ''; return; }
        const ok = hasKeyFor(motor.id);
        const keyLabel = motor.id === 'grok-voice' || motor.id.startsWith('elevenlabs-') ? 'PROXY ElevenLabs · /tts'
                       : motor.id === 'grok-imagine-image-pro' ? 'WORKER pixer-eleven'
                       : motor.id === 'grok-imagine-video' ? 'WORKER pixer-eleven (xAI)'
                       : motor.id.startsWith('suno-local-') || motor.id === 'pixer-loop' || motor.id === 'lyria-3-pro-preview' ? 'PROXY Suno · /generate'
                       : motor.id === 'suno-web' ? 'COLA /api/suno-queue + suno-local'
                       : motor.id === 'nano-banana' ? 'WORKER pixer-eleven (Gemini)'
                       : (motor.id.startsWith('imagen-') || motor.id.startsWith('veo-')) ? 'WORKER pixer-eleven (Gemini)'
                       : (motor.id === 'runway-gen3' || motor.id === 'openai-tts-hd' || motor.id === 'openai-sora') ? 'BACKEND_REQUERIDO'
                       : 'API_KEY';
        const routedProvider = seccion === 'audio' || seccion === 'musica';
        wrap.hidden = false;
        wrap.innerHTML = routedProvider ? `
          <span class="warn-icon">⚠</span>
          <strong>${motor.nombre}</strong> · ${motor.coste}.
          <span class="warn-ok">${providerCopy('Ruta configurada', 'Configured route')}: ${keyLabel}. ${providerCopy('Requiere sesión y crédito del proveedor; disponibilidad y saldo no verificados.', 'Requires a session and provider credit; availability and balance are not verified.')}</span>` : `
          <span class="warn-icon">⚠</span>
          <strong>${motor.nombre}</strong> ${providerCopy("es de pago — consume tokens", "is paid — consumes tokens")} (${motor.coste}).
          ${ok
            ? `<span class="warn-ok">[ KEY ${keyLabel} ${providerCopy("configurada", "configured")} ]</span>`
            : `<span class="warn-missing">[ ${providerCopy("FALTA", "MISSING")} ${keyLabel} · ${providerCopy("pulsa", "click")} <a href="#" data-open-keys>⚙ KEYS</a> ]</span>`}`;
        wrap.querySelector('[data-open-keys]')?.addEventListener('click', (e) => {
          e.preventDefault();
          document.getElementById('openSettings')?.click();
        });
      }
      host.querySelectorAll('input').forEach(r => {
        r.addEventListener('change', () => {
          const s = loadStore();
          if (isMulti) {
            const all = Array.from(host.querySelectorAll('input:checked')).map(x => x.value);
            // Garantiza al menos 1 seleccionado: si el usuario desmarcó el último, lo re-marcamos.
            if (all.length === 0) { r.checked = true; return; }
            setNested(s, `${seccion}.motors`, all);
            // Mantener s.motor como el primero seleccionado para back-compat con paths
            // antiguos del store (briefs persistidos antes de la multi-select).
            setNested(s, `${seccion}.motor`, all[0]);
          } else {
            if (!r.checked) return;
            setNested(s, `${seccion}.motor`, r.value);
          }
          saveStore(s);
          renderWarning();
          if (seccion === 'musica') {
            updateMusicStage('engine');
            refreshMusicHealth(false);
            syncSunoCapsulaPanel();
          }
        });
      });
      renderWarning();
      // Asegurar que el motor por defecto queda en store si no había nada
      if (!store[seccion] || !store[seccion].motor) {
        const s = loadStore();
        setNested(s, `${seccion}.motor`, opciones[0].id);
        saveStore(s);
      }
    });
  }

  // Persistir cambios
  function bindPersistence(scope) {
    function persistFromInput(el) {
      const store = loadStore();
      setNested(store, el.name, el.value.trim());
      saveStore(store);
    }
    scope.querySelectorAll('input[type=text], select, textarea').forEach(el => {
      if (!el.name) return;
      el.addEventListener('input', () => persistFromInput(el));
      el.addEventListener('change', () => persistFromInput(el));
    });
    scope.querySelectorAll('.chips[data-name]').forEach(group => {
      const name = group.dataset.name;
      group.querySelectorAll('input').forEach(i => {
        i.addEventListener('change', () => {
          const chip = i.closest('.chip');
          if (chip) chip.classList.toggle('active', i.checked);
          const values = Array.from(group.querySelectorAll('input:checked')).map(x => x.value);
          const store = loadStore();
          setNested(store, name, values);
          saveStore(store);
        });
      });
    });
  }

  function buildBrief(scopeKeys) {
    const store = loadStore();
    const data = { meta: { version: VERSION, generado: new Date().toISOString() } };
    if (store.cliente) data.cliente = store.cliente;
    const sections = scopeKeys || ['audio', 'musica', 'imagenes', 'video'];
    for (const k of sections) {
      if (store[k]) data[k] = store[k];
    }
    return pruneEmpty(data);
  }

  function toMarkdown(d) {
    const lines = [];
    lines.push('# Brief Admira Studio x Admira.xp');
    if (d.cliente) lines.push(`**Cliente / proyecto:** ${d.cliente}`);
    lines.push(`**Version:** ${d.meta.version}  ·  **Generado:** ${d.meta.generado}`);
    const sections = [
      ['audio', 'Audio'],
      ['musica', 'Musica'],
      ['imagenes', 'Imagenes'],
      ['video', 'Video'],
      ['publicidad', 'Publicidad segmentada'],
    ];
    for (const [key, title] of sections) {
      if (!d[key]) continue;
      lines.push('', `## ${title}`);
      for (const [k, v] of Object.entries(d[key])) {
        const val = Array.isArray(v) ? v.join(', ') : v;
        lines.push(`- **${k}:** ${val}`);
      }
    }
    return lines.join('\n');
  }

  function showToast(msg) {
    let t = document.querySelector('.toast');
    if (!t) {
      t = document.createElement('div');
      t.className = 'toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => t.classList.remove('show'), 1400);
  }

  function bindBriefActions(out, scopeKeys) {
    function current() { return buildBrief(scopeKeys); }
    const map = {
      // Publica en Stock la música ya creada: dispara el botón «publicar» del
      // primer clip del reproductor (reusa todo el flujo de publishToStock).
      sendToStock: () => {
        const pb = document.querySelector('#player .publish-btn:not(.done)');
        if (!pb) { showToast('Crea el contenido primero (o ya está en Stock)'); return; }
        pb.click();
      },
      genBrief: () => { out.textContent = JSON.stringify(current(), null, 2); },
      copyBrief: async () => { await navigator.clipboard.writeText(JSON.stringify(current(), null, 2)); showToast('JSON copiado'); },
      copyMd: async () => { await navigator.clipboard.writeText(toMarkdown(current())); showToast('Markdown copiado'); },
      dlBrief: () => {
        const d = current();
        const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const slug = (d.cliente || (scopeKeys && scopeKeys[0]) || 'brief').toLowerCase()
          .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'brief';
        a.href = url;
        a.download = `${slug}-pixer-admira-${d.meta.version}.json`;
        a.click();
        URL.revokeObjectURL(url);
      },
      clearAll: () => {
        const store = loadStore();
        if (scopeKeys && scopeKeys.length === 1 && scopeKeys[0] !== 'all') {
          delete store[scopeKeys[0]];
          if (scopeKeys[0] === 'publicidad') {
            adBaseImage = null;
            updateAdImagePreview();
          }
        } else {
          for (const k of (scopeKeys || ['audio', 'musica', 'imagenes', 'video', 'cliente'])) {
            delete store[k];
          }
          adBaseImage = null;
          updateAdImagePreview();
        }
        saveStore(store);
        document.querySelectorAll('input[type=text], select, textarea').forEach(el => { if (el.name) el.value = ''; });
        document.querySelectorAll('.chip input').forEach(i => { i.checked = false; i.closest('.chip')?.classList.remove('active'); });
        if (out) out.textContent = providerCopy('// Rellena los campos y pulsa "Generar brief".', '// Fill in the fields and press "Generate brief".');
        try { setMusicCover(''); } catch (_) {}
        showToast('Limpiado');
      },
    };
    for (const [id, fn] of Object.entries(map)) {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', fn);
    }
  }

  function loadDemo(demo, chipDemo) {
    const store = loadStore();
    Object.entries(demo).forEach(([name, value]) => setNested(store, name, value));
    if (chipDemo) Object.entries(chipDemo).forEach(([name, vals]) => setNested(store, name, vals));
    saveStore(store);
    location.reload();
  }

  // Cliente field (compartido)
  function bindCliente() {
    const el = document.getElementById('proj-cliente');
    if (!el) return;
    const store = loadStore();
    if (store.cliente) el.value = store.cliente;
    el.addEventListener('input', () => {
      const s = loadStore();
      if (el.value.trim()) s.cliente = el.value.trim(); else delete s.cliente;
      saveStore(s);
    });
  }

  // Render del catálogo de motores en placeholder [data-motor-catalog]
  function renderMotorCatalog() {
    document.querySelectorAll('[data-motor-catalog]').forEach(host => {
      const labels = { audio: 'Audio', musica: 'Música', imagenes: 'Imágenes', video: 'Video' };
      const html = Object.entries(MOTORES).map(([sec, opts]) => `
        <article class="module" style="padding: 18px;">
          <div class="module-head"><h3 style="margin:0;">${labels[sec] || sec}</h3><small>3 opciones</small></div>
          ${opts.map(o => `
            <div style="display:grid; grid-template-columns: auto 1fr auto; gap:10px; padding:8px 0; border-top:1px solid var(--line);">
              <span class="motor-tag ${o.tipo}" style="align-self:center;">${o.tipo}</span>
              <div>
                <div style="font-weight:700;">${o.nombre}</div>
                <div style="color:var(--muted); font-size:13px;">${o.desc}</div>
              </div>
              <span class="motor-cost" style="align-self:center; white-space:nowrap;">${o.coste}</span>
            </div>`).join('')}
        </article>`).join('');
      host.innerHTML = html;
    });
  }

  // ─── Reproductores por sección ─────────────────────────────────────
  function getPlayer() {
    return document.getElementById('player');
  }
  function showPlayer(html) {
    const p = getPlayer();
    if (!p) return;
    p.hidden = false;
    p.innerHTML = html;
    // Imágenes: la «pantalla» (#imageStage) deja de mostrar el estado vacío.
    document.getElementById('imageStage')?.classList.add('has-result');
  }

  // Genera el HTML de una barra de progreso (indeterminada por defecto).
  // expectedMs: opcional; si lo pasas, ETA = max(0, expectedMs - elapsed).
  function progressHtml(label, id, expectedMs) {
    return `
      <div class="pixer-progress" data-progress-id="${id}" ${expectedMs ? `data-expected="${expectedMs}"` : ''}>
        <div class="pixer-progress-bar"><div class="pixer-progress-fill"></div></div>
        <div class="pixer-progress-status">
          <span class="left" data-progress-label>${label}</span>
          <span class="right" data-progress-time>0s</span>
        </div>
      </div>`;
  }
  function startProgress(id) {
    const el = document.querySelector(`[data-progress-id="${id}"]`);
    if (!el) return () => {};
    const t0 = Date.now();
    const expected = parseInt(el.dataset.expected || '0', 10);
    const fill = el.querySelector('.pixer-progress-fill');
    const bar = el.querySelector('.pixer-progress-bar');
    const time = el.querySelector('[data-progress-time]');
    if (expected) bar.classList.add('determinate');
    const tick = setInterval(() => {
      const elapsed = (Date.now() - t0) / 1000;
      if (time) time.textContent = `${elapsed.toFixed(0)}s`;
      if (expected && fill) {
        const pct = Math.min(95, (elapsed * 1000 / expected) * 100);
        fill.style.width = pct + '%';
      }
    }, 250);
    return function stop(success = true) {
      clearInterval(tick);
      if (fill && success) fill.style.width = '100%';
    };
  }
  function setProgressLabel(id, text) {
    const el = document.querySelector(`[data-progress-id="${id}"] [data-progress-label]`);
    if (el) el.textContent = text;
  }

  const LANG_MAP = {
    'Espanol (ES)': 'es-ES',
    'Espanol (LATAM)': 'es-MX',
    'Catalan': 'ca-ES',
    'Ingles (UK)': 'en-GB',
    'Ingles (US)': 'en-US',
    'Frances': 'fr-FR',
    'Aleman': 'de-DE',
    'Portugues': 'pt-PT',
  };

  // ─── Pro models · password gate ───────────────────────────────────
  // 2026-10-05 Carlos: sin password PRO. Studio/Admira Studio ya van detrás del
  // login Google (solo miembros Admira). Solo queda un confirm de coste.
  const PRO_LOCK_KEY = 'pixer_pro_unlocked';
  function isProUnlocked() { return true; }
  function setProUnlocked(on) {
    try {
      if (on) localStorage.setItem(PRO_LOCK_KEY, '1');
      else localStorage.removeItem(PRO_LOCK_KEY);
    } catch {}
    updateProLockBadge();
  }
  async function unlockPro() { setProUnlocked(true); return true; }
  async function ensureProUnlocked() { return true; }
  async function ensureProToken() {
    // suno-local confía Origin de pixeria/admira.studio; sin token PRO.
    return '';
  }
  function updateProLockBadge() {
    const el = document.getElementById('proLockBadge');
    if (el) el.remove();
  }
  function confirmPro(motor, coste) {
    return (async () => {
      return confirm(providerCopy(`⚠ ${motor} es DE PAGO y consumirá tokens (${coste}).\n\n¿Continuar con la reproducción real?`, `⚠ ${motor.replace(/COMPARAR motores/g, "COMPARE engines").replace(/COMPARAR vídeo/g, "COMPARE video")} is PAID and will consume tokens (${coste.replace(/caracteres/g, "characters").replace(/vía/g, "via").replace(/audio nativo/g, "native audio").replace(/c\/u/g, "each")}).\n\nContinue with playback?`));
    })();
  }

  async function playAudio() {
    const s = loadStore().audio || {};
    const text = (s.guion || 'Esto es una prueba').trim();
    const motor = s.motor || 'web-speech';
    const keys = loadKeys();

    const ELEVEN_MODELS = {
      'elevenlabs-v2':         { label: 'ElevenLabs v2',         model_id: 'eleven_multilingual_v2', pricePer1k: 0.30 },
      'elevenlabs-flash-v2-5': { label: 'ElevenLabs Flash v2.5', model_id: 'eleven_flash_v2_5',      pricePer1k: 0.15 },
      'elevenlabs-v3':         { label: 'ElevenLabs v3',         model_id: 'eleven_v3',              pricePer1k: 0.30 },
      // Alias histórico guardado; la ruta actual es ElevenLabs Flash v2.5.
      'grok-voice':            { label: 'ElevenLabs Flash v2.5',            model_id: 'eleven_flash_v2_5',      pricePer1k: 0.15 },
    };
    if (ELEVEN_MODELS[motor]) {
      const { label, model_id, pricePer1k } = ELEVEN_MODELS[motor];
      const shownModel = model_id;
      if (!(await confirmPro(label, `$${(pricePer1k * 1000).toFixed(0)} / 1M caracteres · vía worker pixer-eleven`))) return;
      const voiceId = keys.elevenlabs_voice || 'EXAVITQu4vr4xnSDxMaL';
      showPlayer(`
        <div class="player-card">
          <div class="player-head">▶ AUDIO · ${label} · voice ${voiceId}</div>
          ${progressHtml(`Generando audio en ${label}...`, 'eleven', 8000)}
        </div>`);
      const stopElevenProg = startProgress('eleven');
      try {
        const r = await paidFetch(ELEVEN_WORKER_URL + '/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voice_id: voiceId,
            model_id,
            voice_settings: { stability: 0.5, similarity_boost: 0.75 },
          }),
        });
        if (!r.ok) {
          stopElevenProg(false);
          let err = '';
          try { err = JSON.stringify(await r.json()); } catch { err = await r.text(); }
          showPlayer(`<div class="player-card"><div class="player-head">▶ AUDIO · ${label} · ERROR ${r.status}</div><pre class="player-body">${err.replace(/</g,'&lt;').slice(0,400)}</pre></div>`);
          return;
        }
        const blob = await r.blob();
        const url = URL.createObjectURL(blob);
        stopElevenProg(true);
        const audioTitle = deriveAssetTitle('audio', loadStore());
        const audioCover = pollinationsCoverFor('audio', loadStore());
        const est = (text.length * pricePer1k / 1000).toFixed(4);
        const pubMeta = { type: 'locucion', motor, prompt: text, costEst: `~$${est}`, url, mime: 'audio/mpeg', thumbnail: audioCover || null };
        showPlayer(`
          <div class="player-card">
            <div class="player-head">▶ AUDIO · ${label} · voice ${voiceId}</div>
            <pre class="player-body">"${text.replace(/</g,'&lt;')}"</pre>
            ${audioCover ? `<img src="${escAttr(audioCover)}" style="width:100%;max-height:240px;object-fit:cover;border:1px solid var(--matrix);box-shadow:0 0 12px rgba(0,255,65,.3);">` : ''}
            <audio controls autoplay src="${url}" data-pixer-title="${escAttr(audioTitle)}"${audioCover ? ` data-pixer-cover="${escAttr(audioCover)}"` : ''} style="width:100%;"></audio>
            ${downloadBtnHTML({ ...pubMeta, title: audioTitle }, 'Descargar MP3')}
            ${publishBtnHTML(pubMeta)}
            <small class="player-foot">// ${text.length} caracteres · ~$${est} · model_id ${shownModel} · vía worker</small>
          </div>`);
      } catch (e) {
        stopElevenProg(false);
        showPlayer(`<div class="player-card"><div class="player-head">▶ AUDIO · ERROR</div><pre class="player-body">${String(e).replace(/</g,'&lt;')}</pre></div>`);
      }
      return;
    }

    if (motor === 'openai-tts-hd') {
      showPlayer('<p class="player-msg">⚠ OpenAI TTS HD requiere backend (no permite CORS desde navegador). Usa ElevenLabs o el motor gratuito.</p>');
      return;
    }

    // Default: web-speech (gratis). speechSynthesis NO genera fichero, así que
    // para poder GUARDAR en Stock generamos un MP3 real con la TTS libre del
    // worker (Google TTS). Si esa falla, caemos al speak local (sin fichero).
    const lang = (LANG_MAP[s.idioma] || 'es-ES').slice(0, 2);
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ ${providerCopy('MEGAFONÍA · Google TTS gratuito', 'ANNOUNCEMENT · Free Google TTS')} · ${lang}</div>
        ${progressHtml(providerCopy('Generando MP3 con Google TTS...', 'Generating MP3 with Google TTS...'), 'gtts', 8000)}
      </div>`);
    const stopGtts = startProgress('gtts');
    try {
      const r = await paidFetch(ELEVEN_WORKER_URL + '/tts/free', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, lang }),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      stopGtts(true);
      const audioTitle = deriveAssetTitle('audio', loadStore());
      const audioCover = pollinationsCoverFor('audio', loadStore());
      const pubMeta = { type: 'locucion', motor: 'web-speech-free', prompt: text, costEst: 'gratis', url, mime: 'audio/mpeg', thumbnail: audioCover || null };
      showPlayer(`
        <div class="player-card">
          <div class="player-head">▶ ${providerCopy('MEGAFONÍA · Google TTS gratuito', 'ANNOUNCEMENT · Free Google TTS')} · ${lang}</div>
          <pre class="player-body">"${text.replace(/</g,'&lt;')}"</pre>
          <audio controls autoplay src="${url}" data-pixer-title="${escAttr(audioTitle)}" style="width:100%;"></audio>
          ${downloadBtnHTML({ ...pubMeta, title: audioTitle }, 'Descargar MP3')}
          ${publishBtnHTML(pubMeta)}
          <small class="player-foot">// ${providerCopy('Google TTS · MP3 · se puede guardar en Stock', 'Google TTS · MP3 · can be saved to Stock')}</small>
        </div>`);
      return;
    } catch (e) {
      stopGtts(false);
      // Respaldo: speechSynthesis local (suena pero NO genera fichero).
      if (!('speechSynthesis' in window)) {
        showPlayer('<p class="player-msg">⚠ No se pudo generar la megafonía gratis (' + String(e).slice(0,60) + ') y tu navegador no soporta speechSynthesis.</p>');
        return;
      }
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = LANG_MAP[s.idioma] || 'es-ES';
      u.rate = 1.0; u.pitch = 1.0; u.volume = 1.0;
      const voices = speechSynthesis.getVoices();
      const v = voices.find(v => v.lang === u.lang) || voices.find(v => v.lang.startsWith(u.lang.split('-')[0]));
      if (v) u.voice = v;
      showPlayer(`
        <div class="player-card">
          <div class="player-head">▶ ${providerCopy('MEGAFONÍA · respaldo Web Speech local', 'ANNOUNCEMENT · local Web Speech fallback')} · ${u.lang}${v ? ' · ' + v.name : ''}</div>
          <pre class="player-body">"${text.replace(/</g,'&lt;')}"</pre>
          <small class="player-foot">⚠ ${providerCopy('Google TTS no disponible — reproducción Web Speech local, sin fichero para guardar en Stock.', 'Google TTS unavailable — local Web Speech playback, without a file to save to Stock.')}</small>
        </div>`);
      speechSynthesis.speak(u);
      return;
    }
  }

  let _musicCtx = null, _musicNodes = [];
  function stopMusic() {
    _musicNodes.forEach(n => { try { n.stop(); } catch {} try { n.disconnect(); } catch {} });
    _musicNodes = [];
  }
  // suno-local: localhost cuando la pagina sirve por http://, o Funnel publica
  // (https://macmini.tail48b61c.ts.net/suno) cuando vivimos en GitHub Pages — el
  // navegador bloquea fetch http://localhost desde paginas https:// por mixed-content.
  const SUNO_LOCAL_URL = (location.protocol === 'http:'
      || location.hostname === 'localhost'
      || location.hostname === '127.0.0.1')
    ? 'http://127.0.0.1:3777'
    : 'https://macmini.tail48b61c.ts.net/suno';

  async function sunoLocalAlive() {
    try {
      const r = await fetch(SUNO_LOCAL_URL + '/healthz', { method: 'GET' });
      if (!r.ok) return { ok: false, error: 'http ' + r.status };
      return await r.json();
    } catch (e) {
      return { ok: false, error: 'unreachable: arranca el motor de música en el Mac Mini' };
    }
  }

  function updateMusicStage(stage) {
    const order = ['brief', 'engine', 'produce', 'review', 'publish'];
    const idx = Math.max(0, order.indexOf(stage));
    document.querySelectorAll('#musicFlow .music-flow-step').forEach(el => {
      const n = order.indexOf(el.dataset.stage);
      el.classList.toggle('is-active', n === idx);
      el.classList.toggle('is-done', n >= 0 && n < idx);
    });
  }

  async function refreshMusicHealth(showOkToast) {
    const panel = document.getElementById('musicHealth');
    const state = document.getElementById('musicHealthState');
    const credits = document.getElementById('musicHealthCredits');
    if (!panel || !state || !credits) return null;
    panel.classList.remove('is-ok', 'is-warn', 'is-checking');
    panel.classList.add('is-checking');
    state.textContent = 'Comprobando...';
    credits.textContent = '--';
    const health = await sunoLocalAlive();
    panel.classList.remove('is-checking');
    if (health && (health.ok === true || health.sleeping === true)) {
      panel.classList.add(health.sleeping ? 'is-warn' : 'is-ok');
      state.textContent = health.sleeping ? 'Dormido (ok)' : 'Conectado';
      const left = health.total_credits_left ?? health.credits_left ?? health.monthly_limit ?? (health.sleeping ? '—' : '--');
      credits.textContent = String(left);
      if (showOkToast) showToast(health.sleeping ? 'Motor vivo · dormido hasta Create' : 'Motor de música conectado');
    } else {
      panel.classList.add('is-warn');
      state.textContent = 'No responde';
      credits.textContent = 'offline';
    }
    return health;
  }

  // Marco cuadrático (quad-ui): cableado GENÉRICO para cualquier página de medios.
  // - Toggles left/right/bottom: despliegan/colapsan su panel y marcan el estado en
  //   body.quad-<lado>-open. Solo es un marcador: el panel se superpone y el
  //   contenido no se mueve (docs/shell-cuadratico.md).
  // - data-quad-click="idBoton": el botón del marco dispara el clic de un control
  //   REAL de la página (Generar/Enviar/Publicar), sin duplicar lógica.
  // - data-quad-scroll="#sección": lleva suave a un hito del flujo (pasos 01–05).
  function bindQuadChrome() {
    if (!document.body.classList.contains('quad-ui')) return;
    document.querySelectorAll('[data-quad-toggle]').forEach(btn => {
      const name = btn.dataset.quadToggle;
      const panel = document.querySelector(`.quad-${name}`);
      if (!panel) return;
      const bodyClass = `quad-${name}-open`;
      const sync = () => {
        const open = !panel.classList.contains('is-collapsed');
        document.body.classList.toggle(bodyClass, open);
        btn.classList.toggle('is-active', open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      };
      btn.addEventListener('click', () => { panel.classList.toggle('is-collapsed'); sync(); });
      sync();
    });
    document.querySelectorAll('[data-quad-click]').forEach(btn => {
      btn.addEventListener('click', () => document.getElementById(btn.dataset.quadClick)?.click());
    });
    document.querySelectorAll('[data-quad-scroll]').forEach(btn => {
      btn.addEventListener('click', e => {
        const el = document.querySelector(btn.dataset.quadScroll);
        if (!el) return;
        e.preventDefault();
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.querySelectorAll('.quad-left a.is-step-active').forEach(a => a.classList.remove('is-step-active'));
        btn.classList.add('is-step-active');
      });
    });
  }

  function bindMusicProductionUX() {
    if (document.body.dataset.page !== 'musica') return;
    updateMusicStage('brief');
    document.getElementById('refreshMusicHealth')?.addEventListener('click', () => refreshMusicHealth(true));
    const target = document.getElementById('xpacio-target');
    const listen = document.getElementById('listenXpacio');
    function syncListenHref() {
      if (!target || !listen) return;
      const [, href] = String(target.value || '').split('|');
      if (href) listen.href = href;
    }
    target?.addEventListener('change', () => {
      const s = loadStore();
      setNested(s, 'musica.xpacioTarget', target.value);
      saveStore(s);
      syncListenHref();
      document.querySelectorAll('[data-xpacio-target]').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.xpacioTarget === target.value);
      });
    });
    syncListenHref();
    document.querySelectorAll('[data-xpacio-target]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.xpacioTarget === (target?.value || ''));
      btn.addEventListener('click', () => {
        if (!target) return;
        target.value = btn.dataset.xpacioTarget || target.value;
        target.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });
    document.querySelectorAll('[data-quad-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.quadAction;
        if (act === 'create') document.getElementById('playOutput')?.click();
        if (act === 'send') document.getElementById('sendToAdmiraXP')?.click();
        if (act === 'listen') document.getElementById('listenXpacio')?.click();
      });
    });
    // Los toggles del marco cuadrático los cablea bindQuadChrome() (genérico para
    // todas las páginas con quad-ui); aquí solo queda lo específico de Música.
    const form = document.getElementById('briefForm');
    form?.addEventListener('input', e => {
      if (e.target && e.target.name && e.target.name.startsWith('musica.')) updateMusicStage('brief');
    });
    document.addEventListener('click', e => {
      const feedBtn = e.target.closest('[data-act="feed-latest"]');
      if (!feedBtn) return;
      const card = feedBtn.closest('.music-result-item');
      document.querySelectorAll('.music-result-item.is-selected').forEach(el => el.classList.remove('is-selected'));
      if (card) card.classList.add('is-selected');
      updateMusicStage('publish');
      document.getElementById('sendToAdmiraXP')?.click();
    });
    refreshMusicHealth(false);
  }

  // Portada (#m-cover, a la derecha de la Letra). Por defecto una imagen Matrix
  // aleatoria; cuando Suno termina, su carátula la sustituye.
  // Pool de imágenes Matrix (digital rain) fiables de Wikimedia Commons.
  const MATRIX_COVERS = [
    'https://upload.wikimedia.org/wikipedia/commons/c/c3/Digital_rain_animation_medium_letters_2_clear.gif',
    'https://upload.wikimedia.org/wikipedia/commons/0/0a/Digital_rain_animation_medium_letters_clear.gif',
  ];
  function randomMatrixCover() { return MATRIX_COVERS[Math.floor(Math.random() * MATRIX_COVERS.length)]; }
  function setCoverCaption(txt) { const f = document.getElementById('m-cover'); const c = f && f.querySelector('figcaption'); if (c) c.textContent = txt; }
  function setDefaultMatrixCover() {
    const fig = document.getElementById('m-cover'); if (!fig) return;
    const img = fig.querySelector('img'); if (!img) return;
    // si la elegida fallara, prueba la otra del pool
    img.onerror = () => { img.onerror = null; img.src = MATRIX_COVERS[0]; };
    img.src = randomMatrixCover();
    fig.hidden = false; setCoverCaption('Portada · Matrix');
  }
  function setMusicCover(url) {
    const fig = document.getElementById('m-cover'); if (!fig) return;
    const img = fig.querySelector('img');
    if (url && img) { img.onerror = null; img.src = url; fig.hidden = false; setCoverCaption('Portada'); }
    else setDefaultMatrixCover();   // sin carátula real → vuelve al Matrix por defecto
  }

  // ── Cápsula Suno: cola y ejecución con crédito; dry-run solo si se solicita ──
  const SUNO_JOBS_KEY = 'pixer_suno_jobs_v1';
  function loadSunoJobs() {
    try { return JSON.parse(localStorage.getItem(SUNO_JOBS_KEY) || '[]'); }
    catch { return []; }
  }
  function saveSunoJobs(list) {
    try { localStorage.setItem(SUNO_JOBS_KEY, JSON.stringify(list.slice(0, 40))); }
    catch {}
  }
  function readSunoCapsulaForm() {
    const root = document.getElementById('sunoCapsula');
    if (!root) return null;
    const kind = root.querySelector('.suno-tab.is-on')?.dataset.kind || 'songs';
    const mode = root.querySelector('.suno-pill.is-on')?.dataset.mode || 'simple';
    const version = root.querySelector('#sunoVersion')?.value || 'v6';
    const prompt = (root.querySelector('#sunoPrompt')?.value || '').trim();
    const title = (root.querySelector('#sunoTitle')?.value || '').trim();
    const languages = Array.from(root.querySelectorAll('.suno-lang.is-on'))
      .map(b => (b.dataset.lang || '').toUpperCase())
      .filter(l => l === 'ESP' || l === 'ENG');
    return {
      kind, mode, version, prompt, title,
      languages: languages.length ? languages : ['ESP'],
      audio: !!root.querySelector('[data-attach="audio"].is-on'),
      voice: !!root.querySelector('[data-attach="voice"].is-on'),
      image: !!root.querySelector('[data-attach="image"].is-on'),
      execute: true, // Carlos: create for real from studio panel
    };
  }
  function syncSunoCapsulaPanel() {
    // Solo Música: antes renombraba #playOutput a «CREAR MÚSICA» en Imágenes/Vídeo/Megafonía.
    if (!document.body || document.body.dataset.page !== 'musica') return;
    const s = loadStore().musica || {};
    const on = s.motor === 'suno-web';
    const panel = document.getElementById('sunoCapsula');
    const classic = document.getElementById('musicaClassicFields');
    if (panel) panel.hidden = !on;
    if (classic) classic.hidden = on;
    const play = document.getElementById('playOutput');
    if (play) {
      const lab = play.querySelector('.play-label');
      if (lab) lab.textContent = on ? '♪ CREATE · cola Suno' : '🎵 CREAR MÚSICA';
    }
  }
  function bindSunoCapsula() {
    const root = document.getElementById('sunoCapsula');
    if (!root || root.dataset.bound === '1') return;
    root.dataset.bound = '1';
    root.querySelectorAll('.suno-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        root.querySelectorAll('.suno-tab').forEach(b => b.classList.toggle('is-on', b === btn));
        const s = loadStore(); setNested(s, 'musica.suno.kind', btn.dataset.kind); saveStore(s);
      });
    });
    root.querySelectorAll('.suno-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        root.querySelectorAll('.suno-pill').forEach(b => b.classList.toggle('is-on', b === btn));
        const s = loadStore(); setNested(s, 'musica.suno.mode', btn.dataset.mode); saveStore(s);
      });
    });
    root.querySelectorAll('.suno-attach button').forEach(btn => {
      btn.addEventListener('click', () => { btn.classList.toggle('is-on'); });
    });
    root.querySelectorAll('.suno-lang').forEach(btn => {
      btn.addEventListener('click', () => {
        btn.classList.toggle('is-on');
        btn.setAttribute('aria-pressed', btn.classList.contains('is-on') ? 'true' : 'false');
        // Al menos un idioma siempre activo
        if (!root.querySelector('.suno-lang.is-on')) {
          btn.classList.add('is-on');
          btn.setAttribute('aria-pressed', 'true');
        }
        const langs = Array.from(root.querySelectorAll('.suno-lang.is-on')).map(b => b.dataset.lang);
        const s = loadStore(); setNested(s, 'musica.suno.languages', langs); saveStore(s);
      });
    });
    root.querySelector('#sunoVersion')?.addEventListener('change', (e) => {
      const s = loadStore(); setNested(s, 'musica.suno.version', e.target.value); saveStore(s);
    });
    root.querySelector('#sunoPrompt')?.addEventListener('input', (e) => {
      const s = loadStore(); setNested(s, 'musica.suno.prompt', e.target.value); saveStore(s);
    });
    root.querySelector('#sunoCreate')?.addEventListener('click', () => playSunoWebCapsula());
    const saved = (loadStore().musica || {}).suno || {};
    if (saved.kind) root.querySelectorAll('.suno-tab').forEach(b => b.classList.toggle('is-on', b.dataset.kind === saved.kind));
    if (saved.mode) root.querySelectorAll('.suno-pill').forEach(b => b.classList.toggle('is-on', b.dataset.mode === saved.mode));
    if (saved.version && root.querySelector('#sunoVersion')) root.querySelector('#sunoVersion').value = saved.version;
    if (saved.prompt && root.querySelector('#sunoPrompt')) root.querySelector('#sunoPrompt').value = saved.prompt;
    if (Array.isArray(saved.languages) && saved.languages.length) {
      root.querySelectorAll('.suno-lang').forEach(b => {
        const on = saved.languages.includes(b.dataset.lang);
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    syncSunoCapsulaPanel();
  }

  async function waitSunoPending(pendingId, onTick) {
    for (let i = 0; i < 90; i++) {
      await new Promise(r => setTimeout(r, 2000));
      if (onTick) onTick(i + 1);
      const pr = await fetch(`${SUNO_LOCAL_URL}/status?pending=${encodeURIComponent(pendingId)}`);
      const pj = await pr.json().catch(() => ({}));
      if (pj.status === 'error') throw new Error(pj.error || 'pending generate error');
      const ids = pj.ids || [];
      if (ids.length) return { ids, clips: pj.clips || [] };
    }
    throw new Error('timeout esperando pending generate');
  }

  function sunoLangPromptPrefix(languages) {
    const langs = (languages || []).map(l => String(l).toUpperCase());
    const hasEs = langs.includes('ESP');
    const hasEn = langs.includes('ENG');
    if (hasEs && hasEn) {
      return 'Bilingual Spanish and English (ESP+ENG) lyrics and vocals. Mix both languages naturally in the song. ';
    }
    if (hasEn) return 'English language lyrics and vocals (ENG). ';
    return 'Spanish language lyrics and vocals (ESP). ';
  }
  function sunoVersionToModel(version) {
    const v = String(version || 'v6').toLowerCase();
    if (v === 'v4.5' || v === 'v4') return 'chirp-v4-5';
    if (v === 'v5') return 'chirp-v5';
    return 'chirp-v5-5'; // v6 default
  }
  async function playSunoWebCapsula() {
    const form = readSunoCapsulaForm();
    if (!form) {
      showPlayer('<div class="player-card"><div class="player-head">▶ SUNO · falta panel</div><pre class="player-body">No está #sunoCapsula en musica.html</pre></div>');
      return;
    }
    if (!form.prompt) {
      showToast('Escribe un prompt Suno');
      document.getElementById('sunoPrompt')?.focus();
      return;
    }
    if (!(form.languages && form.languages.length)) {
      showToast('Elige al menos un idioma (ESP y/o ENG)');
      return;
    }
    updateMusicStage('generate');
    const langLabel = form.languages.join('+');
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ SUNO · execute · ${langLabel}</div>
        ${progressHtml('Encolando cápsula y generando…', 'sunoWeb', 120000)}
        <pre class="player-body">${String(form.prompt).replace(/</g,'&lt;').slice(0,400)}</pre>
      </div>`);
    const stop = startProgress('sunoWeb');
    let jobId = null;
    try {
      const r = await fetch('/api/suno-queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.ok) {
        stop(false);
        showPlayer(`<div class="player-card"><div class="player-head">▶ SUNO · ERROR ${r.status}</div><pre class="player-body">${JSON.stringify(data).replace(/</g,'&lt;').slice(0,600)}</pre></div>`);
        return;
      }
      jobId = data.jobId;
      const jobs = loadSunoJobs();
      jobs.unshift({ ...data, savedAt: Date.now() });
      saveSunoJobs(jobs);
      const jobEl = document.getElementById('sunoJobStatus');
      if (jobEl) {
        jobEl.innerHTML = `Job <code>${data.jobId}</code> · <strong>${data.status}</strong> · langs=${langLabel} · execute=${data.execute}`;
      }
      if (!data.execute) {
        stop(true);
        showPlayer(`<div class="player-card"><div class="player-head">▶ SUNO · dry-run · ${data.jobId}</div><pre class="player-body">${JSON.stringify(data,null,2).replace(/</g,'&lt;').slice(0,800)}</pre></div>`);
        showToast('Suno · job dry-run');
        return;
      }

      // Execute via suno-local (Mac Mini). Sin password PRO: studio ya autenticado con Google.
      const alive = await sunoLocalAlive();
      // sleeping:true = proxy vivo, Chrome dormido → /generate lo despierta
      if (!(alive && (alive.ok === true || alive.sleeping === true))) {
        stop(false);
        showPlayer(`<div class="player-card"><div class="player-head">▶ SUNO · suno-local offline</div><pre class="player-body">Job ${jobId}. Arranca el motor en el Mac Mini.\n${JSON.stringify(alive).replace(/</g,'&lt;')}</pre></div>`);
        return;
      }
      const fullPrompt = (sunoLangPromptPrefix(form.languages) + form.prompt).slice(0, 1500);
      const model = sunoVersionToModel(form.version);
      const titleHint = (form.title || '').slice(0, 80);
      showPlayer(`
        <div class="player-card">
          <div class="player-head">▶ SUNO · generando · ${jobId}</div>
          ${progressHtml('Create en Suno (UI) · ' + langLabel + ' · ' + model, 'sunoWeb', 180000)}
          <pre class="player-body">${fullPrompt.replace(/</g,'&lt;').slice(0,500)}</pre>
        </div>`);
      const gr = await fetch(SUNO_LOCAL_URL + '/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: fullPrompt,
          lyrics: '',
          title: titleHint,
          instrumental: false,
          model,
        }),
      });
            const gdata = await gr.json().catch(() => ({}));
      if (!gr.ok) {
        stop(false);
        showPlayer(`<div class="player-card"><div class="player-head">▶ SUNO · generate ERROR ${gr.status}</div><pre class="player-body">job ${jobId}\n${JSON.stringify(gdata).replace(/</g,'&lt;').slice(0,700)}</pre></div>`);
        return;
      }
      let clipIds = (gdata.ids || (gdata.clips || []).map(c => c.id)).filter(Boolean);
      if (!clipIds.length && gdata.pendingId) {
        const waited = await waitSunoPending(gdata.pendingId, (n) => {
          const jobEl2 = document.getElementById('sunoJobStatus');
          if (jobEl2) jobEl2.innerHTML = `Job <code>${jobId}</code> · pending ${gdata.pendingId} · ${n}`;
        });
        clipIds = waited.ids;
      }
      if (!clipIds.length) {
        stop(false);
        showPlayer(`<div class="player-card"><div class="player-head">▶ SUNO · generate sin clips</div><pre class="player-body">job ${jobId}\n${JSON.stringify(gdata).replace(/</g,'&lt;').slice(0,700)}</pre></div>`);
        return;
      }
      // Poll status until complete (reuse pattern from playSunoLocal lightly)
      let clips = [];
      for (let i = 0; i < 60; i++) {
        await new Promise(r => setTimeout(r, 5000));
        const pollR = await fetch(`${SUNO_LOCAL_URL}/status?ids=${clipIds.join(',')}`);
        const poll = await pollR.json().catch(() => []);
        clips = Array.isArray(poll) ? poll : (poll.clips || []);
        const done = clips.filter(c => c && (c.status === 'complete' || c.audio_url));
        if (done.length >= Math.min(1, clipIds.length)) break;
        const jobEl2 = document.getElementById('sunoJobStatus');
        if (jobEl2) jobEl2.innerHTML = `Job <code>${jobId}</code> · poll ${i + 1}/60 · clips=${clips.length}`;
      }
      stop(true);
      const first = clips.find(c => c && c.audio_url) || clips[0] || {};
      if (first.audio_url) {
        try { setMusicCover(first.image_url || first.image_large_url || ''); } catch {}
        const cards = await musicCardSupport();
        const cardItem = {id:first.id || clipIds[0], type:'music', motor:'suno-web', title:first.title || titleHint || 'Admira Studio Music', url:first.audio_url, audioUrl:first.audio_url, mime:'audio/mpeg', thumbnail:first.image_large_url || first.image_url || '', duration:first.metadata?.duration, clipId:first.id || clipIds[0], tags:['pixeria-music'], prompt:fullPrompt.slice(0,200)};
        musicCardItems.set(cardItem.id,cardItem);
        showPlayer(`
          <div class="player-card">
            <div class="player-head">▶ SUNO · listo · ${jobId}</div>
            ${cards.cardHtml(cardItem,{lang:document.documentElement.lang==='en'?'en':'es'})}
            ${publishBtnHTML(cardItem)}
            <pre class="player-body">langs: ${langLabel}
clips: ${clipIds.join(', ')}
title: ${(first.title || titleHint || '').replace(/</g,'&lt;')}</pre>
            <small class="player-foot">// suno-web · execute · suno-local · destino Stock</small>
          </div>`);
      } else {
        showPlayer(`<div class="player-card"><div class="player-head">▶ SUNO · pendiente · ${jobId}</div><pre class="player-body">ids: ${clipIds.join(', ')}\\nAún sin audio_url. Reintenta poll.</pre></div>`);
      }
      updateMusicStage('review');
      showToast('Suno · ' + jobId);
    } catch (e) {
      stop(false);
      showPlayer(`<div class="player-card"><div class="player-head">▶ SUNO · ERROR</div><pre class="player-body">${String(e)}</pre></div>`);
    }
  }

  const musicCardItems = new Map();
  let musicCardModule;
  async function musicCardSupport() {
    if (!musicCardModule) musicCardModule = import('/assets/music/cards.mjs?v=14.10.2026.r22.1928').then(m => {
      m.bindMusicCards(document.getElementById('player') || document.body, id => musicCardItems.get(id));
      return m;
    });
    return musicCardModule;
  }

  async function playSunoLocal(s, model) {
    setMusicCover('');  // limpia la portada anterior al empezar
    updateMusicStage('produce');
    // El campo "Styles" (s.uso) va a la caja Styles de Suno. La Letra va a Lyrics.
    // "Versiones a entregar" define tipo (canción/loop/stinger) + pista de duración.
    const lyrics = (s.letra || '').trim();
    const ver = (s.versiones || '').trim();
    // Si hay letra escrita, es una CANCIÓN (nunca instrumental), aunque la versión
    // elegida diga "loop/instrumental" → evita el conflicto letra+instrumental.
    const isInstrumental = !lyrics && (/loop|stinger|instrumental|bed/i.test(ver) || !/canci/i.test(ver));
    let durHint = '';
    const mMin = ver.match(/(\d+)\s*min/i), mSec = ver.match(/(\d+)\s*s\b/i);
    if (mMin) durHint = `duración aproximada ${mMin[1]} min`;
    else if (mSec) durHint = `duración aproximada ${mSec[1]} segundos`;
    // Estilo = preset (s.style, def. blues). La voz/cantante (s.singer) se
    // antepone para que Suno la cante como toca. El título lo fija s.titulo.
    const voice = (s.singer || '').trim();
    const styleText = (s.style || '').trim() || 'blues';
    const prompt = [voice, styleText, durHint].filter(Boolean).join(', ');
    const titleHint = (s.titulo || s.cliente || styleText || '').slice(0, 60);

    const health = await refreshMusicHealth(false) || await sunoLocalAlive();
    // sleeping:true / ready:false = proxy vivo (Chrome se despierta en /generate)
    if (!(health && (health.ok === true || health.sleeping === true))) {
      updateMusicStage('engine');
      showPlayer(`<div class="player-card"><div class="player-head">▶ MÚSICA · Suno · el motor no responde</div><pre class="player-body">${(health && health.error) || JSON.stringify(health)}</pre></div>`);
      return;
    }
    // Sin password PRO / confirm: admira.studio ya autenticado con Google (miembros Admira).

    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ MÚSICA · Suno · ${prompt.slice(0,60)}</div>
        ${progressHtml('Enviando prompt al motor de música...', 'suno', 60000)}
      </div>`);
    const stop = startProgress('suno');
    try {
      const r = await fetch(SUNO_LOCAL_URL + '/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, lyrics, title: titleHint, instrumental: isInstrumental, model }),
      });
      if (!r.ok) {
        stop(false);
        const err = await r.text();
        showPlayer(`<div class="player-card"><div class="player-head">▶ MÚSICA · Suno · ERROR ${r.status}</div><pre class="player-body">${err.slice(0,500)}</pre></div>`);
        return;
      }
      const data = await r.json();
      let clipIds = (data.ids || (data.clips || []).map(c => c.id)).filter(Boolean);
      if (!clipIds.length && data.pendingId) {
        setProgressLabel('suno', `En cola · ${data.pendingId}`);
        const waited = await waitSunoPending(data.pendingId, (n) => setProgressLabel('suno', `Generando en Mac Mini · ${n}`));
        clipIds = waited.ids;
      }
      if (!clipIds.length) {
        stop(false);
        showPlayer(`<div class="player-card"><div class="player-head">▶ MÚSICA · Suno · sin clips</div><pre class="player-body">${JSON.stringify(data).slice(0,400)}</pre></div>`);
        return;
      }
      setProgressLabel('suno', `Generando · clips ${clipIds.map(id=>id.slice(0,6)).join(', ')}`);
      // Polling
      let attempt = 0;
      while (true) {
        await new Promise(r => setTimeout(r, 5000));
        attempt++;
        const pollR = await fetch(`${SUNO_LOCAL_URL}/status?ids=${clipIds.join(',')}`);
        const clips = await pollR.json();
        const ready = clips.filter(c => (c.audio_url || c.video_url) && (c.status === 'streaming' || c.status === 'complete'));
        setProgressLabel('suno', `Suno · intento ${attempt} · ${ready.length}/${clips.length} listos`);
        if (ready.length >= 1) {
          stop(true);
          updateMusicStage('review');
          // Portada que devuelve Suno → a la derecha de la Letra cuando termina.
          setMusicCover(ready.map(c => c.image_large_url || c.image_url).find(Boolean) || '');
          const briefTitle = deriveAssetTitle('musica', loadStore());
          const modelLabel = model.replace('chirp-', '');
          const cards = await musicCardSupport();
          showPlayer(`
            <div class="player-card music-result-card">
              <div class="player-head music-result-head">
                <span>▶ HILO MUSICAL · Suno</span>
                <span>${ready.length}/${clips.length} versiones listas</span>
              </div>
              <div class="music-result-grid">
              ${ready.map((c, i) => {
                const cTitle = (c.title && c.title.trim()) || briefTitle || `Admira Studio Music ${i + 1}`;
                const cover = c.image_large_url || c.image_url || '';
                const dur = (c.metadata && (c.metadata.duration_formatted || c.metadata.duration)) || '';
                const pickedUrl = c.video_url || c.audio_url;
                const pickedMime = c.video_url ? 'video/mp4' : 'audio/mpeg';
                const pubMeta = {
                  type: 'music',
                  motor: `suno-local-${model.replace('chirp-v','v')}`,
                  prompt: `${cTitle} · ${prompt}`.slice(0,200),
                  title: cTitle,
                  comment: `Hilo musical Admira TV · ${ver || 'pieza musical'} · ${voice || 'voz no especificada'}`,
                  tags: ['admira-tv', 'hilo-musical', 'pixeria-music'],
                  costEst: '~10 cred',
                  url: pickedUrl,
                  mime: pickedMime,
                  thumbnail: cover || null,
                  clipId: c.id,
                  quality: 'best',
                };
                const cardItem = {...pubMeta, id:c.id, duration:c.metadata?.duration || dur, audioUrl:c.audio_url || ''};
                musicCardItems.set(cardItem.id, cardItem);
                const media = cards.cardHtml(cardItem,{lang:document.documentElement.lang==='en'?'en':'es'});
                return `
                <article class="music-result-item">
                  <header>
                    <span class="music-result-index">Versión ${i + 1}</span>
                    <strong>${escAttr(cTitle)}</strong>
                    ${dur ? `<small>${escAttr(String(dur))}</small>` : ''}
                  </header>
                  <div class="music-result-media">${media}</div>
                  <div class="music-result-actions">
                    ${publishBtnHTML(pubMeta)}
                    ${downloadBtnHTML({ ...pubMeta, url: pickedUrl }, 'Descargar')}
                    <button type="button" class="btn" data-act="feed-latest" title="Usa esta versión para enviarla al Xpacio elegido">🎧 Preparar escucha</button>
                  </div>
                </article>`;
              }).join('')}
              </div>
              ${lyrics ? `<details open class="music-result-lyrics"><summary>Letra de producción</summary><pre class="brief">${escAttr(lyrics)}</pre></details>` : ''}
              <small class="player-foot">// Suno · model_id ${model} · ${providerCopy('revisa una versión antes de publicar en Stock', 'review a version before saving to Stock')}</small>
            </div>`);
          return;
        }
        if (attempt > 60) { // 5 min cap
          stop(false);
          updateMusicStage('engine');
          showPlayer(`<div class="player-card"><div class="player-head">▶ MÚSICA · Suno · TIMEOUT</div><pre class="player-body">clips: ${clipIds.join(', ')}</pre></div>`);
          return;
        }
      }
    } catch (e) {
      stop(false);
      updateMusicStage('engine');
      showPlayer(`<div class="player-card"><div class="player-head">▶ MÚSICA · Suno · ERROR</div><pre class="player-body">${String(e)}</pre></div>`);
    }
  }

  // Traducciones ES→EN para Lyria (que solo acepta inglés)
  const EMO_EN = { Calma:'calm', Tension:'tense', Descubrimiento:'discovery', Celebracion:'celebratory', Marca:'brand identity', Transicion:'transition' };
  const CAPA_EN = { Base:'bass', Percusion:'percussion', Melodia:'melody', Stinger:'stinger', Pad:'pad', Bed:'bed' };

  // Categorías de tempo abstractas (Lyria rechaza bpm exactos por recitation checks)
  function tempoLabel(bpm) {
    const n = parseInt(bpm, 10);
    if (!n) return 'medium tempo';
    if (n < 70) return 'slow tempo';
    if (n < 100) return 'relaxed tempo';
    if (n < 130) return 'moderate tempo';
    return 'energetic tempo';
  }

  async function playLyria3(s) {
    const moods = (Array.isArray(s.emocion) ? s.emocion.map(e => EMO_EN[e] || e.toLowerCase()) : []);
    const layers = (Array.isArray(s.capas) ? s.capas.map(c => CAPA_EN[c] || c.toLowerCase()) : []);
    const voice = (s.singer || '').trim();
    const styleText = (s.style || '').trim();
    const styleParts = [
      styleText || 'electronic music with vocals',
      voice,
      tempoLabel(s.bpm),
      ...moods,
      layers.length ? `featuring ${layers.join(' and ')}` : '',
    ].filter(Boolean);
    const prompt = styleParts.join(', ');
    const lyrics = (s.letra || '').trim();
    const model = 'lyria-3-pro-preview';
    const label = 'Lyria 3 Pro';

    if (!lyrics) {
      const ok = confirm(providerCopy(`No has generado letra todavía. ${label} CON letra suena cantando; sin letra cantará improvisando.\n\n¿Continuar igual?`, `You have not generated lyrics yet. ${label} sings supplied lyrics; without lyrics it will improvise.\n\nContinue?`));
      if (!ok) return;
    }
    if (!(await confirmPro(label + ' (Google)', `paid tier Gemini · vía worker pixer-eleven`))) return;

    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ MÚSICA · ${label} (Google) · ${prompt.slice(0, 60)}</div>
        ${progressHtml('Generando música con voz...', 'lyria3', 60000)}
      </div>`);
    const stop = startProgress('lyria3');
    try {
      const r = await paidFetch(ELEVEN_WORKER_URL + '/lyria3/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, lyrics, model }),
      });
      if (!r.ok) {
        stop(false);
        const err = await r.text();
        showPlayer(`<div class="player-card"><div class="player-head">▶ MÚSICA · ${label} · ERROR ${r.status}</div><pre class="player-body">${err.replace(/</g,'&lt;').slice(0,500)}</pre></div>`);
        return;
      }
      const data = await r.json();
      const b64 = data?.audio;
      if (!b64) {
        stop(false);
        showPlayer(`<div class="player-card"><div class="player-head">▶ MÚSICA · ${label} · sin audio</div><pre class="player-body">${JSON.stringify(data).slice(0,400)}</pre></div>`);
        return;
      }
      // base64 → Blob MP3
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/mpeg' });
      const url = URL.createObjectURL(blob);
      stop(true);
      const captionText = (data.text || '').replace(/</g,'&lt;');
      const l3Title = deriveAssetTitle('musica', loadStore());
      const l3Cover = pollinationsCoverFor('musica', loadStore());
      const pubMeta = { type: 'music', motor: model, prompt: `${l3Title} · ${prompt}`.slice(0,200), costEst: 'paid Gemini', url, mime: data.mimeType || 'audio/mpeg', thumbnail: l3Cover || null };
      showPlayer(`
        <div class="player-card">
          <div class="player-head">▶ MÚSICA · ${label} (Google) · MP3 ${(bytes.length / 1024 / 1024).toFixed(1)} MB</div>
          ${l3Cover ? `<img src="${escAttr(l3Cover)}" style="width:100%;max-height:240px;object-fit:cover;border:1px solid var(--matrix);box-shadow:0 0 12px rgba(0,255,65,.3);">` : ''}
          <audio controls autoplay src="${url}" data-pixer-title="${escAttr(l3Title)}"${l3Cover ? ` data-pixer-cover="${escAttr(l3Cover)}"` : ''} style="width:100%;"></audio>
          ${captionText ? `<pre class="player-body">${captionText}</pre>` : ''}
          <a class="btn" download="lyria3-${Date.now()}.mp3" href="${url}">⬇ Descargar MP3</a>
          ${publishBtnHTML(pubMeta)}
          <small class="player-foot">// Vertex Gemini · ${model} · ${bytes.length} bytes</small>
        </div>`);
    } catch (e) {
      stop(false);
      showPlayer(`<div class="player-card"><div class="player-head">▶ MÚSICA · ${label} · ERROR</div><pre class="player-body">${String(e)}</pre></div>`);
    }
  }

  function playMusica() {
    const s = loadStore().musica || {};
    const motor = s.motor || 'pixer-loop';
    // IDs históricos conservados: Good → Suno v4.5; Better → Suno v5; Best → Suno v5.5.
    if (motor === 'pixer-loop')           return playSunoLocal(s, 'chirp-v4-5');
    if (motor === 'lyria-3-pro-preview')  return playSunoLocal(s, 'chirp-v5');
    if (motor === 'suno-local-v5')        return playSunoLocal(s, 'chirp-v5-5');
    if (motor === 'suno-local-v45')       return playSunoLocal(s, 'chirp-v4-5');
    if (motor === 'suno-web')             return playSunoWebCapsula();
    // default: Pixer Loop (Web Audio)
    const bpm = parseInt(s.bpm, 10) || 92;
    stopMusic();
    if (!window.AudioContext && !window.webkitAudioContext) {
      showPlayer('<p class="player-msg">⚠ AudioContext no disponible.</p>');
      return;
    }
    if (!_musicCtx) _musicCtx = new (window.AudioContext || window.webkitAudioContext)();
    const ctx = _musicCtx;
    const now = ctx.currentTime;
    // Cmin pentatonic: C Eb F G Bb (Hz)
    const notes = [261.63, 311.13, 349.23, 392.00, 466.16, 523.25];
    const beat = 60 / bpm;
    const totalBeats = 16;
    const master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
    _musicNodes.push(master);
    // Pad sostenido
    const pad = ctx.createOscillator();
    pad.type = 'sine'; pad.frequency.value = 130.81;
    const padG = ctx.createGain(); padG.gain.value = 0;
    padG.gain.linearRampToValueAtTime(0.10, now + 0.4);
    padG.gain.linearRampToValueAtTime(0, now + beat * totalBeats);
    pad.connect(padG).connect(master);
    pad.start(now); pad.stop(now + beat * totalBeats + 0.1);
    _musicNodes.push(pad, padG);
    // Melodía
    for (let i = 0; i < totalBeats; i++) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = notes[Math.floor(Math.random() * notes.length)];
      const g = ctx.createGain();
      const t0 = now + i * beat;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.25, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + beat * 0.9);
      o.connect(g).connect(master);
      o.start(t0); o.stop(t0 + beat);
      _musicNodes.push(o, g);
    }
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ MÚSICA · ${bpm} bpm · ${s.tonalidad || 'C menor'}</div>
        <pre class="player-body">// Loop generado in-browser con Web Audio API
// Pentatónica Cm · ${totalBeats} beats · ${(beat * totalBeats).toFixed(1)}s</pre>
        <button type="button" class="btn" id="stopMusic">■ Parar</button>
        <small class="player-foot">// Preview gratis · motores PRO requieren API key</small>
      </div>`);
    document.getElementById('stopMusic')?.addEventListener('click', stopMusic);
  }

  const ASPECT_IMAGEN = {
    'Vertical 9:16': '9:16',
    'Cuadrado 1:1': '1:1',
    'Horizontal 16:9': '16:9',
    'Banner 3:1': '16:9',
    'Mixto': '1:1',
  };

  async function playImagen(s, fullPrompt) {
    const model = 'imagen-4.0-ultra-generate-001';
    const label = 'Imagen 4 Ultra';
    const cost = '$0.06 / imagen 2K';
    if (!(await confirmPro(label + ' (Google)', cost + ' · paid tier Gemini'))) return;
    const aspectRatio = ASPECT_IMAGEN[s.encuadre] || '1:1';
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ IMAGEN · ${label} (Google) · ${aspectRatio}</div>
        ${progressHtml(`Generando con ${label}...`, 'imagen', 12000)}
      </div>`);
    const stop = startProgress('imagen');
    try {
      const r = await paidFetch(ELEVEN_WORKER_URL + '/imagen/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: fullPrompt, aspectRatio, numberOfImages: 1, model, imageSize: '2K' }),
      });
      if (!r.ok) {
        stop(false);
        const err = await r.text();
        showPlayer(`<div class="player-card"><div class="player-head">▶ IMAGEN · ${label} · ERROR ${r.status}</div><pre class="player-body">${err.replace(/</g,'&lt;').slice(0,500)}</pre></div>`);
        return;
      }
      const data = await r.json();
      const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
      if (!b64) {
        stop(false);
        showPlayer(`<div class="player-card"><div class="player-head">▶ IMAGEN · ${label} · sin imagen</div><pre class="player-body">${JSON.stringify(data).slice(0,400)}</pre></div>`);
        return;
      }
      stop(true);
      const url = `data:${data.predictions[0].mimeType || 'image/png'};base64,${b64}`;
      const imgTitle = deriveAssetTitle('imagenes', loadStore());
      const pubMeta = { type: 'image', motor: model, prompt: fullPrompt, costEst: cost, url, mime: data.predictions[0].mimeType || 'image/png' };
      showPlayer(`
        <div class="player-card">
          <div class="player-head">▶ IMAGEN · ${label} (Google) · ${aspectRatio}</div>
          <div class="player-img-wrap">
            <img class="player-img" src="${url}" alt="generada" data-pixer-title="${escAttr(imgTitle)}">
          </div>
          <pre class="player-body">${fullPrompt.replace(/</g,'&lt;')}</pre>
          ${downloadBtnHTML({ ...pubMeta, title: imgTitle }, 'Descargar imagen')}
          ${publishBtnHTML(pubMeta)}
          <small class="player-foot">// Gemini API · ${cost}</small>
        </div>`);
    } catch (e) {
      stop(false);
      showPlayer(`<div class="player-card"><div class="player-head">▶ IMAGEN · ${label} · ERROR</div><pre class="player-body">${String(e)}</pre></div>`);
    }
  }

  async function playNanoBanana(s, fullPrompt, opts) {
    const o = opts || {};
    const label = o.label || 'Nano Banana';
    const model = o.model || 'gemini-2.5-flash-image';
    const motorId = o.motorId || 'nano-banana';
    const headModel = o.headModel || 'Gemini 2.5 Flash Image';
    const cost = o.cost || 'gratis (free tier)';
    const aspectRatio = ASPECT_IMAGEN[s.encuadre] || '1:1';
    const url = nanoBananaUrl(fullPrompt, aspectRatio, model);
    const imgTitle = deriveAssetTitle('imagenes', loadStore());
    const pubMeta = { type: 'image', motor: motorId, prompt: fullPrompt, costEst: cost, url, mime: 'image/png' };
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ IMAGEN · ${label} (${headModel}) · ${aspectRatio}</div>
        <div class="player-img-wrap">
          <div class="player-loading">// generando imagen con ${label}...</div>
          <img class="player-img" crossorigin="anonymous" src="${url}" alt="generada" data-pixer-title="${escAttr(imgTitle)}" onload="this.previousElementSibling.style.display='none'" onerror="this.style.display='none';var l=this.previousElementSibling;l.innerHTML='⚠ ${label} no devolvió imagen.&lt;br&gt;Suele ser: el modelo RECHAZÓ el prompt (personajes con copyright o marcas) o cuota agotada.&lt;br&gt;Prueba sin marcas/personajes, o reintenta.';l.style.color='#ff8a5c';l.style.lineHeight='1.5';">
        </div>
        <pre class="player-body">${fullPrompt.replace(/</g,'&lt;')}</pre>
        ${downloadBtnHTML({ ...pubMeta, title: imgTitle }, 'Descargar imagen')}
        ${publishBtnHTML(pubMeta)}
        <small class="player-foot">// ${label} · ${headModel} · ${cost}</small>
      </div>`);
  }

  // ─── Generadores atómicos para "comparar todas" ─────────────────
  // Cada uno devuelve {ok, url?, error?} sin renderizar UI.
  // Nano Banana (Gemini 2.5 Flash Image) vía worker aislado admira-imagen.
  // Devuelve los bytes de la imagen directamente → usable en <img src>.
  function genFluxUrl(fullPrompt, w, h) {
    const ar = (w && h) ? (w / h >= 1.25 ? '16:9' : (h / w >= 1.25 ? '9:16' : '1:1')) : '16:9';
    // dominio propio: LaLiga bloquea workers.dev en horas de fútbol, FLT-1633
    return `https://imagen.admira.store/img?prompt=${encodeURIComponent(fullPrompt)}&ar=${ar}&model=gemini-2.5-flash-image`;
  }
  async function genGrokRaw(fullPrompt, model) {
    try {
      const r = await paidFetch(XAI_WORKER_URL + '/xai/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: fullPrompt, n: 1, model }),
      });
      const data = await r.json();
      const url = data?.data?.[0]?.url;
      if (!r.ok || !url) return { ok: false, error: JSON.stringify(data).slice(0, 200) };
      return { ok: true, url };
    } catch (e) { return { ok: false, error: String(e) }; }
  }
  async function genImagenRaw(fullPrompt, aspectRatio) {
    try {
      const r = await paidFetch(ELEVEN_WORKER_URL + '/imagen/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: fullPrompt, aspectRatio, numberOfImages: 1, model: 'imagen-4.0-ultra-generate-001', imageSize: '2K' }),
      });
      const data = await r.json();
      const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
      if (!r.ok || !b64) return { ok: false, error: JSON.stringify(data).slice(0, 200) };
      return { ok: true, url: `data:${data.predictions[0].mimeType || 'image/png'};base64,${b64}` };
    } catch (e) { return { ok: false, error: String(e) }; }
  }
  // Nano Banana vía worker aislado admira-imagen (GET /img devuelve la imagen).
  function nanoBananaUrl(fullPrompt, aspectRatio, model) {
    const ar = aspectRatio || '1:1';
    const m = model || 'gemini-2.5-flash-image';
    return `https://imagen.admira.store/img?prompt=${encodeURIComponent(fullPrompt)}&ar=${ar}&model=${m}`;
  }
  async function genNanoBananaRaw(fullPrompt, aspectRatio) {
    return { ok: true, url: nanoBananaUrl(fullPrompt, aspectRatio) };
  }

  // Compara N motores en paralelo, side-by-side. Recibe la lista de IDs
  // (de MOTORES.imagenes) seleccionados por el usuario via checkbox multi-select.
  async function compareSelectedImages(motorIds, s, fullPrompt, w, h) {
    const aspectRatio = ASPECT_IMAGEN[s.encuadre] || '1:1';
    // Tabla de fabricacion por motor → {label, cost, promise}
    const factory = {
      'nano-banana':                   () => ({ label: 'Nano Banana',      cost: 'gratis',  promise: genNanoBananaRaw(fullPrompt, aspectRatio) }),
      'nano-banana-pro':               () => ({ label: 'Nano Banana Pro',  cost: 'premium', promise: Promise.resolve({ ok: true, url: nanoBananaUrl(fullPrompt, aspectRatio, 'gemini-3-pro-image-preview') }) }),
      'imagen-4.0-ultra-generate-001': () => ({ label: 'Imagen 4 Ultra',   cost: '$0.06',   promise: genImagenRaw(fullPrompt, aspectRatio) }),
      'grok-imagine-image-pro':        () => ({ label: 'Grok Imagine Pro', cost: '$0.07',   promise: genGrokRaw(fullPrompt, 'grok-imagine-image-pro') }),
    };
    const motors = motorIds
      .map(id => factory[id] ? Object.assign({ id }, factory[id]()) : null)
      .filter(Boolean);
    if (!motors.length) return;
    if (motors.some(m => /imagen|grok/i.test(m.label))) {
      const total = motors.reduce((a,m)=>a + (parseFloat((m.cost||'').replace('$','').replace(',','.'))||0), 0);
      if (!(await confirmPro('COMPARAR motores', motors.map(m=>m.label).join(' + ') + (total>0?(' (~$'+total.toFixed(2)+' total)'):'')))) return;
    }
    const headerHint = motors.length>1 ? ' · click la imagen para elegir cual enviar' : '';
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ COMPARAR · ${motors.length} motor${motors.length>1?'es':''} · ${aspectRatio}${headerHint}</div>
        <div class="compare-grid">
          ${motors.map(m => `
            <div class="compare-cell" data-cell="${m.id}" data-motor-label="${(typeof escAttr==='function')?escAttr(m.label):String(m.label).replace(/"/g,'&quot;')}">
              <div class="compare-cell-head"><strong>${m.label}</strong> <span style="opacity:.7">${m.cost}</span></div>
              <div class="compare-cell-img"><span class="compare-loading">// generando...</span></div>
            </div>`).join('')}
        </div>
        <pre class="player-body">${fullPrompt.replace(/</g,'&lt;')}</pre>
        <small class="player-foot">// ${motors.length} motor${motors.length>1?'es':''} en paralelo · resultados conforme lleguen</small>
      </div>`);

    // Click en una celda → la marca como seleccionada (única) para que
    // ENVIAR A ADMIRA XP recoja esa imagen via detectLatestAsset.
    document.querySelectorAll('.compare-cell[data-cell]').forEach(cellEl => {
      cellEl.addEventListener('click', () => {
        if (!cellEl.querySelector('.compare-cell-img img[src]')) return;
        document.querySelectorAll('.compare-cell.selected').forEach(c => c.classList.remove('selected'));
        cellEl.classList.add('selected');
      });
    });

    let firstSelected = false;
    motors.forEach(async m => {
      const t0 = Date.now();
      const res = await m.promise;
      const ms = Date.now() - t0;
      const cellWrap = document.querySelector(`[data-cell="${m.id}"]`);
      const cell = cellWrap && cellWrap.querySelector('.compare-cell-img');
      if (!cell) return;
      if (res && res.ok && res.url) {
        const cTitle = (typeof deriveAssetTitle==='function') ? deriveAssetTitle('imagenes', loadStore()) : (m.label);
        const safeTitle = (typeof escAttr==='function') ? escAttr(cTitle) : String(cTitle).replace(/"/g,'&quot;');
        const cellMeta = JSON.stringify({ type: 'image', motor: m.id, prompt: fullPrompt, costEst: m.cost, url: res.url, mime: 'image/png' }).replace(/'/g, '&#39;');
        // crossorigin solo en imágenes con CORS (admira-imagen) → si no, el navegador
        // bloquea la carga (p.ej. imgen.x.ai de Grok no manda cabeceras CORS).
        const cors = /admira-imagen\.|imagen\.admira\.store|^data:/.test(res.url || '') ? ' crossorigin="anonymous"' : '';
        cell.innerHTML = `<img${cors} src="${res.url}" alt="${m.label}" data-pixer-title="${safeTitle}" onload="this.parentElement.querySelector('.compare-time')?.remove()" onerror="this.parentElement.innerHTML='<div style=&quot;color:#ff8a5c;font-size:11px;padding:10px;line-height:1.4&quot;>⚠ ${m.label}: sin imagen — el modelo rechazó el prompt (personajes con copyright o marcas) o cuota.</div>'"><span class="compare-time">${(ms/1000).toFixed(1)}s</span>`
          + pubTagsHTML(true)
          + `<button type="button" class="btn publish-btn compare-pub" data-publish-meta='${cellMeta}' title="Publicar esta imagen en Stock" style="display:block;width:100%;margin-top:6px;font-size:11px;padding:6px 8px">📌 PUBLICAR EN STOCK</button>`;
        // Auto-selecciona la primera imagen que carga (default seleccionada).
        if (!firstSelected && motors.length > 1) {
          cellWrap.classList.add('selected');
          firstSelected = true;
        }
      } else {
        cell.innerHTML = `<div class="compare-error">⚠ ${(res && res.error || 'error').slice(0,100).replace(/</g,'&lt;')}</div>`;
      }
    });
  }

  async function playImagenes() {
    const s = loadStore().imagenes || {};
    // Multi-select: leer s.motors (array) y caer a [s.motor] solo si no existe.
    // flux-schnell ya no existe (Pollinations murió) → migra a nano-banana y dedup,
    // así no se comparan dos motores idénticos.
    let motorsList = Array.isArray(s.motors) && s.motors.length ? s.motors : [s.motor || 'nano-banana'];
    motorsList = [...new Set(motorsList.map(m => m === 'flux-schnell' ? 'nano-banana' : m))];
    const motor = motorsList[0]; // primario para single-render path
    const prompt = (s.prompt || 'Matrix terminal screen with green falling code').trim();
    const sizeMap = {
      'Vertical 9:16': [576, 1024],
      'Cuadrado 1:1': [768, 768],
      'Horizontal 16:9': [1024, 576],
      'Banner 3:1': [1200, 400],
      'Mixto': [768, 768],
    };
    const [w, h] = sizeMap[s.encuadre] || [768, 768];
    const styleHints = [s.realismo, s.luz, s.paleta].filter(Boolean).join(', ');
    const {finalArtworkPrompt} = await import('/assets/final-artwork.mjs?v=artwork-1');
    const fullPrompt = finalArtworkPrompt(styleHints ? `${prompt}, ${styleHints}` : prompt);
    const keys = loadKeys();

    // 2+ motores seleccionados → grid comparativa.
    if (motorsList.length > 1) {
      return compareSelectedImages(motorsList, s, fullPrompt, w, h);
    }

    if (motor === 'imagen-4.0-ultra-generate-001') {
      return playImagen(s, fullPrompt);
    }

    if (motor === 'nano-banana') {
      return playNanoBanana(s, fullPrompt);
    }

    if (motor === 'nano-banana-pro') {
      return playNanoBanana(s, fullPrompt, { label: 'Nano Banana Pro', model: 'gemini-3-pro-image-preview', motorId: 'nano-banana-pro', headModel: 'Gemini 3 Pro Image', cost: 'premium · Gemini 3' });
    }

    if (motor === 'grok-imagine-image-pro') {
      const label = 'Grok Imagine Pro';
      const cost = '$0.07 / imagen';
      if (!(await confirmPro(label + ' (xAI)', cost + ' · vía worker pixer-eleven'))) return;
      showPlayer(`
        <div class="player-card">
          <div class="player-head">▶ IMAGEN · ${label} (xAI)</div>
          ${progressHtml(`Generando imagen con ${label}...`, 'grokimg', 8000)}
        </div>`);
      const stopGrokImg = startProgress('grokimg');
      try {
        const r = await paidFetch(XAI_WORKER_URL + '/xai/image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: fullPrompt, n: 1, model: motor }),
        });
        if (!r.ok) {
          stopGrokImg(false);
          const err = await r.text();
          showPlayer(`<div class="player-card"><div class="player-head">▶ IMAGEN · ${label} · ERROR ${r.status}</div><pre class="player-body">${err.replace(/</g,'&lt;').slice(0,500)}</pre></div>`);
          return;
        }
        const data = await r.json();
        const url = data?.data?.[0]?.url;
        const revised = data?.data?.[0]?.revised_prompt || fullPrompt;
        if (!url) {
          stopGrokImg(false);
          showPlayer(`<div class="player-card"><div class="player-head">▶ IMAGEN · ${label} · sin URL</div><pre class="player-body">${JSON.stringify(data).replace(/</g,'&lt;').slice(0,400)}</pre></div>`);
          return;
        }
        stopGrokImg(true);
        const grokImgTitle = deriveAssetTitle('imagenes', loadStore());
        const pubMeta = { type: 'image', motor: 'grok-imagine-image-pro', prompt: revised, costEst: cost, url, mime: 'image/jpeg' };
        showPlayer(`
          <div class="player-card">
            <div class="player-head">▶ IMAGEN · ${label} (xAI)</div>
            <div class="player-img-wrap">
              <img class="player-img" src="${url}" alt="generada" data-pixer-title="${escAttr(grokImgTitle)}">
            </div>
            <pre class="player-body">${revised.replace(/</g,'&lt;')}</pre>
            ${downloadBtnHTML({ ...pubMeta, title: grokImgTitle }, 'Descargar imagen')}
            ${publishBtnHTML(pubMeta)}
            <small class="player-foot">// xAI ${label} · ${cost} · 1 imagen</small>
          </div>`);
      } catch (e) {
        stopGrokImg(false);
        showPlayer(`<div class="player-card"><div class="player-head">▶ IMAGEN · ERROR</div><pre class="player-body">${String(e).replace(/</g,'&lt;')}</pre></div>`);
      }
      return;
    }

    // Nano Banana (Gemini 2.5 Flash Image) vía worker aislado admira-imagen.
    const url = genFluxUrl(fullPrompt, w, h);
    const fluxTitle = deriveAssetTitle('imagenes', loadStore());
    const pubMeta = { type: 'image', motor: 'nano-banana', prompt: fullPrompt, costEst: 'gratis', url, mime: 'image/png' };
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ IMAGEN · Nano Banana (Gemini 2.5 Flash Image) · ${w}×${h}</div>
        <div class="player-img-wrap">
          <div class="player-loading">// generando imagen con Nano Banana...</div>
          <img class="player-img" crossorigin="anonymous" src="${url}" alt="generada" data-pixer-title="${escAttr(fluxTitle)}" onload="this.previousElementSibling.style.display='none'" onerror="this.style.display='none';var l=this.previousElementSibling;l.innerHTML='⚠ Nano Banana no devolvió imagen — cuota gratis agotada o error.&lt;br&gt;Reintenta en un rato o usa Grok Imagine.';l.style.color='#ff8a5c';l.style.lineHeight='1.5';">
        </div>
        <pre class="player-body">${fullPrompt.replace(/</g,'&lt;')}</pre>
        ${downloadBtnHTML({ ...pubMeta, title: fluxTitle }, 'Descargar imagen')}
        ${publishBtnHTML(pubMeta)}
        <small class="player-foot">// Nano Banana · Gemini 2.5 Flash Image · gratis (free tier)</small>
      </div>`);
  }

  function parseSeconds(str) {
    const m = String(str || '').match(/(\d+(?:\.\d+)?)/);
    return m ? Math.max(3, Math.min(60, parseFloat(m[1]))) : 15;
  }

  const ASPECT_VEO = {
    'Reel vertical 9:16': '9:16',
    'YouTube 16:9': '16:9',
    'Demo producto 16:9': '16:9',
    'Pantalla evento 16:9': '16:9',
    'Carrusel cuadrado 1:1': '16:9', // Veo 3 no soporta 1:1
  };

  const VEO_MODELS = {
    'veo-3.0-fast-generate-001': { label: 'Veo 3 Fast', costPerSec: 0.15 },
    'veo-3.0-generate-001':      { label: 'Veo 3',      costPerSec: 0.40 },
  };

  // Parsea el id de motor "veo-3.0-generate-001@1080p" → { model, resolution, label }.
  function parseVeoMotor(raw) {
    const [model, resTag] = String(raw || 'veo-3.0-fast-generate-001').split('@');
    const resolution = resTag || '720p';
    const meta = VEO_MODELS[model] || VEO_MODELS['veo-3.0-fast-generate-001'];
    return { model, resolution, costPerSec: meta.costPerSec, label: meta.label + (resTag ? ` · ${resTag}` : '') };
  }
  async function buildVeoPrompt(s) {
    const guion = [s.hook, s.desarrollo, s.cierre, s.cta && `CTA: ${s.cta}`].filter(Boolean).join(' · ');
    const palette = (loadStore().imagenes && loadStore().imagenes.paleta) || 'cinematic';
    const {finalArtworkPrompt} = await import('/assets/final-artwork.mjs?v=artwork-1');
    return finalArtworkPrompt(`${guion}, ${palette}, cinematic, with appropriate ambient sound and music`, {video:true});
  }
  function veoDuration(s) {
    const dur = Math.max(4, Math.min(8, parseSeconds(s.duracion)));
    return dur <= 4 ? 4 : dur <= 6 ? 6 : 8;
  }

  // Genera UN vídeo Veo (arranca operación + polling hasta done). No pinta UI:
  // devuelve { ok, url, elapsed } | { ok:false, error }. onTick(elapsed, attempt)
  // para refrescar etiquetas (barra de progreso o celda del comparador).
  async function genVeoRaw(prompt, aspect, durationSeconds, resolution, model, onTick) {
    try {
      const r = await paidFetch(ELEVEN_WORKER_URL + '/veo/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, aspectRatio: aspect, durationSeconds, resolution, model }),
      });
      if (!r.ok) return { ok: false, error: `gen ${r.status}: ${(await r.text()).slice(0, 200)}` };
      const startData = await r.json();
      const opName = startData.name;
      if (!opName) return { ok: false, error: 'sin operation: ' + JSON.stringify(startData).slice(0, 200) };
      const t0 = Date.now();
      let attempt = 0;
      while (true) {
        await new Promise(res => setTimeout(res, 5000));
        attempt++;
        const elapsed = ((Date.now() - t0) / 1000).toFixed(0);
        if (onTick) onTick(elapsed, attempt);
        const pollR = await paidFetch(`${ELEVEN_WORKER_URL}/veo/status/${opName}`);
        if (!pollR.ok) return { ok: false, error: `poll ${pollR.status}` };
        const poll = await pollR.json();
        if (poll.done) {
          const uri = poll?.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
          if (!uri) return { ok: false, error: 'sin URI: ' + JSON.stringify(poll).slice(0, 200) };
          const dl = await paidFetch(`${ELEVEN_WORKER_URL}/veo/download?uri=${encodeURIComponent(uri)}`);
          if (!dl.ok) return { ok: false, error: `download ${dl.status}` };
          const blob = await dl.blob();
          return { ok: true, url: URL.createObjectURL(blob), elapsed };
        }
        if (attempt > 60) return { ok: false, error: 'timeout (>5min)' };
      }
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }

  async function playVeo(s, modelOverride) {
    const { model, resolution, costPerSec, label } = parseVeoMotor(modelOverride || 'veo-3.0-fast-generate-001');
    const aspect = ASPECT_VEO[s.canal] || '16:9';
    const dur4or6or8 = veoDuration(s);
    const prompt = await buildVeoPrompt(s);
    const cost = `~$${(dur4or6or8 * costPerSec).toFixed(2)} (${dur4or6or8}s × $${costPerSec})`;
    if (!(await confirmPro(label + ' (Google)', cost + ' · paid tier Gemini · audio nativo'))) return;

    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ VIDEO · ${label} (Google) · ${aspect} · ${dur4or6or8}s · ${resolution}</div>
        ${progressHtml('Enviando a Veo...', 'veo', 180000)}
      </div>`);
    const stop = startProgress('veo');
    const res = await genVeoRaw(prompt, aspect, dur4or6or8, resolution, model,
      (elapsed, attempt) => setProgressLabel('veo', `Generando · ${elapsed}s · intento ${attempt}`));
    if (!res.ok) {
      stop(false);
      showPlayer(`<div class="player-card"><div class="player-head">▶ VIDEO · ${label} · ERROR</div><pre class="player-body">${String(res.error).replace(/</g,'&lt;').slice(0,500)}</pre></div>`);
      return;
    }
    stop(true);
    const veoTitle = deriveAssetTitle('video', loadStore());
    const pubMeta = { type: 'video', motor: model, prompt, costEst: cost, url: res.url, mime: 'video/mp4' };
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ VIDEO · ${label} (Google) · ${aspect} · ${dur4or6or8}s · ${resolution} · audio nativo</div>
        <video controls autoplay src="${res.url}" data-pixer-title="${escAttr(veoTitle)}" style="width:100%; max-height:55vh; border:1px solid var(--matrix); box-shadow:0 0 24px rgba(0,255,65,.30);"></video>
        <pre class="player-body">${prompt.replace(/</g,'&lt;')}</pre>
        ${downloadBtnHTML({ ...pubMeta, title: veoTitle }, 'Descargar MP4')}
        ${publishBtnHTML(pubMeta)}
        <small class="player-foot">// Gemini Veo · ${cost} · ${res.elapsed}s de procesado</small>
      </div>`);
  }

  // ─── Grok Imagine Video (xAI) ───────────────────────────────────
  // Flujo 2 pasos vía worker: POST /xai/video → { request_id }; luego polling
  // GET /xai/video/{id} hasta status "done" → video.url (https://vidgen.x.ai/…).
  async function genGrokVideoRaw(prompt, aspect, durationSeconds, resolution, onTick) {
    try {
      const r = await paidFetch(ELEVEN_WORKER_URL + '/xai/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, duration: durationSeconds, aspect_ratio: aspect, resolution }),
      });
      if (!r.ok) return { ok: false, error: `gen ${r.status}: ${(await r.text()).slice(0, 200)}` };
      const startData = await r.json();
      const reqId = startData.request_id || startData.id;
      if (!reqId) return { ok: false, error: 'sin request_id: ' + JSON.stringify(startData).slice(0, 200) };
      const t0 = Date.now();
      let attempt = 0;
      while (true) {
        await new Promise(res => setTimeout(res, 5000));
        attempt++;
        const elapsed = ((Date.now() - t0) / 1000).toFixed(0);
        if (onTick) onTick(elapsed, attempt);
        const pollR = await paidFetch(`${ELEVEN_WORKER_URL}/xai/video/${encodeURIComponent(reqId)}`);
        if (!pollR.ok) return { ok: false, error: `poll ${pollR.status}` };
        const poll = await pollR.json();
        const status = poll.status || poll.state;
        if (status === 'done' || status === 'completed' || status === 'succeeded') {
          const url = poll?.video?.url || poll?.url;
          if (!url) return { ok: false, error: 'sin URL: ' + JSON.stringify(poll).slice(0, 200) };
          return { ok: true, url, elapsed };
        }
        if (status === 'failed' || status === 'expired' || status === 'error') {
          return { ok: false, error: `xAI ${status}: ${JSON.stringify(poll).slice(0, 200)}` };
        }
        if (attempt > 60) return { ok: false, error: 'timeout (>5min)' };
      }
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }

  async function playGrokVideo(s) {
    const aspect = ASPECT_VEO[s.canal] || '16:9';
    const dur = veoDuration(s);
    const resolution = '720p'; // el tier xAI de la cuenta no tiene 1080p (gen 400 "not available for your team")
    const prompt = await buildVeoPrompt(s);
    if (!(await confirmPro('Grok Imagine Video (xAI)', `${dur}s · ${resolution} · vía worker xAI`))) return;

    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ VIDEO · Grok Imagine (xAI) · ${aspect} · ${dur}s · ${resolution}</div>
        ${progressHtml('Enviando a Grok Imagine...', 'grokvid', 180000)}
      </div>`);
    const stop = startProgress('grokvid');
    const res = await genGrokVideoRaw(prompt, aspect, dur, resolution,
      (elapsed, attempt) => setProgressLabel('grokvid', `Generando · ${elapsed}s · intento ${attempt}`));
    if (!res.ok) {
      stop(false);
      showPlayer(`<div class="player-card"><div class="player-head">▶ VIDEO · Grok Imagine · ERROR</div><pre class="player-body">${String(res.error).replace(/</g,'&lt;').slice(0,500)}</pre></div>`);
      return;
    }
    stop(true);
    const gTitle = deriveAssetTitle('video', loadStore());
    const pubMeta = { type: 'video', motor: 'grok-imagine-video', prompt, costEst: 'xAI · vía worker', url: res.url, mime: 'video/mp4' };
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ VIDEO · Grok Imagine (xAI) · ${aspect} · ${dur}s · ${resolution}</div>
        <video controls autoplay src="${res.url}" data-pixer-title="${escAttr(gTitle)}" style="width:100%; max-height:55vh; border:1px solid var(--matrix); box-shadow:0 0 24px rgba(0,255,65,.30);"></video>
        <pre class="player-body">${prompt.replace(/</g,'&lt;')}</pre>
        ${downloadBtnHTML({ ...pubMeta, title: gTitle }, 'Descargar MP4')}
        ${publishBtnHTML(pubMeta)}
        <small class="player-foot">// xAI Grok Imagine · ${res.elapsed}s de procesado</small>
      </div>`);
  }

  // ─── Pollinations Video (gratis) ────────────────────────────────
  // Síncrono: el worker hace proxy a gen.pollinations.ai/video y devuelve el
  // mp4 directo (un solo GET, ~30-90s). No hay polling. Se descarga como blob
  // y se reproduce/publica localmente.
  async function playPollinationsVideo(s) {
    const aspect = ASPECT_VEO[s.canal] || '16:9';
    const dur = veoDuration(s);
    const prompt = await buildVeoPrompt(s);
    const qs = new URLSearchParams({ prompt, model: 'wan-fast', duration: String(dur), aspect, audio: 'true' });

    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ VIDEO · Pollinations · Wan (gratis) · ${aspect} · ${dur}s · 720p</div>
        ${progressHtml('Generando con Pollinations (gratis, puede tardar ~1 min)...', 'pvid', 180000)}
      </div>`);
    const stop = startProgress('pvid');

    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 150000);
    let blobUrl, errMsg;
    try {
      const r = await paidFetch(`${ELEVEN_WORKER_URL}/pvideo?${qs.toString()}`, { signal: ctrl.signal });
      clearTimeout(to);
      if (!r.ok) {
        const raw = (await r.text()).slice(0, 300);
        if (r.status === 402 || /insufficient balance|payment_required|pollen/i.test(raw)) {
          errMsg = 'Sin saldo Pollen en la cuenta de Pollinations. El vídeo gratuito usa "Pollen": consigue el grant diario subiendo de tier (p.ej. estrellando su repo de GitHub) en enter.pollinations.ai, o usa Veo 3 / Grok mientras tanto.';
        } else {
          errMsg = `gen ${r.status}: ${raw}`;
        }
      } else {
        const blob = await r.blob();
        if (!blob || blob.size < 1000 || !/video\//.test(blob.type)) {
          errMsg = 'respuesta no es vídeo (' + (blob && blob.type) + ', ' + (blob && blob.size) + 'b)';
        } else {
          blobUrl = URL.createObjectURL(blob);
        }
      }
    } catch (e) {
      clearTimeout(to);
      errMsg = (e && e.name === 'AbortError') ? 'timeout (>150s)' : String(e);
    }

    if (!blobUrl) {
      stop(false);
      showPlayer(`<div class="player-card"><div class="player-head">▶ VIDEO · Pollinations · ERROR</div><pre class="player-body">${String(errMsg).replace(/</g,'&lt;').slice(0,500)}</pre></div>`);
      return;
    }
    stop(true);
    const pTitle = deriveAssetTitle('video', loadStore());
    const pubMeta = { type: 'video', motor: 'pollinations-wan-fast', prompt, costEst: 'gratis', url: blobUrl, mime: 'video/mp4' };
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ VIDEO · Pollinations · Wan (gratis) · ${aspect} · ${dur}s · 720p</div>
        <video controls autoplay src="${blobUrl}" data-pixer-title="${escAttr(pTitle)}" style="width:100%; max-height:55vh; border:1px solid var(--matrix); box-shadow:0 0 24px rgba(0,255,65,.30);"></video>
        <pre class="player-body">${prompt.replace(/</g,'&lt;')}</pre>
        ${downloadBtnHTML({ ...pubMeta, title: pTitle }, 'Descargar MP4')}
        ${publishBtnHTML(pubMeta)}
        <small class="player-foot">// Pollinations · Wan-Fast · gratis</small>
      </div>`);
  }

  // Compara N motores de vídeo (Veo) en paralelo, side-by-side. Cada celda
  // arranca su propia generación y muestra el <video> + publicar en Stock cuando
  // llega. Espejo de compareSelectedImages pero asíncrono (operaciones largas).
  async function compareSelectedVideos(motorIds, s) {
    const aspect = ASPECT_VEO[s.canal] || '16:9';
    const dur4or6or8 = veoDuration(s);
    const prompt = await buildVeoPrompt(s);
    const motors = [...new Set(motorIds)].map(id => Object.assign({ id }, parseVeoMotor(id)));
    if (!motors.length) return;
    const total = motors.reduce((a, m) => a + dur4or6or8 * m.costPerSec, 0);
    if (!(await confirmPro('COMPARAR vídeo', motors.map(m => m.label).join(' + ') + ` · ${dur4or6or8}s c/u (~$${total.toFixed(2)} total · paid tier Gemini)`))) return;

    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ COMPARAR VÍDEO · ${motors.length} motores · ${aspect} · ${dur4or6or8}s${motors.length > 1 ? ' · click el vídeo para elegir cuál enviar' : ''}</div>
        <div class="compare-grid">
          ${motors.map(m => `
            <div class="compare-cell" data-cell="${m.id}" data-motor-label="${escAttr(m.label)}">
              <div class="compare-cell-head"><strong>${m.label}</strong> <span style="opacity:.7">~$${(dur4or6or8 * m.costPerSec).toFixed(2)}</span></div>
              <div class="compare-cell-img"><span class="compare-loading">// generando... 0s</span></div>
            </div>`).join('')}
        </div>
        <pre class="player-body">${prompt.replace(/</g,'&lt;')}</pre>
        <small class="player-foot">// ${motors.length} motores Veo en paralelo · cada uno tarda ~30–90s · resultados conforme lleguen</small>
      </div>`);

    // Click en una celda con vídeo → la marca como seleccionada (única) para
    // que ENVIAR A ADMIRA XP recoja ese vídeo via detectLatestAsset.
    document.querySelectorAll('.compare-cell[data-cell]').forEach(cellEl => {
      cellEl.addEventListener('click', () => {
        if (!cellEl.querySelector('.compare-cell-img video[src]')) return;
        document.querySelectorAll('.compare-cell.selected').forEach(c => c.classList.remove('selected'));
        cellEl.classList.add('selected');
      });
    });

    let firstSelected = false;
    motors.forEach(async m => {
      const cellWrap = document.querySelector(`[data-cell="${m.id}"]`);
      const cell = cellWrap && cellWrap.querySelector('.compare-cell-img');
      const res = await genVeoRaw(prompt, aspect, dur4or6or8, m.resolution, m.model, (elapsed) => {
        const loading = cell && cell.querySelector('.compare-loading');
        if (loading) loading.textContent = `// generando... ${elapsed}s`;
      });
      if (!cell) return;
      if (res && res.ok && res.url) {
        const cTitle = deriveAssetTitle('video', loadStore());
        const cellMeta = JSON.stringify({ type: 'video', motor: m.model, prompt, costEst: `~$${(dur4or6or8 * m.costPerSec).toFixed(2)}`, url: res.url, mime: 'video/mp4' }).replace(/'/g, '&#39;');
        cell.innerHTML = `<video controls src="${res.url}" data-pixer-title="${escAttr(cTitle)}" style="width:100%;border:1px solid var(--matrix);box-shadow:0 0 12px rgba(0,255,65,.3)"></video><span class="compare-time">${res.elapsed}s</span>`
          + pubTagsHTML(true)
          + `<button type="button" class="btn publish-btn compare-pub" data-publish-meta='${cellMeta}' title="Publicar este vídeo en Stock" style="display:block;width:100%;margin-top:6px;font-size:11px;padding:6px 8px">📌 PUBLICAR EN STOCK</button>`;
        if (!firstSelected && motors.length > 1) {
          cellWrap.classList.add('selected');
          firstSelected = true;
        }
      } else {
        cell.innerHTML = `<div class="compare-error">⚠ ${(res && res.error || 'error').slice(0, 140).replace(/</g,'&lt;')}</div>`;
      }
    });
  }

  function playVideo() {
    const s = loadStore().video || {};
    // Multi-select: leer s.motors (array) y caer a [s.motor] solo si no existe.
    let motorsList = Array.isArray(s.motors) && s.motors.length ? s.motors : [s.motor || 'veo-3.0-generate-001'];
    // Migra ids muertos/retirados (runway/sora/veo-3.1 + los Veo eliminados de
    // la UI: fast y @1080p) al Veo 3 720p que sí funciona, y dedup.
    motorsList = [...new Set(motorsList.map(m =>
      (m === 'runway-gen3' || m === 'openai-sora' || m === 'veo-3.1-fast-generate-preview'
       || m === 'veo-3.0-fast-generate-001' || m === 'veo-3.0-generate-001@1080p') ? 'veo-3.0-generate-001' : m))];
    const motor = motorsList[0]; // primario para single-render path

    // 2+ motores Veo seleccionados → grid comparativa.
    if (motorsList.length > 1 && motorsList.every(m => m.startsWith('veo-3.0-'))) {
      return compareSelectedVideos(motorsList, s);
    }

    if (motor === 'pollinations-wan-fast') {
      return playPollinationsVideo(s);
    }

    if (motor === 'grok-imagine-video') {
      return playGrokVideo(s);
    }

    if (motor.startsWith('veo-3.0-')) {
      return playVeo(s, motor);
    }

    // Gemini Omni — scaffolding (anunciado en Google I/O 2026; API pública aún no disponible).
    if (motor === 'gemini-omni-flash') {
      showPlayer(`
        <div class="player-card">
          <div class="player-head">▶ VIDEO · Gemini Omni Flash (Google)</div>
          <pre class="player-body">Gemini Omni se anunció en Google I/O 2026. La API pública aún no está disponible (llega "en las próximas semanas").\n\nEl motor ya está cableado y se activará en cuanto Google publique el model ID y el endpoint.</pre>
          <small class="player-foot">// scaffolding · pendiente de API oficial</small>
        </div>`);
      return;
    }

    // FREE: storyboard generado in-browser
    const sizeMap = {
      'Reel vertical 9:16': [432, 768],
      'YouTube 16:9': [768, 432],
      'Demo producto 16:9': [768, 432],
      'Pantalla evento 16:9': [768, 432],
      'Carrusel cuadrado 1:1': [640, 640],
    };
    const [w, h] = sizeMap[s.canal] || [768, 432];
    const totalSec = parseSeconds(s.duracion);
    const scenes = [
      { label: 'HOOK',       text: s.hook       || 'Una pregunta directa al espectador en 3 segundos' },
      { label: 'DESARROLLO', text: s.desarrollo || 'Mostrar producto con planos cortos' },
      { label: 'CIERRE',     text: [s.cierre, s.cta && `CTA: ${s.cta}`].filter(Boolean).join(' · ') || 'Logo + claim' },
    ];
    const stylePalette = (loadStore().imagenes && loadStore().imagenes.paleta) || 'cinematic film grade, dramatic light';
    const sceneSec = totalSec / scenes.length;
    const baseSeed = Math.floor(Math.random() * 1e9);
    const urls = scenes.map((sc, i) =>
      genFluxUrl(sc.text + ', ' + stylePalette + ', cinematic still, 35mm', w, h)
    );

    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ VIDEO · Pixer Storyboard · ${w}×${h} · ${totalSec.toFixed(0)}s</div>
        <div class="sb-stage" data-w="${w}" data-h="${h}" style="--ar:${w}/${h};">
          ${scenes.map((sc, i) => `
            <div class="sb-frame" data-frame="${i}">
              <img src="${urls[i]}" alt="${sc.label}">
              <div class="sb-caption"><strong>[${i + 1}/${scenes.length}] ${sc.label}</strong><span>${sc.text.replace(/</g,'&lt;')}</span></div>
            </div>`).join('')}
          <div class="sb-progress"><div class="sb-bar"></div></div>
        </div>
        <div class="brief-actions" style="margin-top:10px;">
          <button type="button" class="btn primary" id="sbStart">▶ Reproducir storyboard</button>
          <button type="button" class="btn" id="sbStop">■ Parar</button>
        </div>
        <small class="player-foot">// 3 escenas Pollinations · ${sceneSec.toFixed(1)}s/escena · TTS como voz en off · gratis</small>
      </div>`);

    const stage = getPlayer().querySelector('.sb-stage');
    const frames = stage.querySelectorAll('.sb-frame');
    const bar = stage.querySelector('.sb-bar');
    let timer = null;

    function stop() {
      clearInterval(timer); timer = null;
      try { speechSynthesis.cancel(); } catch {}
      frames.forEach(f => f.classList.remove('active'));
      bar.style.width = '0%';
    }
    function start() {
      stop();
      const startTs = performance.now();
      const totalMs = totalSec * 1000;
      // Voz en off encadenando las 3 escenas
      if ('speechSynthesis' in window) {
        scenes.forEach((sc, i) => {
          const u = new SpeechSynthesisUtterance(sc.text);
          const lang = (loadStore().audio && LANG_MAP[loadStore().audio.idioma]) || 'es-ES';
          u.lang = lang;
          u.rate = 1.05;
          speechSynthesis.speak(u);
        });
      }
      timer = setInterval(() => {
        const t = performance.now() - startTs;
        const pct = Math.min(100, (t / totalMs) * 100);
        bar.style.width = pct + '%';
        const idx = Math.min(scenes.length - 1, Math.floor(t / (totalMs / scenes.length)));
        frames.forEach((f, i) => f.classList.toggle('active', i === idx));
        if (t >= totalMs) stop();
      }, 60);
      frames[0].classList.add('active');
    }
    document.getElementById('sbStart')?.addEventListener('click', start);
    document.getElementById('sbStop')?.addEventListener('click', stop);
    // Auto-arranca
    setTimeout(start, 250);
  }

  function playPlataforma() {
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ PLATAFORMA · reproducir todo</div>
        <pre class="player-body">// Lanzando Audio + Música + Imagen + Video en secuencia...</pre>
      </div>`);
    playAudio();
    setTimeout(playMusica, 300);
    setTimeout(playImagenes, 600);
    setTimeout(playVideo, 900);
  }

  const AUDIENCE_LABELS = {
    male: 'Segmento hombre',
    female: 'Segmento mujer',
    neutral: 'Segmento neutral / todos',
    todos: 'Todos los públicos',
  };

  const AGE_BANDS = ['18-24', '25-34', '35-44', '45-54', '55+', 'todos'];
  const GENDERS = ['hombre', 'mujer', 'todos'];
  const PERSONA_TAGS = ['tech', 'urbano', 'fitness', 'profesional', 'familia', 'eco', 'luxury', 'joven', 'padres', 'creativo'];

  const TARGET_PRESETS = [
    { gender: 'hombre', ageBand: '25-34', persona: 'tech-urbano', label: 'Hombres 25-34 Tech' },
    { gender: 'mujer', ageBand: '25-34', persona: 'profesional', label: 'Mujeres 25-34 Profesional' },
    { gender: 'hombre', ageBand: '18-24', persona: 'urbano', label: 'Hombres 18-24 Urbano' },
    { gender: 'mujer', ageBand: '35-44', persona: 'familia', label: 'Mujeres 35-44 Familia' },
    { gender: 'todos', ageBand: '18-24', persona: 'joven', label: 'Jóvenes 18-24 Unisex' },
    { gender: 'todos', ageBand: 'todos', persona: '', label: 'Público general' },
  ];

  let adBaseImage = null;

  function normalizeAudienceSegment(value) {
    const v = String(value || '').trim().toLowerCase();
    if (['male', 'man', 'hombre', 'masculino', 'm'].includes(v)) return 'male';
    if (['female', 'woman', 'mujer', 'femenino', 'f'].includes(v)) return 'female';
    return 'neutral';
  }

  function currentAdData() {
    const store = loadStore();
    const ad = { ...DEFAULTS.publicidad, ...(store.publicidad || {}) };
    ad.segment = normalizeAudienceSegment(ad.segment);
    ad.confidence = String(ad.confidence || DEFAULTS.publicidad.confidence);
    return { store, ad };
  }

  // === NUEVO: Soporte completo para Targets (género + edad + persona) ===
  function makeTarget(partial = {}) {
    const id = partial.id || ('t' + Date.now().toString(36).slice(-6));
    return {
      id,
      gender: partial.gender || 'todos',
      ageBand: partial.ageBand || 'todos',
      persona: partial.persona || '',
      label: partial.label || (partial.gender && partial.ageBand ? `${partial.gender} ${partial.ageBand}` : 'Target'),
      headline: partial.headline || '',
      offer: partial.offer || '',
      visual: partial.visual || '',
      tone: partial.tone || '',
    };
  }

  function getTargetLabel(t) {
    if (t.label) return t.label;
    const g = t.gender === 'todos' ? '' : (t.gender || '');
    const a = t.ageBand === 'todos' ? '' : (t.ageBand || '');
    const p = t.persona ? ` · ${t.persona}` : '';
    return [g, a].filter(Boolean).join(' ') + p || 'Target';
  }

  function getTargetedOffer(ad, t) {
    if (t && t.offer) return t.offer;
    if (t && t.gender === 'hombre') return ad.offerMale || DEFAULTS.publicidad.offerMale;
    if (t && t.gender === 'mujer') return ad.offerFemale || DEFAULTS.publicidad.offerFemale;
    return ad.offerNeutral || DEFAULTS.publicidad.offerNeutral;
  }

  function getTargetedHeadline(ad, t) {
    const product = (ad.product || DEFAULTS.publicidad.product).replace(/\s+/g, ' ').trim();
    if (t && t.headline) return t.headline;
    const g = t ? t.gender : ad.segment;
    if (g === 'hombre') return `${product}: potencia tu siguiente movimiento`;
    if (g === 'mujer') return `${product}: diseñado para moverte a tu manera`;
    return `${product}: entra en la experiencia`;
  }

  function getTargetTheme(t) {
    const g = t ? t.gender : 'neutral';
    const age = t ? t.ageBand : 'todos';
    if (g === 'hombre') return { a: '#00ff41', b: '#50c8ff', c: '#07140d', label: 'HOMBRE' + (age !== 'todos' ? ' ' + age : '') };
    if (g === 'mujer') return { a: '#d4ff5a', b: '#ff5cc8', c: '#140716', label: 'MUJER' + (age !== 'todos' ? ' ' + age : '') };
    return { a: '#c8ffd0', b: '#00ff41', c: '#020602', label: 'TODOS' + (age !== 'todos' ? ' ' + age : '') };
  }

  function getEffectiveTargets(ad) {
    const storeTargets = (ad.targets && ad.targets.length) ? ad.targets : [];
    if (storeTargets.length > 0) return storeTargets;
    // Fallback a modelo antiguo (3 segmentos)
    return [
      makeTarget({ gender: 'hombre', ageBand: 'todos', label: 'Hombre' }),
      makeTarget({ gender: 'mujer', ageBand: 'todos', label: 'Mujer' }),
      makeTarget({ gender: 'todos', ageBand: 'todos', label: 'Neutral' }),
    ];
  }

  function segmentedOffer(ad) {
    // Compatibilidad con modelo antiguo + nuevo
    const t = { gender: ad.segment === 'male' ? 'hombre' : ad.segment === 'female' ? 'mujer' : 'todos', ageBand: 'todos' };
    return getTargetedOffer(ad, t);
  }

  function segmentedHeadline(ad) {
    const t = { gender: ad.segment === 'male' ? 'hombre' : ad.segment === 'female' ? 'mujer' : 'todos', ageBand: 'todos' };
    return getTargetedHeadline(ad, t);
  }

  function segmentedTheme(ad) {
    const t = { gender: ad.segment === 'male' ? 'hombre' : ad.segment === 'female' ? 'mujer' : 'todos', ageBand: 'todos' };
    return getTargetTheme(t);
  }

  function segmentedAdSvg(ad, store) {
    // Delega al nuevo generador con un target derivado del segment actual
    const t = { gender: ad.segment === 'male' ? 'hombre' : ad.segment === 'female' ? 'mujer' : 'todos', ageBand: 'todos' };
    return targetedAdSvg(ad, store, t);
  }

  function targetedAdSvg(ad, store, target) {
    const t = target || { gender: 'todos', ageBand: 'todos' };
    const theme = getTargetTheme(t);
    const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const headline = getTargetedHeadline(ad, t);
    const offer = getTargetedOffer(ad, t);
    const cta = ad.cta || DEFAULTS.publicidad.cta;
    const source = ad.source || DEFAULTS.publicidad.source;
    const confidence = Math.round(Math.max(0, Math.min(1, parseFloat(ad.confidence || '0.64'))) * 100);
    const brand = (store.cliente || 'Admira Studio · XpaceOS').slice(0, 42);
    const label = getTargetLabel(t);
    const baseImage = adBaseImage && adBaseImage.dataUrl
      ? `<image href="${escAttr(adBaseImage.dataUrl)}" x="960" y="150" width="500" height="500" preserveAspectRatio="xMidYMid slice" opacity=".95"/>`
      : '';
    const baseImageFrame = adBaseImage && adBaseImage.dataUrl
      ? `<rect x="960" y="150" width="500" height="500" fill="url(#imageWash)" opacity=".38"/><rect x="960" y="150" width="500" height="500" fill="none" stroke="${theme.b}" stroke-width="3"/>`
      : `<path d="M1120 238h200l76 76v264l-94 76h-208l-76-76V314z" fill="${theme.a}" opacity=".10" stroke="${theme.b}" stroke-width="3"/>`;
    const baseImageCaption = adBaseImage && adBaseImage.name
      ? `BASE IMAGE · ${esc(adBaseImage.name.slice(0, 36))}`
      : 'NO BASE IMAGE · CREATIVE SHELL';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <linearGradient id="bg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${theme.c}"/><stop offset=".52" stop-color="#020602"/><stop offset="1" stop-color="#001406"/></linearGradient>
        <linearGradient id="imageWash" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${theme.c}" stop-opacity=".00"/><stop offset="1" stop-color="${theme.c}" stop-opacity=".90"/></linearGradient>
        <filter id="glow"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M64 0H0V64" fill="none" stroke="${theme.a}" stroke-opacity=".18" stroke-width="1"/></pattern>
      </defs>
      <rect width="1600" height="900" fill="url(#bg)"/><rect width="1600" height="900" fill="url(#grid)"/>
      <circle cx="1260" cy="180" r="260" fill="${theme.b}" opacity=".12"/><circle cx="1220" cy="660" r="330" fill="${theme.a}" opacity=".10"/>
      <path d="M1040 150h330l120 120v390l-150 120h-330L900 650V260z" fill="none" stroke="${theme.a}" stroke-width="5" opacity=".78" filter="url(#glow)"/>
      ${baseImage}
      ${baseImageFrame}
      <text x="80" y="96" fill="${theme.a}" font-family="JetBrains Mono, Menlo, monospace" font-size="34" font-weight="800" letter-spacing="4">${esc(brand)}</text>
      <text x="80" y="152" fill="#c8ffd0" opacity=".72" font-family="JetBrains Mono, Menlo, monospace" font-size="22" letter-spacing="3">XPACEOS TARGET AD · ${esc(label)} · ${confidence}%</text>
      <foreignObject x="80" y="245" width="860" height="310"><div xmlns="http://www.w3.org/1999/xhtml" style="font-family:Inter,Arial,sans-serif;color:#f5fff6;font-weight:900;font-size:72px;line-height:.95;letter-spacing:-1px;text-transform:uppercase">${esc(headline)}</div></foreignObject>
      <foreignObject x="84" y="560" width="720" height="120"><div xmlns="http://www.w3.org/1999/xhtml" style="font-family:Inter,Arial,sans-serif;color:#c8ffd0;font-size:32px;line-height:1.15">${esc(offer)}</div></foreignObject>
      <rect x="84" y="720" width="640" height="86" fill="${theme.a}" filter="url(#glow)"/><text x="124" y="774" fill="#020602" font-family="JetBrains Mono, Menlo, monospace" font-size="28" font-weight="900" letter-spacing="2">${esc(cta).slice(0, 42)}</text>
      <text x="930" y="820" fill="${theme.b}" font-family="JetBrains Mono, Menlo, monospace" font-size="21" letter-spacing="2">TARGET: ${esc(label)} · señal: ${esc(source)} · ephemeral</text>
      <text x="1190" y="478" fill="${theme.a}" font-family="JetBrains Mono, Menlo, monospace" font-size="118" font-weight="900" text-anchor="middle" filter="url(#glow)">AD</text>
      <text x="1190" y="532" fill="#c8ffd0" font-family="JetBrains Mono, Menlo, monospace" font-size="26" text-anchor="middle" letter-spacing="4">DIGITAL TWIN</text>
      <text x="1190" y="620" fill="${theme.b}" font-family="JetBrains Mono, Menlo, monospace" font-size="18" text-anchor="middle" letter-spacing="2">${baseImageCaption}</text>
    </svg>`;
  }

  function updateAdImagePreview() {
    const wrap = document.getElementById('ad-image-preview');
    const img = document.getElementById('ad-image-preview-img');
    const meta = document.getElementById('ad-image-meta');
    if (!wrap || !img || !meta) return;
    if (adBaseImage && adBaseImage.dataUrl) {
      wrap.hidden = false;
      img.src = adBaseImage.dataUrl;
      meta.textContent = `${adBaseImage.name || 'imagen'} · lista para segmentar`;
    } else {
      wrap.hidden = true;
      img.removeAttribute('src');
      meta.textContent = 'Sin imagen cargada';
    }
  }

  function bindPublicidadImageUpload() {
    if (document.body.dataset.page !== 'publicidad') return;
    const input = document.getElementById('ad-image-file');
    const pick = document.getElementById('ad-image-pick');
    const clear = document.getElementById('ad-image-clear');
    if (!input || !pick || !clear) return;
    pick.addEventListener('click', () => input.click());
    clear.addEventListener('click', () => {
      adBaseImage = null;
      input.value = '';
      updateAdImagePreview();
    });
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        const dataUrl = await new Promise((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(fr.result);
          fr.onerror = () => reject(fr.error || new Error('No se pudo leer la imagen'));
          fr.readAsDataURL(file);
        });
        adBaseImage = {
          name: file.name,
          type: file.type || 'image/*',
          dataUrl: String(dataUrl),
        };
        updateAdImagePreview();
        showToast('Imagen base cargada');
      } catch (err) {
        showToast((err && err.message) || 'No se pudo cargar la imagen');
      } finally {
        input.value = '';
      }
    });
    updateAdImagePreview();
  }

  function segmentedVariantData(store, baseAd, segment) {
    // Compat legacy
    const ad = { ...baseAd, segment };
    const t = { gender: segment === 'male' ? 'hombre' : segment === 'female' ? 'mujer' : 'todos', ageBand: 'todos' };
    const svg = targetedAdSvg(ad, store, t);
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    const title = `${store.cliente || 'XpaceOS'} // ${getTargetLabel(t)} // ${ad.product || 'Publicidad'}`;
    return {
      segment,
      target: t,
      label: getTargetLabel(t),
      url,
      title,
      headline: getTargetedHeadline(ad, t),
      offer: getTargetedOffer(ad, t),
      cta: ad.cta || DEFAULTS.publicidad.cta,
      source: ad.source || DEFAULTS.publicidad.source,
      confidence: ad.confidence,
      hasBaseImage: !!(adBaseImage && adBaseImage.dataUrl),
      baseImageName: adBaseImage && adBaseImage.name ? adBaseImage.name : '',
    };
  }

  function targetVariantData(store, baseAd, t) {
    const ad = { ...baseAd };
    const svg = targetedAdSvg(ad, store, t);
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    const label = getTargetLabel(t);
    const title = `${store.cliente || 'XpaceOS'} // ${label} // ${ad.product || 'Publicidad'}`;
    return {
      target: t,
      label,
      url,
      title,
      headline: getTargetedHeadline(ad, t) || segmentedHeadline(ad),
      offer: getTargetedOffer(ad, t) || segmentedOffer(ad),
      cta: ad.cta || DEFAULTS.publicidad.cta,
      source: ad.source || DEFAULTS.publicidad.source,
      hasBaseImage: !!(adBaseImage && adBaseImage.dataUrl),
      baseImageName: adBaseImage && adBaseImage.name ? adBaseImage.name : '',
      // Prompt listo para IA (para usar en /crear/ Marketing o modelos externos)
      promptForAI: `Publicidad para ${label}. Producto: ${ad.product}. ${ad.context || ''}. Oferta: ${getTargetedOffer(ad, t)}. Estilo: ${ad.style || ''}. ${t.visual || ''} ${t.tone ? 'Tono: ' + t.tone : ''}. Alta calidad, cinematográfico, matrix retail neon, texto legible alto contraste, composición hero del producto.`,
    };
  }

  function setAudienceSegment(segment, opts = {}) {
    const normalized = normalizeAudienceSegment(segment);
    const store = loadStore();
    store.publicidad = { ...DEFAULTS.publicidad, ...(store.publicidad || {}), segment: normalized };
    if (opts.confidence !== undefined) store.publicidad.confidence = String(opts.confidence);
    if (opts.source) store.publicidad.source = String(opts.source);
    saveStore(store);
    updateSegmentedAdUi();
    if (opts.autoplay) playPublicidad();
  }

  function updateSegmentedAdUi() {
    const { ad } = currentAdData();
    document.querySelectorAll('[data-ad-segment]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.adSegment === ad.segment));
    });
    const dot = document.getElementById('adSignalDot');
    if (dot) dot.dataset.segment = ad.segment;
    const label = document.getElementById('adSignalLabel');
    if (label) label.textContent = AUDIENCE_LABELS[ad.segment] || AUDIENCE_LABELS.neutral;
    const meta = document.getElementById('adSignalMeta');
    if (meta) meta.textContent = `fuente: ${ad.source || 'Simulador local'} · confianza ${ad.confidence || '0.64'}`;
    const sourceSelect = document.getElementById('ad-source');
    if (sourceSelect && [...sourceSelect.options].some((option) => option.value === ad.source)) {
      sourceSelect.value = ad.source;
    }
  }

  function playPublicidad() {
    const { store, ad } = currentAdData();
    const targets = getEffectiveTargets(ad);
    const variants = targets.map((t) => targetVariantData(store, ad, t));
    const selectedLabel = getTargetLabel({ gender: ad.segment === 'male' ? 'hombre' : ad.segment === 'female' ? 'mujer' : 'todos', ageBand: 'todos' });

    const plan = {
      baseImage: adBaseImage ? { name: adBaseImage.name, type: adBaseImage.type } : null,
      source: ad.source,
      screen: ad.screen,
      privacy: ad.privacy,
      mode: ad.mode || 'batch',
      targets: targets.map(t => ({ id: t.id, label: getTargetLabel(t), gender: t.gender, ageBand: t.ageBand, persona: t.persona })),
      variants: variants.map((v) => ({
        label: v.label,
        headline: v.headline,
        offer: v.offer,
        cta: v.cta,
        promptForAI: v.promptForAI,
      })),
    };

    const count = variants.length;
    showPlayer(`
      <div class="player-card segmented-player">
        <div class="player-head">▶ PUBLICIDAD CON TARGET · ${count} variante${count === 1 ? '' : 's'} · ${ad.source || 'batch'}</div>
        <div class="segmented-variants">
          ${variants.map((variant) => `
            <article class="segmented-variant${variant.label === selectedLabel ? ' selected' : ''}" data-target-id="${variant.target.id || ''}">
              <div class="segmented-variant-head">
                <strong>${variant.label}</strong>
                <span>${variant.hasBaseImage ? 'base image' : 'creative shell'}</span>
              </div>
              <div class="player-img-wrap segmented-preview">
                <img class="player-img" src="${variant.url}" alt="Creatividad ${variant.label}" data-pixer-title="${escAttr(variant.title)}">
              </div>
              <div class="segmented-variant-meta">${(variant.headline + ' · ' + variant.offer).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
              <div class="target-prompt-hint" title="Prompt optimizado para modelos de imagen/video">📋 Prompt IA listo</div>
            </article>
          `).join('')}
        </div>
        <pre class="player-body">${JSON.stringify(plan, null, 2).replace(/</g,'&lt;')}</pre>
        <small class="player-foot">// Variantes generadas para targets definidos (género + edad + persona). Haz clic en una para activar. Copia los prompts para usar en /crear/ (formato Marketing) o modelos externos.</small>
      </div>`);

    document.querySelectorAll('[data-target-id]').forEach((card) => {
      card.addEventListener('click', () => {
        document.querySelectorAll('[data-target-id]').forEach((node) => node.classList.remove('selected'));
        card.classList.add('selected');
        // Activar señal simulada correspondiente (para live mode)
        const id = card.dataset.targetId;
        // Buscar el target y simular segment aproximado
        const t = targets.find(x => x.id === id) || {};
        const seg = t.gender === 'hombre' ? 'male' : t.gender === 'mujer' ? 'female' : 'neutral';
        setAudienceSegment(seg, { source: ad.source || 'Target batch', autoplay: false });
      });
    });
  }

  function bindSegmentedAds() {
    if (document.body.dataset.page !== 'publicidad') return;
    bindPublicidadImageUpload();
    bindPublicidadTargets();
    const params = new URLSearchParams(location.search);
    const incoming = params.get('segment') || params.get('audience');
    if (incoming) {
      setAudienceSegment(incoming, {
        confidence: params.get('confidence') || undefined,
        source: params.get('source') || 'XpaceOS URL signal',
      });
    }
    document.querySelectorAll('[data-ad-segment]').forEach((button) => {
      button.addEventListener('click', () => setAudienceSegment(button.dataset.adSegment, { source: 'Manual operator' }));
    });
    document.getElementById('adSimulatePass')?.addEventListener('click', () => {
      const seq = ['male', 'female', 'neutral'];
      const current = currentAdData().ad.segment;
      const next = seq[(seq.indexOf(current) + 1) % seq.length] || 'neutral';
      setAudienceSegment(next, { confidence: (0.68 + Math.random() * 0.24).toFixed(2), source: 'Simulador local', autoplay: true });
    });
    window.ADMIRA_SEGMENTED_AD = {
      setAudience: ({ segment, confidence, source, autoplay } = {}) => setAudienceSegment(segment, { confidence, source: source || 'XpaceOS LiveCam', autoplay: autoplay !== false }),
      render: playPublicidad,
    };
    window.addEventListener('message', (event) => {
      const data = event.data || {};
      if (data.type === 'xpaceos:audience-segment') {
        setAudienceSegment(data.segment, { confidence: data.confidence, source: data.source || 'XpaceOS LiveCam', autoplay: data.autoplay !== false });
      }
    });
    try {
      const bc = new BroadcastChannel('xpaceos-audience');
      bc.addEventListener('message', (event) => {
        const data = event.data || {};
        if (data.segment) setAudienceSegment(data.segment, { confidence: data.confidence, source: data.source || 'XpaceOS LiveCam', autoplay: data.autoplay !== false });
      });
    } catch {}
    bindAdmiraCampaign();
    updateSegmentedAdUi();
  }

  // === CREAR CAMPAÑA · handoff desde admira.app (fase 2) ===
  // admira.app abre publicidad.html?from=admira&product=&segmentation=&combos=
  // → construimos UN target por cada combinación de los criterios del circuito
  // y, al generar, sacamos UNA versión IA por target, publicada al Stock
  // etiquetada por su segmento (audience/edad/franja/emplazamiento).
  const ADM_AGE_TO_BAND = { nino:'18-24', joven:'18-24', adulto:'35-44', senior:'55+', vejez:'55+' };
  // Dimensiones que generan versiones (mismo orden que admira.app): género × edad × franja × contexto.
  const ADM_DIM_ORDER = ['genders','ages','temporales','contextuales','timeSlots','placements'];
  const ADM_LABELS = {
    genders:{hombre:'Hombre',mujer:'Mujer'}, ages:{nino:'Niño',joven:'Joven',adulto:'Adulto',senior:'Senior',vejez:'Vejez'},
    temporales:{manana:'Mañana',tarde:'Tarde',noche:'Noche'}, contextuales:{exterior:'Exterior',interior:'Interior'},
    timeSlots:{manana:'Mañana',mediodia:'Mediodía',tarde:'Tarde',noche:'Noche'}, placements:{exterior:'Exterior',interior:'Interior'},
  };
  // Tipología + Data-Driven = CONTEXTO compartido (no multiplica): enriquece prompt y tags.
  const ADM_CTX_LABELS = {
    tipologia:{supermercados:'supermercados',estancos:'estancos',bancos:'bancos',gimnasios:'gimnasios',mupi:'MUPI',correos:'Correos',transporte:'transporte',retail:'retail',moda:'moda'},
    datadriven:{clima:'clima',trafico:'tráfico',moviles:'móviles',inventario:'inventario de tienda'},
  };
  function admCombos(seg) {
    const dims = ADM_DIM_ORDER.map(k => [k, Array.isArray(seg && seg[k]) ? seg[k] : []]).filter(([, v]) => v.length);
    let combos = [{}];
    dims.forEach(([k, vals]) => { const n = []; combos.forEach(c => vals.forEach(v => n.push({ ...c, [k]: v }))); combos = n; });
    return combos;
  }
  function admComboLabel(c) {
    return ADM_DIM_ORDER.filter(k => c[k]).map(k => (ADM_LABELS[k] && ADM_LABELS[k][c[k]]) || c[k]).join(' · ');
  }
  // Extrae el contexto (tipología/data-driven/hora/pases) del parámetro ?content=.
  function admContext(content) {
    const arr = k => Array.isArray(content && content[k]) ? content[k] : [];
    const tipologia = arr('tipologia').map(v => ADM_CTX_LABELS.tipologia[v] || v);
    const datadriven = arr('datadriven').map(v => ADM_CTX_LABELS.datadriven[v] || v);
    const phrases = [];
    if (tipologia.length) phrases.push(`pensado para puntos de ${tipologia.join(', ')}`);
    if (datadriven.length) phrases.push(`con creatividad sensible a ${datadriven.join(', ')}`);
    return { tipologia, datadriven, hora: (content && content.hora) || '', pases: (content && content.pases) || '', promptSuffix: phrases.join('; '), tags: [...tipologia, ...datadriven] };
  }
  function bindAdmiraCampaign() {
    const params = new URLSearchParams(location.search);
    if (params.get('from') !== 'admira') return;
    let seg = {}; try { seg = JSON.parse(params.get('segmentation') || '{}'); } catch {}
    let content = {}; try { content = JSON.parse(params.get('content') || '{}'); } catch {}
    const ctx = admContext(content);
    const product = (params.get('product') || '').trim();
    const combos = admCombos(seg);
    if (!product || !combos.length) return;
    // Construir targets desde los combos y persistirlos. La franja sale de
    // `temporales` (nuevo panel) o `timeSlots` (legado); el contexto, de `contextuales`/`placements`.
    const targets = combos.map((c, i) => {
      const timeSlot = c.temporales || c.timeSlots || '';
      const placement = c.contextuales || c.placements || '';
      return {
        id: 'adm-' + i,
        gender: c.genders || 'todos',
        ageBand: ADM_AGE_TO_BAND[c.ages] || 'todos',
        persona: [timeSlot && (ADM_LABELS.temporales[timeSlot] || ADM_LABELS.timeSlots[timeSlot]), placement && (ADM_LABELS.contextuales[placement] || ADM_LABELS.placements[placement])].filter(Boolean).join(' · '),
        label: admComboLabel(c),
        offer: product,
        _seg: { audience: c.genders === 'hombre' ? 'm' : c.genders === 'mujer' ? 'f' : 'all', age: c.ages || '', timeSlot, placement },
        _ctx: ctx,
      };
    });
    const store = loadStore();
    store.publicidad = { ...(store.publicidad || {}), targets, campaign: params.get('campaign') || product, product, mode: 'campaign', context: ctx };
    saveStore(store);
    const ctxLine = [ctx.tipologia.join(', '), ctx.datadriven.join(', '), ctx.hora && ('hora ' + ctx.hora), ctx.pases && (ctx.pases + ' pases')].filter(Boolean).join(' · ');
    if (typeof renderTargetsList === 'function') renderTargetsList();
    // Banner + botón de generación batch
    const host = document.querySelector('.segmented-layout') || document.querySelector('main') || document.body;
    let banner = document.getElementById('admCampaignBanner');
    if (!banner) { banner = document.createElement('div'); banner.id = 'admCampaignBanner'; host.insertBefore(banner, host.firstChild); }
    banner.style.cssText = 'background:linear-gradient(90deg,rgba(120,243,255,.1),rgba(255,216,102,.08));border:1px solid rgba(120,243,255,.35);border-radius:10px;padding:12px 14px;margin:0 0 12px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap';
    banner.innerHTML = `<div><b style="color:#ffd866">Campaña desde Admira:</b> ${product} · <b>${combos.length}</b> versiones (una por segmento del circuito)${ctxLine ? `<div style="font-size:11.5px;color:#9ad8ff;margin-top:3px">Contexto en todas: <span style="color:#ffd866">${ctxLine}</span></div>` : ''}</div>
      <button type="button" id="admGenBtn" class="btn play" style="white-space:nowrap">✨ GENERAR ${combos.length} VERSIONES → STOCK</button>
      <div id="admGenProgress" style="flex-basis:100%;font-size:12px;color:#9effa0"></div>`;
    document.getElementById('admGenBtn').addEventListener('click', () => generateAdmiraCampaign(targets, store.publicidad.campaign));
  }
  async function generateAdmiraCampaign(targets, campaign) {
    const btn = document.getElementById('admGenBtn');
    const prog = document.getElementById('admGenProgress');
    if (btn) { btn.disabled = true; }
    let ok = 0, fail = 0, lastErr = '';
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (prog) prog.textContent = `Generando ${i + 1}/${targets.length} · ${t.label}…  (✓${ok} ✗${fail})`;
      const ctxSuffix = (t._ctx && t._ctx.promptSuffix) ? ' ' + t._ctx.promptSuffix.charAt(0).toUpperCase() + t._ctx.promptSuffix.slice(1) + '.' : '';
      const prompt = `Anuncio publicitario de ${t.offer} dirigido a: ${t.label}.${ctxSuffix} Estilo retail premium, composición limpia, llamada a la acción clara, alta calidad fotográfica, sin texto ilegible.`;
      try {
        const r = await paidFetch(XAI_WORKER_URL + '/xai/image', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, model: 'grok-imagine-image', b64: true }),
        });
        const d = await r.json().catch(() => ({}));
        // /xai/image (grok-imagine) responde { data:[{ b64_json, mime }] }
        const first = d && d.data && d.data[0];
        const b64 = first && first.b64_json;
        if (!r.ok || !b64) throw new Error((d && d.error && (d.error.message || JSON.stringify(d.error))) || 'sin imagen');
        const imgMime = (first && first.mime) || 'image/jpeg';
        const pr = await fetch(STOCK_PUBLISH_URL, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'image', motor: 'Admira Studio · Campaña segmentada', prompt,
            title: `${t.offer} · ${t.label}`, mime: imgMime, base64: b64,
            tags: ['campaña', t.offer, t._seg.audience, t._seg.age, t._seg.timeSlot, t._seg.placement, ...((t._ctx && t._ctx.tags) || [])].filter(Boolean),
            audience: t._seg.audience,
            segmentation: { audiences: [t._seg.audience], ageBuckets: [t._seg.age].filter(Boolean), timeSlots: [t._seg.timeSlot].filter(Boolean), typologies: [t._seg.placement, ...((t._ctx && t._ctx.tipologia) || [])].filter(Boolean), dataSignals: ((t._ctx && t._ctx.datadriven) || []) },
            campaign,
          }),
        });
        const pj = await pr.json().catch(() => ({}));
        if (pj.ok) ok++; else { fail++; if (!lastErr) lastErr = 'publish: ' + (pj.error || pr.status); }
      } catch (e) { fail++; if (!lastErr) lastErr = String(e.message || e); }
    }
    if (prog) prog.textContent = (ok ? '✅' : '⚠️') + ` Campaña: ${ok} versiones en el Stock` + (fail ? ` · ${fail} fallidas` : '') + (fail && lastErr ? ` (${lastErr.slice(0, 90)})` : '') + (ok ? '. Vuelve a admira.app para venderlas por segmento.' : '');
    if (btn) btn.disabled = false;
    if (typeof showToast === 'function') showToast(`${ok} versiones publicadas al Stock`);
  }

  // === UI para Targets (nuevo modelo de Publicidad con Target) ===
  function renderTargetsList() {
    const container = document.getElementById('targetsList');
    if (!container) return;
    const { ad } = currentAdData();
    const targets = ad.targets || [];

    if (targets.length === 0) {
      container.innerHTML = `<div style="opacity:.6;font-size:12px;padding:6px 8px;border:1px dashed var(--line);">Sin targets definidos. Usa los presets rápidos o "+ Añadir target". Se generarán variantes para cada uno.</div>`;
      return;
    }

    container.innerHTML = targets.map((t, idx) => `
      <div class="target-card" data-tid="${t.id}">
        <header>
          <span>${t.label || getTargetLabel(t)}</span>
          <button type="button" class="btn-mini danger" data-del="${t.id}">✕</button>
        </header>
        <div class="t-meta">
          <select data-tid="${t.id}" data-field="gender">
            ${GENDERS.map(g => `<option value="${g}" ${t.gender===g?'selected':''}>${g}</option>`).join('')}
          </select>
          <select data-tid="${t.id}" data-field="ageBand">
            ${AGE_BANDS.map(a => `<option value="${a}" ${t.ageBand===a?'selected':''}>${a}</option>`).join('')}
          </select>
        </div>
        <div class="t-row">
          <input data-tid="${t.id}" data-field="persona" placeholder="persona / interés" value="${t.persona || ''}" />
          <input data-tid="${t.id}" data-field="label" placeholder="etiqueta" value="${t.label || ''}" />
        </div>
        <div class="t-row">
          <input data-tid="${t.id}" data-field="offer" placeholder="oferta específica" value="${t.offer || ''}" style="grid-column:1/-1" />
        </div>
        <div class="t-actions">
          <button type="button" class="btn-mini" data-apply="${t.id}">Aplicar señal</button>
        </div>
      </div>
    `).join('');

    // Wire events for this render
    container.querySelectorAll('select, input').forEach(el => {
      el.addEventListener('change', (e) => {
        const tid = el.dataset.tid;
        const field = el.dataset.field;
        const { store, ad: curAd } = currentAdData();
        const ts = (curAd.targets || []).map(tt => tt.id === tid ? { ...tt, [field]: el.value } : tt);
        store.publicidad = { ...(store.publicidad || {}), targets: ts };
        saveStore(store);
        // re-render to keep in sync
        renderTargetsList();
      });
    });

    container.querySelectorAll('[data-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.del;
        const { store, ad: curAd } = currentAdData();
        const ts = (curAd.targets || []).filter(tt => tt.id !== tid);
        store.publicidad = { ...(store.publicidad || {}), targets: ts };
        saveStore(store);
        renderTargetsList();
      });
    });

    container.querySelectorAll('[data-apply]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.apply;
        const { ad: curAd } = currentAdData();
        const t = (curAd.targets || []).find(tt => tt.id === tid);
        if (!t) return;
        const seg = t.gender === 'hombre' ? 'male' : t.gender === 'mujer' ? 'female' : 'neutral';
        setAudienceSegment(seg, { source: 'Target selector', autoplay: false });
      });
    });
  }

  function addTargetFromPreset(preset) {
    const { store, ad: curAd } = currentAdData();
    const t = makeTarget(preset);
    const existing = curAd.targets || [];
    store.publicidad = { ...(store.publicidad || {}), targets: [...existing, t] };
    saveStore(store);
    renderTargetsList();
  }

  function addEmptyTarget() {
    const { store, ad: curAd } = currentAdData();
    const t = makeTarget({ gender: 'todos', ageBand: 'todos', persona: '', label: 'Nuevo target' });
    const existing = curAd.targets || [];
    store.publicidad = { ...(store.publicidad || {}), targets: [...existing, t] };
    saveStore(store);
    renderTargetsList();
  }

  function bindPublicidadTargets() {
    if (document.body.dataset.page !== 'publicidad') return;

    // Seed demo targets on first visit to the publicidad page (great onboarding for "creación con Target")
    const store = loadStore();
    if (!store.publicidad || !Array.isArray(store.publicidad.targets) || store.publicidad.targets.length === 0) {
      store.publicidad = {
        ...(store.publicidad || DEFAULTS.publicidad),
        targets: [
          makeTarget({ gender: 'hombre', ageBand: '25-34', persona: 'tech-urbano', label: 'Hombres 25-34 Tech' }),
          makeTarget({ gender: 'mujer', ageBand: '25-34', persona: 'profesional', label: 'Mujeres 25-34 Profesional' }),
          makeTarget({ gender: 'todos', ageBand: '18-24', persona: 'joven', label: 'Jóvenes 18-24 Unisex' }),
        ],
        mode: 'batch',
      };
      saveStore(store);
    }

    // Render presets
    const presetsWrap = document.getElementById('targetPresets');
    if (presetsWrap) {
      presetsWrap.innerHTML = TARGET_PRESETS.map((p, i) => `
        <button type="button" class="btn" data-preset="${i}" style="padding:3px 8px;font-size:11px">${p.label}</button>
      `).join('');
      presetsWrap.querySelectorAll('[data-preset]').forEach(b => {
        b.addEventListener('click', () => {
          const idx = parseInt(b.dataset.preset, 10);
          addTargetFromPreset(TARGET_PRESETS[idx]);
        });
      });
    }

    // Main add button (there may be two)
    const addBtns = [document.getElementById('addTargetBtn'), document.getElementById('addTargetBtn2')].filter(Boolean);
    addBtns.forEach(btn => btn.addEventListener('click', addEmptyTarget));

    // Initial render
    renderTargetsList();

    // Re-render when store changes from other parts
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) renderTargetsList();
    });
  }

  function bindPlay(page) {
    const btn = document.getElementById('playOutput');
    if (!btn) return;
    const map = {
      audio: playAudio,
      musica: playMusica,
      imagenes: playImagenes,
      video: playVideo,
      plataforma: playPlataforma,
      publicidad: playPublicidad,
    };
    const fn = map[page];
    if (!fn) { btn.hidden = true; return; }
    const labels = {
      audio: '🎙️ CREAR MEGAFONÍA',
      musica: '🎵 CREAR MÚSICA',
      imagenes: (document.documentElement.lang === 'en') ? '✨ CREATE IMAGE' : '✨ CREAR IMAGEN',
      video: '✨ CREAR VÍDEO',
      plataforma: '▶ REPRODUCIR TODO DE NUEVO',
      publicidad: '✨ REGENERAR ANUNCIO',
    };
    btn.addEventListener('click', () => {
      fn();
      const lbl = btn.querySelector('.play-label');
      if (lbl) lbl.textContent = labels[page] || '▶ REPRODUCIR DE NUEVO';
    });
  }

  // Genera letras con Gemini 2.5 Flash vía worker
  function bindGenLyrics() {
    const btn = document.getElementById('genLyrics');
    const ta = document.getElementById('m-letra');
    if (!btn || !ta) return;
    btn.addEventListener('click', async () => {
      const store = loadStore();
      const brief = { ...(store.musica || {}), cliente: store.cliente };
      const idioma = (store.audio && store.audio.idioma) ? (LANG_MAP[store.audio.idioma] || 'es-ES').split('-')[0] : 'es';
      const oldLabel = btn.textContent;
      btn.textContent = '⏳ generando...';
      btn.disabled = true;
      ta.value = '// generando letra con Gemini 2.5 Flash...';
      try {
        const r = await paidFetch(ELEVEN_WORKER_URL + '/llm/lyrics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ brief, idioma }),
        });
        const data = await r.json();
        if (!r.ok || !data.text) {
          ta.value = '// ERROR: ' + JSON.stringify(data).slice(0, 400);
        } else {
          ta.value = data.text;
          // Persistir
          const s = loadStore();
          setNested(s, 'musica.letra', data.text);
          saveStore(s);
          showToast('Letra generada');
        }
      } catch (e) {
        ta.value = '// ERROR: ' + String(e);
      } finally {
        btn.textContent = oldLabel;
        btn.disabled = false;
      }
    });
  }

  // ─── Stock público (R2 vía worker pixer-eleven) ─────────────────
  // Contract esperado:
  //   POST /stock/publish  → body { type, motor, prompt, costEst, mime?,
  //                                  base64? | sourceUrl?, thumbnail? }
  //     → { ok: true, id, url, createdAt }
  //   GET  /stock/list?type=&motor=&limit=&cursor=
  //     → { items: [{ id, type, motor, prompt, costEst, url, thumbnail, createdAt }], cursor? }
  const STOCK_PUBLISH_URL = ELEVEN_WORKER_URL + '/stock/publish';
  const STOCK_LIST_URL    = ELEVEN_WORKER_URL + '/stock/list';

  // [STOCK-PARTES-INICIO] (test/stock-subida-partes-callers.test.mjs ejecuta este trozo y publishToStock)
  // ─── SUBIDA POR PARTES (Carlos, 9-oct-2026) ────────────────────────────────
  // Un fichero en base64 dentro del JSON de /stock/publish se come la memoria del Worker: desde
  // unos 40 MB respondía 503 «Worker exceeded resource limits» (y el borde corta en 100 MB). Por
  // encima de 8 MB el fichero sube CRUDO y en trozos con el mismo cliente que el Adaptador
  // (adaptaciones/stock-publish.mjs · uploadInParts: 2 trozos a la vez, reintentos y abort) por el
  // proxy del propio dominio, /stock-upload/* y después /stock-publish con r2Staged. Así funciona
  // igual en admira.studio, en admira.studio y en los previews. Lo pequeño sigue en base64 directo al
  // Worker, como siempre. Sustituye a la subida por partes directa al Worker (28-ago), que solo
  // entraba por encima de 70 MB.
  const STOCK_PARTES_PUBLISH_URL = '/stock-publish';
  const STOCK_PARTES_MOTORES = ['local', 'yt-dlp'];        // ficheros locales e importaciones por URL
  const STOCK_PARTES_MAX = 2 * 1024 * 1024 * 1024;         // tope del Worker (STOCK_STAGED_MAX): caben episodios
  const STOCK_PARTES_DESDE = 8 * 1024 * 1024;              // = PARTS_THRESHOLD del cliente; aquí solo para los textos
  // {key, mime} si el fichero se ha subido por partes; null si va por el camino de siempre (pequeño,
  // sin fichero en el navegador o de otro motor). Si la subida por partes falla, lanza el motivo.
  async function subirPorPartesSiToca(meta, opts, btn) {
    if (!STOCK_PARTES_MOTORES.includes(meta.motor) || !['video', 'audio', 'image'].includes(meta.type)) return null;
    let blob = meta.blob || null;
    if (!blob && meta.url && meta.url.startsWith('blob:')) {
      try { blob = await (await fetch(meta.url)).blob(); } catch (_) { return null; }
    }
    if (!blob) return null;
    let cliente;
    try { cliente = await import('/adaptaciones/stock-publish.mjs'); } catch (_) { return null; }
    if (blob.size <= cliente.PARTS_THRESHOLD) return null;
    if (blob.size > STOCK_PARTES_MAX) {
      throw new Error(`pesa ${(blob.size / 1048576).toFixed(0)} MB y el tope del Stock es ${STOCK_PARTES_MAX / 1048576} MB`);
    }
    const mime = String(meta.mime || blob.type || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    const up = await cliente.uploadInParts(blob, {
      motor: meta.motor, type: meta.type, mime,
      onProgress: (hecho, total) => {
        if (opts && opts.onProgress) opts.onProgress(hecho, total);
        if (btn) btn.textContent = `⏳ subiendo… ${Math.floor(hecho / total * 100)} %`;
      },
    });
    if (!up.ok) {
      throw new Error(up.error === 'no-existe' || up.error === 'HTTP 404'
        ? 'este sitio no tiene la subida por partes (/stock-upload); mientras tanto: scripts/stock-subir.py'
        : 'subida por partes: ' + up.error);
    }
    if (btn) btn.textContent = '⏳ publicando…';
    return { key: up.key, mime };
  }
  // [STOCK-PARTES-FIN]

  // ⬇ DESCARGAR A ESTE ORDENADOR
  // Antes esto era `<a href="https://…" download>`: el atributo `download` lo
  // ignoran los navegadores cuando el href es de otro origen, así que el clic
  // NO guardaba nada — abría el mp4 en una pestaña. Y las imágenes generadas no
  // tenían ni botón. Ahora lo hace /assets/descarga-local.js (fetch → blob →
  // objectURL, que ya es same-origin) con un nombre de fichero legible.
  function downloadBtnHTML(meta, label) {
    const m = meta || {};
    const lite = {
      type: m.type || '',
      motor: m.motor || '',
      title: String(m.title || m.prompt || '').slice(0, 140),
      mime: m.mime || '',
      // Las data: URL (Imagen/Gemini devuelve base64) pesan megas: no caben en un
      // atributo. Se leen del propio <img>/<video> de la tarjeta al pulsar.
      url: /^data:/.test(String(m.url || '')) ? '' : (m.url || ''),
    };
    const json = JSON.stringify(lite).replace(/'/g, '&#39;');
    return `<button type="button" class="btn download-btn" data-download-meta='${json}' title="Guarda el fichero en este ordenador con un nombre legible">⬇ ${label || 'Descargar'}</button>`;
  }

  // Fichero de la tarjeta en la que vive el botón (para las data: URL y para los
  // resultados con varias versiones, donde cada una tiene su propio media).
  function downloadSrcNear(btn) {
    const card = btn.closest('.music-result-item, .image-gallery-item, .compare-cell, .player-card, .cmp-cell') || document;
    const el = card.querySelector('img.player-img, video, audio, img');
    return el ? (el.currentSrc || el.src || '') : '';
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('.download-btn');
    if (!b) return;
    e.preventDefault();
    let meta = {};
    try { meta = JSON.parse(b.dataset.downloadMeta || '{}'); } catch {}
    const url = meta.url || downloadSrcNear(b);
    if (!url) { showToast('❌ no hay fichero que descargar'); return; }
    const DL = window.PixeriaDescarga;
    if (!DL) { window.open(url, '_blank', 'noopener'); return; }  // sin el módulo, lo de siempre
    DL.item({ type: meta.type, title: meta.title, mime: meta.mime, url });
  });

  // ─── Etiquetas al importar y al crear (Carlos, 7-oct-2026) ─────────────── [ETIQUETAS-INICIO]
  // Un campo de etiquetas en la ventana de importar y otro junto a «Publicar en Stock» de todo lo que se crea
  // (locución, música, imagen, vídeo). La etiqueta del cliente (#starbucks) decide quién ve la pieza; la de un
  // centro o una pantalla (#starbucks_paseodegracia_103_pantalla1) la emite sola allí.
  // Se separan con comas (así una etiqueta puede llevar espacios) o, sin comas, con espacios; «#» siempre separa.
  function parseEtiquetas(texto) {
    const t = String(texto == null ? '' : texto).replace(/[\n;]+/g, ',');
    // A title occupies the rest of its hashtag, including spaces.
    const partes = /#(?:t[ií]tulo|title)[:=]/i.test(t)
      ? t.split(/[,#]/).flatMap(part => /^(?:t[ií]tulo|title)[:=]/i.test(part.trim()) ? [part] : part.trim().split(/\s+/))
      : (t.includes(',') ? t.split(',') : t.split(/\s+/)).flatMap(p => p.split('#'));
    const out = [];
    for (const p of partes) {
      const e = p.trim().replace(/^[#·.\s]+|[#·.\s]+$/g, '').slice(0, 80);
      if (e && !out.some(x => x.toLowerCase() === e.toLowerCase())) out.push(e);
    }
    return out.slice(0, 22);
  }
  // Con un cliente activo (cuenta asignada, «ver como» o /marca) su etiqueta va por delante: lo que sube es suyo.
  function etiquetasSugeridas() {
    try {
      const PC = window.PixeriaCliente;
      if (PC && PC.listo && PC.listo() && !PC.esDefecto()) { const a = PC.actual(); if (a && a.id && a.id !== 'sin-cliente') return '#' + a.id + ' '; }
    } catch (_) {}
    return '';
  }
  // [ETIQUETAS-FIN]
  const ETIQ_EN = document.documentElement.lang === 'en';
  const ETIQ_PISTA = ETIQ_EN ? '#tags · #client · #venue or #screen to air it there' : '#etiquetas · #cliente · #centro o #pantalla para emitir allí';
  const ETIQ_AYUDA = ETIQ_EN
    ? 'Tags for this piece, separated by commas or spaces. The client tag (#starbucks) decides who sees it; a venue or screen tag (#starbucks_paseodegracia_103_pantalla1) airs it there automatically.'
    : 'Etiquetas de esta pieza, separadas por comas o espacios. La del cliente (#starbucks) decide quién la ve; la de un centro o una pantalla (#starbucks_paseodegracia_103_pantalla1) la emite sola allí.';
  function pubTagsHTML(compacto) {
    return `<input type="text" class="pub-tags" maxlength="400" autocomplete="off" spellcheck="false" value="${escAttr(etiquetasSugeridas())}" placeholder="${escAttr(ETIQ_PISTA)}" title="${escAttr(ETIQ_AYUDA)}" aria-label="${ETIQ_EN ? 'Tags' : 'Etiquetas'}" style="display:block;width:100%;box-sizing:border-box;margin:6px 0 4px;padding:${compacto ? '5px 7px' : '8px 10px'};border:1px solid var(--line-bright);border-radius:0;background:rgba(0,0,0,.55);color:var(--ink);font:inherit;font-size:${compacto ? 11 : 12}px">`;
  }
  // El campo de etiquetas de la ventana de importar se crea aquí: la ventana está copiada en 16 páginas.
  function campoEtiquetasImport() {
    let campo = document.getElementById('import-tags');
    const comentario = document.getElementById('import-comment');
    if (!campo && comentario) {
      const caja = document.createElement('div');
      caja.className = 'field';
      caja.innerHTML = `<label for="import-tags">${ETIQ_EN ? 'Tags' : 'Etiquetas'} <small style="color:var(--muted);font-weight:400;letter-spacing:0;text-transform:none">(${ETIQ_EN ? 'optional · client, venue or screen' : 'opcional · cliente, centro o pantalla'})</small></label><input type="text" id="import-tags" maxlength="400" autocomplete="off" spellcheck="false" placeholder="${escAttr(ETIQ_PISTA)}" title="${escAttr(ETIQ_AYUDA)}">`;
      (comentario.closest('.field') || comentario).insertAdjacentElement('afterend', caja);
      campo = caja.querySelector('input');
      // Vista previa: las etiquetas que hacen algo (traducir, cápsula, pilar, clasificar) salen en negrita.
      const vista = document.createElement('div');
      vista.className = 'imp-tags-preview'; vista.style.cssText = 'margin-top:6px;display:flex;flex-wrap:wrap;gap:6px;font-size:12px';
      campo.insertAdjacentElement('afterend', vista);
      const pinta = () => import('/assets/etiquetas-funcionales.mjs?v=20261221-palacio-01-05').then(m => {
        vista.innerHTML = parseEtiquetas(campo.value).map(t => { const c = m.tagChip(t);
          return `<span class="stock-tag${c.cls ? ' ' + c.cls : ''}"${c.title ? ` title="${escAttr(c.title)}"` : ''} style="${c.cls === 'stock-tag-fn' ? 'font-weight:700' : ''}">#${escAttr(t)}</span>`; }).join('');
      }).catch(() => {});
      campo.addEventListener('input', pinta);
    }
    return campo;
  }
  // The installed 1.0.1 already sends tags/comments. A newly imported video
  // capsule can request Spanish subtitles on the web without updating Chrome.
  function capsuleImportTags(tags, comment, type) {
    const norm = t => String(t).trim().replace(/^#+/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const effective = [...tags, ...(String(comment || '').match(/#[\p{L}\p{N}_-]+/gu) || [])].map(norm);
    if (type !== 'video' || !effective.some(t => ['capsula', 'capsulas', 'capsule', 'capsules'].includes(t))
      || effective.some(t => ['subtitulos-es', 'subtitular-es', 'subtitles-en', 'subtitle-en', 'sin-subtitulos'].includes(t))) return tags;
    // Up to ten user tags plus this explicit destination fit the Stock limit of
    // twelve. Keep every user tag; this processing tag must survive classification.
    return ['subtitulos-es', ...tags];
  }
  // Encargo #8088 (Carlos, 2-dic-2026): el hashtag de DESTINO del Win95 (#winamp, #AdmiraMediaPlayer,
  // #WindowsMediaPlayer, #win95 y los alias #admirador / #admira-media-player) se guarda aunque vaya en el
  // comentario o en el título, y va delante para que no lo recorte el tope de etiquetas del Stock (12).
  const DESTINO_TAG = { winamp: 'winamp', admiramediaplayer: 'AdmiraMediaPlayer', 'admira-media-player': 'AdmiraMediaPlayer',
    admira_media_player: 'AdmiraMediaPlayer', admirador: 'AdmiraMediaPlayer', windowsmediaplayer: 'WindowsMediaPlayer', win95: 'win95',
    palacioprensacallao: 'palacioPrensaCallao', fnaccallao: 'FnacCallao',
    palacioprensacallao01: 'palacioPrensaCallao01',
    palacioprensacallao02: 'palacioPrensaCallao02',
    palacioprensacallao03: 'palacioPrensaCallao03',
    palacioprensacallao04: 'palacioPrensaCallao04',
    palacioprensacallao05: 'palacioPrensaCallao05' };
  const TOPE_TAGS_STOCK = 22; // 12 → 22 (Carlos, 14-dic-2026)
  function destinoImportTags(tags, ...textos) {
    const key = t => String(t || '').trim().replace(/^#+/, '').toLowerCase();
    const dest = [];
    const add = t => { const d = DESTINO_TAG[key(t)]; if (d && !dest.includes(d)) dest.push(d); };
    (tags || []).forEach(add);
    for (const tx of textos) (String(tx || '').match(/#[\p{L}\p{N}_-]+/gu) || []).forEach(add);
    const resto = (tags || []).filter(t => !DESTINO_TAG[key(t)]);
    return [...dest, ...resto].slice(0, Math.max(TOPE_TAGS_STOCK, dest.length));
  }
  // Etiqueta de entreno (Carlos, 14-dic-2026): los vídeos que se importan para entrenar a un consejero llevan
  // #entreno<Nombre> (#entrenoJobs, #entrenoWoz…). Se añade sola si la importación trae #consejero<Nombre>,
  // #entreno<Nombre> o viene de «Entrenar consejero» del Win95. Misma tabla que assets/entreno-consejero.mjs.
  const ENTRENO_ALIAS = { silva: 'Silva', carlossilva: 'Silva', csilva: 'Silva', jobs: 'Jobs', stevejobs: 'Jobs', sjobs: 'Jobs',
    woz: 'Woz', wozniak: 'Woz', stevewozniak: 'Woz', swozniak: 'Woz', disney: 'Disney', waltdisney: 'Disney', wdisney: 'Disney',
    lucas: 'Lucas', georgelucas: 'Lucas', glucas: 'Lucas', buffett: 'Buffett', warrenbuffett: 'Buffett', wbuffett: 'Buffett',
    rams: 'Rams', dieterrams: 'Rams', drams: 'Rams', schultz: 'Schultz', howardschultz: 'Schultz', hschultz: 'Schultz',
    musk: 'Musk', elonmusk: 'Musk', elon: 'Musk', emusk: 'Musk', huang: 'Huang', jensenhuang: 'Huang', jensen: 'Huang', jhuang: 'Huang',
    lasseter: 'Lasseter', johnlasseter: 'Lasseter', jlasseter: 'Lasseter', ive: 'Ive', jonyive: 'Ive', jive: 'Ive',
    reynolds: 'Reynolds', ryanreynolds: 'Reynolds', rreynolds: 'Reynolds', murati: 'Murati', miramurati: 'Murati', mira: 'Murati', mmurati: 'Murati' };
  const ENTRENO_HASHTAG = { csilva: 'Silva', sjobs: 'Jobs', swozniak: 'Woz', wdisney: 'Disney', glucas: 'Lucas', wbuffett: 'Buffett', drams: 'Rams',
    hschultz: 'Schultz', emusk: 'Musk', jhuang: 'Huang', jlasseter: 'Lasseter', jive: 'Ive', rreynolds: 'Reynolds', mmurati: 'Murati' };
  const ENTRENO_PERSONA = { 'carlos silva': 'Silva', 'steve jobs': 'Jobs', 'steve wozniak': 'Woz', 'walt disney': 'Disney', 'george lucas': 'Lucas',
    'warren buffett': 'Buffett', 'dieter rams': 'Rams', 'howard schultz': 'Schultz', 'elon musk': 'Musk', 'jensen huang': 'Huang',
    'john lasseter': 'Lasseter', 'jony ive': 'Ive', 'ryan reynolds': 'Reynolds', 'mira murati': 'Murati' };
  function claveEntreno(t) { return String(t || '').trim().replace(/^#+/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function entrenoDeImportacion(tags, ...textos) {
    for (const t of (tags || []).map(claveEntreno)) {
      const m = t.match(/^(?:consejero|entreno)([a-z]+)$/);
      if (m && ENTRENO_ALIAS[m[1]]) return 'entreno' + ENTRENO_ALIAS[m[1]];
    }
    for (const texto of textos) {
      const s = String(texto || '');
      if (!/entrenar\s+consejero/i.test(s)) continue;
      for (const h of s.match(/#[\p{L}\p{N}_-]+/gu) || []) if (ENTRENO_HASHTAG[claveEntreno(h)]) return 'entreno' + ENTRENO_HASHTAG[claveEntreno(h)];
      for (const [persona, corto] of Object.entries(ENTRENO_PERSONA)) if (s.toLowerCase().includes(persona)) return 'entreno' + corto;
    }
    return '';
  }
  function etiquetasImport(type, title, originalTracks=false) {
    const campo = (document.getElementById('import-tags') || {}).value, comentario = document.getElementById('import-comment')?.value;
    const e = destinoImportTags(originalTracks ? parseEtiquetas(campo) : capsuleImportTags(parseEtiquetas(campo), comentario, type), campo, comentario, title);
    const extra = entrenoDeImportacion([...(e || []), ...parseEtiquetas(campo)], campo, comentario, title);
    if (extra && !e.some(t => claveEntreno(t) === claveEntreno(extra))) {
      if (e.length >= TOPE_TAGS_STOCK) e.pop();
      e.push(extra);
    }
    return e.length ? e : null;
  }

  function publishBtnHTML(meta) {
    const json = JSON.stringify(meta).replace(/'/g, '&#39;');
    return pubTagsHTML() + `<button type="button" class="btn publish-btn" data-publish-meta='${json}' title="Sube este asset al stock público (R2)">📌 PUBLICAR EN STOCK</button>`;
  }

  // Calidad (good/better/best) del asset según el badge del motor que lo creó.
  // Si no se reconoce el motor → 'good' por defecto.
  function motorQuality(motorStr) {
    const m = String(motorStr || '').toLowerCase();
    if (!m) return 'good';
    const entries = [];
    for (const sec of Object.values(MOTORES)) for (const o of sec) entries.push([String(o.id).toLowerCase(), String(o.badge || 'Good').toLowerCase()]);
    entries.sort((a, b) => b[0].length - a[0].length); // ids más específicos primero (nano-banana-pro antes que nano-banana)
    for (const [id, badge] of entries) {
      if (m === id || m.startsWith(id) || m.includes(id)) return ['good', 'better', 'best'].includes(badge) ? badge : 'good';
    }
    return 'good';
  }

  // [PUBLICAR-INICIO]
  // opts.onProgress(bytes, total): avance de la subida por partes (solo ficheros de más de 8 MB).
  async function publishToStock(meta, btn, opts = {}) {
    if (btn) { btn.disabled = true; btn.dataset.origLabel = btn.textContent; btn.textContent = '⏳ subiendo...'; }
    try {
      // Imágenes con URL externa (Nano Banana): captura el <img> ya mostrado a
      // base64 (CORS-safe) → evita el re-fetch servidor (referer) y la
      // re-generación no determinista. Publica EXACTAMENTE lo que se ve.
      if (btn && (meta.type === 'image' || meta.type === 'imagen') && meta.url
          && !meta.url.startsWith('data:') && !meta.url.startsWith('blob:')) {
        const card = btn.closest('.player-card, .compare-cell');
        const imgEl = card && card.querySelector('img.player-img, .compare-cell-img img, img');
        if (imgEl && imgEl.naturalWidth) {
          try {
            const cv = document.createElement('canvas');
            cv.width = imgEl.naturalWidth; cv.height = imgEl.naturalHeight;
            cv.getContext('2d').drawImage(imgEl, 0, 0);
            meta = Object.assign({}, meta, { url: cv.toDataURL('image/png'), mime: 'image/png' });
          } catch (_) { /* canvas tainted → seguirá por sourceUrl */ }
        }
      }
      // Música Suno: la URL del botón puede ser la de streaming (audiopipe, NO
      // descargable por el worker). Re-resolvemos a la URL final (cdn) por el id
      // del clip, esperando a que esté "complete" si hace falta.
      if (meta.type === 'music' && meta.clipId && (!meta.url || /audiopipe\.suno/.test(meta.url) || /streaming/.test(meta.url))) {
        for (let i = 0; i < 12; i++) {
          try {
            const sr = await fetch(SUNO_LOCAL_URL + '/status?ids=' + encodeURIComponent(meta.clipId));
            const arr = await sr.json();
            const c = Array.isArray(arr) ? arr.find(x => x.id === meta.clipId) : null;
            const fin = c && (c.video_url || (c.audio_url && /cdn\d?\.suno|\.mp3/.test(c.audio_url)));
            if (fin) { meta = Object.assign({}, meta, { url: c.video_url || c.audio_url, mime: c.video_url ? 'video/mp4' : 'audio/mpeg' }); break; }
          } catch (_) {}
          if (btn) btn.textContent = '⏳ esperando render… ' + (i + 1);
          await new Promise(r => setTimeout(r, 4000));
        }
      }
      const payload = {
        type: meta.type,
        motor: meta.motor,
        prompt: meta.prompt || '',
        title: meta.title || null,
        comment: meta.comment || null,
        tags: Array.isArray(meta.tags) ? meta.tags : null,
        costEst: meta.costEst || null,
        thumbnail: meta.thumbnail || null,
        quality: meta.quality || motorQuality(meta.motor),  // good/better/best (default good)
        ...(meta.searchContext ? {searchContext:meta.searchContext} : {}),
        ...(meta.clip ? {clip:meta.clip} : {}),
        ...(meta.captions ? {captions:meta.captions} : {}),
      };
      // All import paths converge here; staged files carry dimensions measured before upload.
      if (meta.type === 'image' || meta.type === 'video') {
        try {
          const {readMediaDimensions} = await import('/assets/content-orientation.mjs?v=orientation-1');
          payload.dimensions = meta.dimensions || await readMediaDimensions(meta.url, meta.type);
        } catch (_) { /* Keep the import available if its metadata cannot be decoded. */ }
      }
      // Fichero ya subido por partes a uploads/: el Worker lo recoge de R2 y no
      // viaja nada en este JSON. Es lo que permite pasar de los ~74 MB.
      let publishUrl = STOCK_PUBLISH_URL;
      if (meta.r2Staged) {
        payload.r2Staged = meta.r2Staged;
        payload.mime = meta.mime || null;
      } else if (meta.url && (meta.url.startsWith('data:') || meta.url.startsWith('blob:'))) {
        // Más de 8 MB: por partes y por el proxy del dominio (ver subirPorPartesSiToca).
        const partes = await subirPorPartesSiToca(meta, opts, btn);
        if (partes) {
          payload.r2Staged = partes.key;
          payload.mime = partes.mime;
          publishUrl = STOCK_PARTES_PUBLISH_URL;
        } else {
          const { mime, base64 } = await urlToBase64(meta.url);
          payload.mime = mime;
          payload.base64 = base64;
        }
      } else if (meta.url) {
        payload.sourceUrl = meta.url;
        payload.mime = meta.mime || null;
      } else if (meta.type === 'capsula' || meta.type === 'guion') {
        // Cápsula = texto en comment; el worker lo convierte a text/plain.
        // No hay fichero que subir (contrato Capsulas / Cafebrería).
        if (!payload.comment || !String(payload.comment).trim()) {
          throw new Error('cápsula sin texto (comment)');
        }
        if (meta.skipVideo) payload.skipVideo = true;
      } else {
        throw new Error('asset sin url');
      }
      // Vídeos: miniatura real generada aquí (assets/poster-frame.mjs) para que nada llegue sin imagen.
      if (meta.type === 'video' && meta.searchContext && meta.url) {
        try {
          const {sampleImportVideo} = await import('/assets/import-context.mjs?v=smart-import-1');
          payload.analysisFrames = await sampleImportVideo(meta.url);
          if (payload.analysisFrames.length) payload.poster = payload.analysisFrames[0];
        } catch (_) { /* Text notes/title still generate searchable labels. */ }
      }
      if (meta.type === 'video' && !payload.thumbnail && meta.url) {
        try { const { posterFromVideo } = await import('/assets/poster-frame.mjs'); const poster = await posterFromVideo(meta.url); if (poster) payload.poster = poster; } catch (_) {}
      }
      const r = await fetch(publishUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!r.ok) {
        const t = await r.text();
        showToast('❌ Stock ' + r.status + ': ' + t.slice(0, 80));
        if (btn) { btn.disabled = false; btn.textContent = '📌 REINTENTAR'; }
        return { ok: false, error: `${r.status} ${t.slice(0, 200)}` };
      }
      const data = await r.json();
      if (meta.captions && Object.keys(meta.captions).some(lang=>!data.captionLanguages?.includes(lang))) throw Error('Stock no ha confirmado las pistas de subtítulos.');
      if (meta.clip) { const {sameClip} = await import('/assets/import-clip.mjs?v=21'); if (!sameClip(meta.clip, data.clip)) throw Error('Stock no ha confirmado el fragmento solicitado.'); }
      showToast('✅ Publicado · ' + (data.id || data.url || 'ok'));
      if (meta.type === 'music') updateMusicStage('publish');
      if (btn) {
        btn.textContent = '✅ EN STOCK'; btn.classList.add('done');
        const campo = btn.previousElementSibling;
        if (campo && campo.classList.contains('pub-tags')) { campo.disabled = true; const savedTags = Array.isArray(data.tags) ? data.tags : meta.tags; if (Array.isArray(savedTags)) campo.value = savedTags.map(e => '#' + e).join(' '); }
      }
      return { ok: true, id: data.id, url: data.url, tags: data.tags || [] };
    } catch (e) {
      showToast('❌ ' + String(e).slice(0, 100));
      if (btn) { btn.disabled = false; btn.textContent = '📌 REINTENTAR'; }
      return { ok: false, error: String(e) };
    }
  }
  // [PUBLICAR-FIN]

  document.addEventListener('click', (e) => {
    const b = e.target.closest('.publish-btn');
    if (!b || b.classList.contains('done')) return;
    e.preventDefault();
    let meta;
    try { meta = JSON.parse(b.dataset.publishMeta); }
    catch { showToast('❌ meta inválida'); return; }
    // Etiquetas escritas junto al botón: van delante de las que la pieza ya trajera.
    const campo = b.previousElementSibling && b.previousElementSibling.classList.contains('pub-tags') ? b.previousElementSibling
      : (b.closest('.player-card, .compare-cell, .image-gallery-item') || { querySelector() { return null; } }).querySelector('.pub-tags');
    const escritas = campo ? parseEtiquetas(campo.value) : [];
    if (escritas.length) meta = Object.assign({}, meta, { tags: [...escritas, ...(Array.isArray(meta.tags) ? meta.tags : [])] });
    publishToStock(meta, b);
  });

  // ─── Enviar al feed de Admira XP (KV vía worker) ────────────────
  const SIGNAGE_URL = ELEVEN_WORKER_URL + '/signage';

  function selectedXpacioTarget() {
    const sel = document.getElementById('xpacio-target');
    const raw = sel ? String(sel.value || '') : '';
    const [screen, href] = raw.split('|');
    const label = sel && sel.selectedOptions && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent.trim() : 'Xpacio';
    return {
      screen: screen || 'xtanco-valencia-a',
      href: href || 'https://www.xpaceos.com/xpacios/grok/?pantalla=A&listen=1',
      label,
    };
  }

  async function urlToBase64(url) {
    if (url.startsWith('data:')) {
      const [meta, b64] = url.split(',');
      const mime = (meta.match(/data:([^;]+)/) || [, 'application/octet-stream'])[1];
      return { mime, base64: b64 };
    }
    const r = await fetch(url);
    if (!r.ok) throw new Error(`fetch ${r.status}`);
    const blob = await r.blob();
    const buf = await blob.arrayBuffer();
    let bin = '';
    const u8 = new Uint8Array(buf);
    for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return { mime: blob.type || 'application/octet-stream', base64: btoa(bin) };
  }

  // ─── Helpers para titular y portada del asset enviado a Pixer Feed ────
  function escAttr(v) {
    return String(v || '')
      .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
      .replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  // Construye un titulo identificativo del asset desde el brief actual.
  // section: 'musica' | 'imagenes' | 'video' | 'audio'.
  // store: loadStore() actual (con .cliente y .{section}).
  function deriveAssetTitle(section, store) {
    const s = (store && store[section]) || {};
    const cliente = String((store && store.cliente) || '').trim();
    let core = '';
    if (section === 'musica') {
      if (s.letra) {
        const first = String(s.letra).split(/\r?\n/).map(l => l.trim()).find(l => l && !/^\[/.test(l));
        if (first) core = first;
      }
      core = core || s.uso || '';
    } else if (section === 'imagenes' || section === 'video') {
      core = s.prompt || s.uso || '';
    } else if (section === 'audio') {
      if (s.guion) {
        const first = String(s.guion).split(/\r?\n/).map(l => l.trim()).filter(Boolean)[0];
        if (first) core = first;
      }
      core = core || s.uso || '';
    }
    core = String(core).replace(/\s+/g, ' ').trim().slice(0, 60);
    // Separador "//" (mismo que el header del overlay Pixer Feed) en lugar de "·"
    // para que el item se lea como marca + descripcion: "Admira Studio // una moto Top Gun"
    if (cliente && core) return `${cliente} // ${core}`;
    return core || cliente || section;
  }
  // Genera URL Pollinations (FLUX schnell, gratis, deterministica) para usar
  // como caratula de musica/audio cuando el motor no devuelve image_url propia
  // (Suno si la trae; Lyria y TTS no).
  function pollinationsCoverFor(section, store) {
    const s = (store && store[section]) || {};
    const parts = [];
    if (section === 'musica') {
      parts.push(s.uso || 'music album cover');
      if (Array.isArray(s.emocion)) parts.push(...s.emocion);
      parts.push('square album art, neon green matrix style, cinematic');
    } else if (section === 'audio') {
      parts.push(s.uso || 'podcast cover');
      parts.push('square art, microphone, neon green matrix style');
    } else {
      return '';
    }
    const prompt = parts.filter(Boolean).join(', ').slice(0, 200);
    const seedSrc = String((s.uso || '') + (s.tonalidad || '') + ((store && store.cliente) || '') || 'pixer');
    let seed = 0;
    for (let i = 0; i < seedSrc.length; i++) seed = (seed * 31 + seedSrc.charCodeAt(i)) >>> 0;
    return genFluxUrl(prompt, 512, 512);
  }

  function detectLatestAsset() {
    const player = document.getElementById('player');
    if (!player || player.hidden) return null;
    const selectedVariantImg = player.querySelector('.segmented-variant.selected img[src]');
    if (selectedVariantImg) {
      return {
        kind: 'image',
        src: selectedVariantImg.getAttribute('src') || selectedVariantImg.src,
        title: (selectedVariantImg.dataset && selectedVariantImg.dataset.pixerTitle) || '',
        cover: (selectedVariantImg.dataset && selectedVariantImg.dataset.pixerCover) || '',
      };
    }
    // Compare grid: si el usuario marcó una celda como seleccionada
    // (.compare-cell.selected), la imagen de esa celda gana sobre el resto.
    // Por defecto auto-selecciona la primera tras la generacion (compareSelectedImages).
    const selectedCellImg = player.querySelector('.compare-cell.selected .compare-cell-img img[src]');
    if (selectedCellImg) {
      return {
        kind: 'image',
        src: selectedCellImg.getAttribute('src') || selectedCellImg.src,
        title: (selectedCellImg.dataset && selectedCellImg.dataset.pixerTitle) || '',
        cover: (selectedCellImg.dataset && selectedCellImg.dataset.pixerCover) || '',
      };
    }
    const selectedMusicMedia = player.querySelector('.music-result-item.is-selected video[src], .music-result-item.is-selected audio[src]');
    if (selectedMusicMedia) {
      const audioSrc = selectedMusicMedia.dataset && selectedMusicMedia.dataset.pixerAudio;
      return {
        kind: audioSrc ? 'audio' : (selectedMusicMedia.tagName === 'VIDEO' ? 'video' : 'audio'),
        src: audioSrc || selectedMusicMedia.getAttribute('src') || selectedMusicMedia.src,
        title: (selectedMusicMedia.dataset && selectedMusicMedia.dataset.pixerTitle) || '',
        cover: (selectedMusicMedia.dataset && selectedMusicMedia.dataset.pixerCover) || '',
      };
    }
    const pick = (sel, kind) => {
      const el = player.querySelector(sel);
      if (!el) return null;
      const src = el.getAttribute('src') || el.querySelector('source')?.src || '';
      if (!src) return null;
      return {
        kind, src,
        title: (el.dataset && el.dataset.pixerTitle) || '',
        cover: (el.dataset && el.dataset.pixerCover) || '',
      };
    };
    return pick('video[src]', 'video') || pick('audio[src]', 'audio') || pick('img[src]', 'image');
  }

  function setSignageStatus({ thumb, stage, log, pct, indeterminate, id, mode }) {
    const panel = document.getElementById('signageStatus');
    if (!panel) return;
    panel.hidden = false;
    if (mode === 'reset') panel.classList.remove('error', 'done');
    if (mode === 'error') { panel.classList.add('error'); panel.classList.remove('done'); }
    if (mode === 'done')  { panel.classList.add('done'); panel.classList.remove('error'); }
    if (thumb !== undefined) {
      const img = panel.querySelector('.signage-thumb');
      if (thumb) img.src = thumb; else img.removeAttribute('src');
    }
    if (stage !== undefined) panel.querySelector('.signage-stage').textContent = stage;
    if (log !== undefined) panel.querySelector('.signage-log').textContent = log;
    if (id !== undefined) panel.querySelector('.signage-id').textContent = id ? `id ${id.slice(-8)}` : '';
    const bar = panel.querySelector('.signage-bar');
    const fill = panel.querySelector('.signage-bar-fill');
    if (indeterminate) {
      bar.classList.add('indeterminate');
    } else if (pct !== undefined) {
      bar.classList.remove('indeterminate');
      fill.style.width = pct + '%';
    }
  }

  function bindSendToAdmiraXP() {
    const btn = document.getElementById('sendToAdmiraXP');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const asset = detectLatestAsset();
      if (!asset) {
        showToast('Genera primero contenido (✨ CREAR)');
        return;
      }
      const cliente = (loadStore().cliente || 'sin cliente').slice(0, 80);
      const page = document.body.dataset.page || 'pixer';
      const xpacio = selectedXpacioTarget();
      // El titulo viene del propio asset cuando los renders dejan data-pixer-title;
      // si no, fallback al generico "<page> · <cliente>".
      const title = (asset.title && asset.title.trim()) || `${page} · ${cliente}`;
      const cover = (asset.cover && asset.cover.trim()) || '';
      const oldText = btn.textContent;
      btn.disabled = true;
      btn.textContent = page === 'musica' ? '🎧 enviando...' : '📤 enviando...';
      const listenWindow = (page === 'musica' && (asset.kind === 'audio' || asset.kind === 'video'))
        ? window.open(xpacio.href, '_blank', 'noopener')
        : null;

      // Stage 0 — preview en el panel
      const thumbUrl = asset.kind === 'image' ? asset.src : (cover || '');
      setSignageStatus({
        thumb: thumbUrl,
        stage: '📤 Detectando contenido',
        log: `${asset.kind.toUpperCase()} · "${title.slice(0, 80)}"`,
        pct: 5,
        indeterminate: false,
        id: '',
        mode: 'reset',
      });

      try {
        if (page === 'musica' && (asset.kind === 'audio' || asset.kind === 'video')) {
          const item = {
            id: 'music-' + Date.now().toString(36),
            title,
            type: 'audio',
            kind: 'audio',
            url: asset.src,
            cover_url: cover || '',
            duration: 180,
            ts: Date.now(),
            source: 'pixeria-musica',
          };
          setSignageStatus({
            stage: '🎧 Enviando audio al Xpacio',
            log: `${xpacio.label} · screen ${xpacio.screen}`,
            pct: 35,
            indeterminate: false,
          });
          const nowR = await fetch(SIGNAGE_URL + '/now', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ screen: xpacio.screen, item }),
          });
          const nowData = await nowR.json().catch(() => ({}));
          if (!nowR.ok || nowData.ok === false) {
            setSignageStatus({ stage: '❌ Error enviando al Xpacio', log: (nowData.error || ('HTTP ' + nowR.status)).slice(0, 200), pct: 100, mode: 'error' });
            return;
          }
          setSignageStatus({
            stage: '▶ Audio asignado al Xpacio',
            log: `${title.slice(0, 80)} · abre "${xpacio.label}" para escuchar`,
            pct: 100,
            id: xpacio.screen,
            mode: 'done',
          });
          updateMusicStage('publish');
          if (!listenWindow) window.open(xpacio.href, '_blank', 'noopener');
          return;
        }

        let payload = {
          kind: asset.kind,
          title,
          meta: {
            source: 'pixeria-studio',
            page: page,
            page_url: `${location.origin}${location.pathname}`,
            asset_id: asset.id || '',
            asset_label: title,
            dispatch_mode: 'send-to-admiraxp',
            selected_count: 1,
            client: cliente,
          },
        };
        if (cover) payload.cover_url = cover; // worker quizas no lo persiste aun; harmless si lo descarta
        const isExternal = asset.src.startsWith('http://') || asset.src.startsWith('https://');

        if (isExternal) {
          payload.src = asset.src;
          setSignageStatus({ stage: '📤 Preparando URL externa', log: asset.src.slice(0, 100), pct: 30 });
        } else {
          setSignageStatus({ stage: '⚙ Convirtiendo asset a base64', log: 'puede tardar unos segundos en videos largos...', indeterminate: true });
          const t0 = Date.now();
          const { mime, base64 } = await urlToBase64(asset.src);
          payload.mime = mime;
          payload.base64 = base64;
          const sizeMB = (base64.length / 1024 / 1024 * 0.75).toFixed(2);
          setSignageStatus({ stage: '📤 Subiendo al worker', log: `${mime} · ${sizeMB} MB · convertido en ${((Date.now() - t0) / 1000).toFixed(1)}s`, pct: 50, indeterminate: false });
        }

        const r = await fetch(SIGNAGE_URL + '/push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        setSignageStatus({ stage: '💾 Guardado en Cloudflare KV', pct: 80 });
        const data = await r.json();
        if (!r.ok || !data.ok) {
          setSignageStatus({ stage: '❌ Error del worker', log: (data.error || ('HTTP ' + r.status)).slice(0, 200), pct: 100, mode: 'error' });
          return;
        }

        // Stage 5 — esperar ack REAL de la pantalla
        setSignageStatus({
          stage: '⏳ Esperando ack de la pantalla',
          log: 'la pantalla debe estar abierta en signage.html · poleo cada 2s (max 25s)',
          pct: 90,
          id: data.id,
          indeterminate: true,
        });
        const t0 = Date.now();
        const TIMEOUT_MS = 25000;
        let acked = null;
        while (Date.now() - t0 < TIMEOUT_MS) {
          await new Promise(r => setTimeout(r, 2000));
          try {
            const fr = await fetch(SIGNAGE_URL + '/feed?limit=10');
            const fd = await fr.json();
            const item = (fd.items || []).find(i => i.id === data.id);
            if (item && item.acked_at) { acked = item; break; }
          } catch {}
        }
        if (acked) {
          const screen = acked.screen || 'pantalla';
          setSignageStatus({
            stage: '▶ REPRODUCIENDO en pantalla',
            log: `${screen} confirmó ack hace ${((Date.now() - acked.acked_at) / 1000).toFixed(0)}s · LIVE`,
            pct: 100,
            id: data.id,
            mode: 'done',
          });
        } else {
          setSignageStatus({
            stage: '⚠ Sin ack de pantalla en 25s',
            log: 'subido al feed pero ninguna signage.html acuso recibo · abre la pantalla con el botón ↗',
            pct: 100,
            id: data.id,
            mode: 'error',
          });
        }
      } catch (e) {
        setSignageStatus({ stage: '❌ Error', log: String(e).slice(0, 200), pct: 100, mode: 'error' });
      } finally {
        btn.disabled = false;
        btn.textContent = oldText;
      }
    });
  }

  // ─── Badge de estado Xtore (signage live) ───────────────────────
  async function refreshXtoreStatus() {
    const el = document.getElementById('xtoreStatus');
    if (!el) return;
    try {
      const r = await fetch(SIGNAGE_URL + '/screens');
      if (!r.ok) throw new Error('http ' + r.status);
      const data = await r.json();
      const online = data.online_count || 0;
      const total = data.total_count || 0;
      el.classList.remove('online', 'stale', 'offline');
      if (online > 0) {
        el.classList.add('online');
        const onlineScreens = (data.screens || []).filter(s => s.online).sort((a, b) => a.age_seconds - b.age_seconds);
        const youngest = onlineScreens[0];
        // Identifica preferentemente la Xtore (game) frente a signage genérico
        const xtore = onlineScreens.find(s => s.role === 'xtore-game') || youngest;
        const verLabel = xtore?.version ? ` ${xtore.version.split(' ')[0]}` : '';
        const roleLabel = xtore?.role === 'xtore-game' ? 'XTORE' : 'SIGNAGE';
        el.textContent = `${roleLabel}${verLabel} · LIVE`;
        el.title = `${online}/${total} pantallas activas · última señal hace ${youngest?.age_seconds ?? 0}s\n\n` +
          (data.screens || []).map(s => {
            const v = s.version ? ` ${s.version}` : '';
            const r = s.role || 'signage';
            return `${s.online ? '🟢' : '🔴'} [${r}]${v} · ${s.screen} · ${s.age_seconds}s · feed:${s.feed_count}`;
          }).join('\n');
      } else if (total > 0) {
        const stale = (data.screens || [])[0];
        el.classList.add('stale');
        el.textContent = `XTORE · stale ${stale?.age_seconds || '?'}s`;
        el.title = `Sin pantallas activas. Última señal hace ${stale?.age_seconds || '?'}s.\nAbre signage.html para reactivar.`;
      } else {
        el.classList.add('offline');
        el.textContent = 'XTORE · offline';
        el.title = 'Ninguna pantalla signage.html abierta.\nClick para abrir la pantalla en otra ventana.';
      }
    } catch (e) {
      el.classList.remove('online', 'stale');
      el.classList.add('offline');
      el.textContent = 'XTORE · sin red';
      el.title = String(e);
    }
  }

  function bindXtoreBadge() {
    const el = document.getElementById('xtoreStatus');
    if (!el) return;
    el.style.cursor = 'pointer';
    el.addEventListener('click', () => {
      window.open('signage.html', '_blank');
    });
    refreshXtoreStatus();
    setInterval(refreshXtoreStatus, 10000);
  }

  // ─── Importar desde URL (yt-dlp) ─────────────────────────────────
  // Dos backends posibles segun como se sirva la pagina:
  //   - localhost (suno-local :3777)  → audio mp3 + video mp4 (preferente cuando esta arriba)
  //   - HTTPS publico (admira-tube Funnel) → audio mp3 + video mp4
  // Whitelist de hosts en ambos: YouTube, Vimeo, Twitter/X, TikTok, Instagram.
  // Desde GitHub Pages (https://...) el browser bloquea fetch a http://localhost
  // por mixed-content, asi que routeamos al Funnel.
  // Backends posibles, en orden de preferencia. Cada uno con su health-check.
  // En https público el navegador bloquea fetch a http://localhost (mixed-content),
  // así que ahí solo está admira-tube. En local probamos suno-local y caemos a admira-tube.
  function useStockImportRelay() {
    return ['https://admira.studio', 'https://www.admira.studio'].includes(location.origin);
  }

  function importEndpoints() {
    const isLocalOrigin = location.protocol === 'http:'
      || location.hostname === 'localhost'
      || location.hostname === '127.0.0.1';
    const sunoLocal = {
      kind: 'suno-local',
      url: 'http://127.0.0.1:3777/yt/import',
      healthUrl: 'http://127.0.0.1:3777/healthz',
      bodyFor: (u, fmt) => ({ url: u, format: fmt }),
    };
    // Mac Studio primero; Mini y portátil conservan sus trabajos y sirven de respaldo.
    const admiraTubeStudio = {
      kind: 'admira-tube-studio',
      url: 'https://macstudio.tail48b61c.ts.net/admira/tube/download',
      healthUrl: useStockImportRelay() ? '/creativo-import/health?node=2' : 'https://macstudio.tail48b61c.ts.net/admira/tube/health',
      jobBase: 'https://macstudio.tail48b61c.ts.net/admira/tube',
      bodyFor: (u, fmt) => ({ url: u, format: fmt }),
    };
    const admiraTube = {
      kind: 'admira-tube',
      url: 'https://macmini.tail48b61c.ts.net/admira/tube/download',
      healthUrl: useStockImportRelay() ? '/creativo-import/health?node=0' : 'https://macmini.tail48b61c.ts.net/admira/tube/health',
      jobBase: 'https://macmini.tail48b61c.ts.net/admira/tube',
      bodyFor: (u, fmt) => ({ url: u, format: fmt }),
    };
    // Backup/failover: si el Mac Mini no responde al health-check, pickHealthyEndpoint()
    // cae automáticamente a este nodo (MacBook Pro 16) expuesto por su propio Funnel.
    const admiraTubeBackup = {
      kind: 'admira-tube-backup',
      url: 'https://macbook-pro-16.tail48b61c.ts.net/admira/tube/download',
      healthUrl: useStockImportRelay() ? '/creativo-import/health?node=1' : 'https://macbook-pro-16.tail48b61c.ts.net/admira/tube/health',
      jobBase: 'https://macbook-pro-16.tail48b61c.ts.net/admira/tube',
      bodyFor: (u, fmt) => ({ url: u, format: fmt }),
    };
    return isLocalOrigin ? [sunoLocal, admiraTubeStudio, admiraTube, admiraTubeBackup] : [admiraTubeStudio, admiraTube, admiraTubeBackup];
  }

  function bindImportModal() {
    const dlg = document.getElementById('importModal');
    if (!dlg) return;
    const videoDefault = document.querySelector('input[name="import-fmt"][value="video"]');
    if (videoDefault) videoDefault.checked = true;
    const notes = document.getElementById('import-comment');
    if (notes) {
      notes.placeholder = ETIQ_EN ? 'Describe the content, e.g. music top songs 1982. Search tags are generated automatically.' : 'Describe el contenido, por ejemplo: music top songs 1982. Las etiquetas de búsqueda se generan automáticamente.';
      const label = dlg.querySelector('label[for="import-comment"] small');
      if (label) label.textContent = ETIQ_EN ? '(optional · generates search tags automatically)' : '(opcional · genera etiquetas de búsqueda automáticamente)';
    }
    // Campo de etiquetas: se crea al cargar y se vacía CADA VEZ que la ventana se abre, la abra quien la abra (el
    // Stock la abre por su cuenta). No se arrastran de una importación a otra: una de pantalla emitiría sola lo siguiente.
    campoEtiquetasImport();
    const trimReady = import('/assets/import-video-trim.mjs?v=21').then(({mountVideoTrim}) => mountVideoTrim(document.getElementById('import-url'), {en:ETIQ_EN}));
    trimReady.catch(() => {});
    const orientationHelp = document.createElement('p');
    orientationHelp.id = 'import-orientation-help';
    orientationHelp.className = 'muted';
    orientationHelp.textContent = ETIQ_EN
      ? 'Automatic tags for images and videos: vertical + portrait or horizontal + landscape, based on actual dimensions. Your other tags stay. Square media stays square; unreadable metadata adds no orientation.'
      : 'Etiquetas automáticas en imágenes y vídeos: vertical + portrait u horizontal + landscape, según sus dimensiones. Se conservan tus otras etiquetas. Las piezas cuadradas siguen como cuadrado; sin dimensiones legibles no se añade orientación.';
    const details=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent=ETIQ_EN?'Automatic tags':'Etiquetas automáticas';
    const ccHelp=document.createElement('p');
    ccHelp.textContent=ETIQ_EN?'Original English and Spanish tracks add #subtitles and #subtitulos. Use CC in the player.':'Las pistas originales en inglés y castellano añaden #subtitles y #subtitulos. Actívalas con CC en el reproductor.';
    details.append(summary,orientationHelp,ccHelp);
    campoEtiquetasImport()?.insertAdjacentElement('afterend',details);
    const help=dlg.querySelector('.import-services'),intro=dlg.querySelector('h3 ~ p.keys-warn');
    if(help&&intro)help.append(intro);
    new MutationObserver(() => { if (dlg.open) { const etq = campoEtiquetasImport(); if (etq) etq.value = etiquetasSugeridas(); trimReady.then(trim => trim.fill()).catch(() => {}); } })
      .observe(dlg, { attributes: true, attributeFilter: ['open'] });
    // Abridor del modal: cualquier botón #openImport o .js-open-import (hay uno
    // en el paginado de arriba y otro en el de abajo del Stock).
    const openFn = () => {
      const stat = document.getElementById('importStatus');
      if (stat) { stat.style.display = 'none'; stat.textContent = ''; }
      const progressWrap = document.getElementById('importProgress');
      const progressFill = document.getElementById('importProgressFill');
      if (progressWrap) progressWrap.hidden = true;
      if (progressFill) { progressFill.style.width = '0%'; progressFill.style.background = ''; }
      const cmt = document.getElementById('import-comment');
      if (cmt) cmt.value = '';
      const rb = document.getElementById('retryImport');
      if (rb) rb.hidden = true;
      dlg.showModal();
    };
    const openers = [document.getElementById('openImport'), ...document.querySelectorAll('.js-open-import')]
      .filter((el, i, a) => el && a.indexOf(el) === i);
    openers.forEach(o => o.addEventListener('click', openFn));
    dlg.addEventListener('stock:open-import', event => {
      if (importInFlight) { dlg.showModal(); return; }
      const field = document.getElementById('import-url');
      if (event.detail) {
        field.value = event.detail;
        field.dispatchEvent(new Event('input', {bubbles:true}));
      }
      lastImportArgs = null;
      openFn();
      dlg.scrollTop = 0;
      if (!field.value) field.focus();
    });
    document.getElementById('closeImport')?.addEventListener('click', () => dlg.close());
    // Helpers para la barra de progreso del modal
    function importProgressStart(fmt) {
      const wrap = document.getElementById('importProgress');
      const kind = document.getElementById('importProgressKind');
      const stats = document.getElementById('importProgressStats');
      const fill = document.getElementById('importProgressFill');
      const indet = document.getElementById('importProgressIndet');
      if (!wrap) return null;
      wrap.hidden = false;
      wrap.dataset.kind = fmt; // for CSS styling (audio vs video)
      if (kind) kind.textContent = fmt === 'video' ? '🎬 VIDEO · descargando' : '🎵 AUDIO · descargando';
      const started = performance.now();
      let received = 0;
      let total = 0;
      const elapsed = () => ((performance.now() - started) / 1000).toFixed(1);
      function renderStats() {
        if (!stats) return;
        const mb = (received / 1048576).toFixed(2);
        const pct = Math.min(100, received / total * 100);
        stats.textContent = total > 0
          ? `${mb} / ${(total / 1048576).toFixed(2)} MB · ${pct.toFixed(0)}% · ${elapsed()}s`
          : `${mb} MB · ${elapsed()}s`;
      }
      renderStats();
      const timer = setInterval(renderStats, 250);
      if (fill) { fill.style.width = '0%'; fill.style.background = ''; }
      if (indet) indet.hidden = false;
      return {
        update(receivedBytes, totalBytes) {
          received = receivedBytes;
          total = totalBytes;
          if (fill && total > 0) fill.style.width = Math.min(100, received / total * 100).toFixed(1) + '%';
          if (indet) indet.hidden = total > 0;
          renderStats();
        },
        done(receivedBytes) {
          clearInterval(timer);
          const mb = (receivedBytes / 1048576).toFixed(2);
          if (fill) fill.style.width = '100%';
          if (indet) indet.hidden = true;
          if (kind) kind.textContent = (fmt === 'video' ? '🎬 VIDEO' : '🎵 AUDIO') + ' · ✅ listo';
          if (stats) stats.textContent = `${mb} MB · ${elapsed()}s`;
        },
        error(msg) {
          clearInterval(timer);
          if (kind) kind.textContent = (fmt === 'video' ? '🎬 VIDEO' : '🎵 AUDIO') + ' · ❌ error';
          if (indet) indet.hidden = true;
          if (fill) fill.style.background = '#ff6d6d';
          if (stats) stats.textContent = String(msg || '').slice(0, 80);
        },
        hide() { clearInterval(timer); wrap.hidden = true; },
      };
    }

    // Streaming fetch: lee la respuesta como ReadableStream y va contando bytes
    // para alimentar la barra de progreso. Devuelve { blob, totalBytes, receivedBytes }.
    async function fetchWithProgress(response, onProgress) {
      const contentLength = parseInt(response.headers.get('Content-Length') || '0', 10);
      const reader = response.body?.getReader();
      if (!reader) {
        const blob = await response.blob();
        return { blob, totalBytes: blob.size, receivedBytes: blob.size };
      }
      const chunks = [];
      let received = 0;
      const t0 = performance.now();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        if (onProgress) onProgress(received, contentLength, (performance.now() - t0) / 1000);
      }
      const blob = new Blob(chunks, { type: response.headers.get('Content-Type') || 'application/octet-stream' });
      return { blob, totalBytes: contentLength || received, receivedBytes: received };
    }

    // Sincroniza el highlight del chip de formato con el radio
    document.querySelectorAll('input[name="import-fmt"]').forEach(input => {
      input.addEventListener('change', () => {
        document.querySelectorAll('.import-fmt-chip').forEach(chip => {
          const ip = chip.querySelector('input[name="import-fmt"]');
          chip.classList.toggle('is-selected', !!(ip && ip.checked));
        });
      });
      input.closest('.import-fmt-chip')?.classList.toggle('is-selected', input.checked);
    });

    // Botón de reintento: se inyecta junto a los demás y se muestra tras un fallo.
    let lastImportArgs = null;
    let importInFlight = false;
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn';
    retryBtn.id = 'retryImport';
    retryBtn.textContent = '↻ Reintentar';
    retryBtn.hidden = true;
    document.querySelector('#importModal .keys-actions')?.appendChild(retryBtn);

    // Plan B (fallback degradado): subir un archivo local directo al Stock.
    // El Stock (worker pixer-eleven en Cloudflare) está siempre encendido, así que
    // esto funciona aunque el Mac Mini (importador yt-dlp) esté dormido o apagado.
    const localInput = document.createElement('input');
    localInput.type = 'file';
    localInput.accept = 'audio/*,video/*,image/*';
    localInput.multiple = true;   // varios episodios de una tacada, no uno a uno
    localInput.hidden = true;
    localInput.id = 'importLocalFile';
    dlg.appendChild(localInput);
    const localBtn = document.createElement('button');
    localBtn.type = 'button';
    localBtn.className = 'btn';
    localBtn.id = 'importLocalBtn';
    localBtn.textContent = '📂 Archivos locales → Stock';
    localBtn.title = 'Sube uno o varios archivos de este dispositivo directo al Stock (no depende del Mac Mini)';
    document.querySelector('#importModal .keys-actions')?.appendChild(localBtn);
    localBtn.addEventListener('click', () => {if(window.StockLocalUpload){dlg.close();window.StockLocalUpload.open();}else localInput.click();});
    localInput.addEventListener('change', () => {
      const files = Array.from(localInput.files || []);
      if (files.length) publishLocalFiles(files);
      localInput.value = '';
    });

    // Publica UN archivo del dispositivo directo al Stock, sin pasar por el Mac.
    // Devuelve {ok, id, error}; no navega (de eso se encarga el lote).
    async function publicarUnLocal(file, stat, prefijo) {
      const {localMedia}=await import('/assets/stock-local-files.mjs');
      const {mime:mt,type}=localMedia(file);
      const progress = importProgressStart(type === 'video' ? 'video' : 'audio');
      try {
        const sizeMB = (file.size / 1024 / 1024).toFixed(2);
        let dimensions = null;
        if (type === 'image' || type === 'video') {
          try { const m = await import('/assets/content-orientation.mjs?v=orientation-1'); dimensions = await m.readMediaDimensions(file, type); } catch (_) {}
        }
        // Un solo camino para todos los tamaños: publishToStock decide. Hasta 8 MB, base64 directo
        // al Worker; por encima, por partes (subirPorPartesSiToca), con la barra y el texto de avance.
        const porPartes = file.size > STOCK_PARTES_DESDE;
        stat.textContent = `${prefijo}${file.name} · ${sizeMB} MB · ${porPartes ? 'subiendo por partes…' : 'subiendo al Stock…'}`;
        const comment = (document.getElementById('import-comment')?.value || '').trim();
        const blobUrl = URL.createObjectURL(file);
        const meta = {
          dimensions,
          type, motor: 'local',
          prompt: file.name,
          title: file.name.replace(/\.[^.]+$/, ''),
          comment: comment || null,
          tags: etiquetasImport(type, file.name),
          searchContext:{version:1,description:''},
          costEst: `local · ${sizeMB}MB`,
          url: blobUrl,
          blob: file,
          mime: mt || null,
        };
        const onProgress = (hecho, total) => {
          progress?.update(hecho, total, 0);
          stat.textContent = `${prefijo}${file.name} · subiendo por partes… `
            + `${(hecho / 1048576).toFixed(0)} de ${sizeMB} MB`;
        };
        let result;
        try { result = await publishToStock(meta, null, { onProgress }); }
        finally { URL.revokeObjectURL(blobUrl); }
        if (result && result.ok) {
          progress?.done(file.size, 0);
          stat.textContent = `${prefijo}✓ ${file.name} · ✅ en Stock`;
          return { ok: true, id: result.id || '' };
        }
        progress?.error('fallo al publicar');
        const fallo = (result && result.error || 'fallo').slice(0, 140);
        stat.textContent = `${prefijo}❌ Stock: ${fallo}`;
        return { ok: false, error: 'Stock: ' + fallo };
      } catch (e) {
        const msg = String(e && e.message || e);
        progress?.error(msg.slice(0, 80));
        stat.textContent = `${prefijo}ERROR: ${msg}`;
        return { ok: false, error: msg };
      }
    }

    // Sube VARIOS archivos en serie. Antes solo cabía uno y, además, saltaba al
    // Stock nada más publicarlo: subir nueve episodios eran nueve vueltas al
    // diálogo. Ahora se eligen todos de golpe y solo se salta al terminar.
    async function publishLocalFiles(files) {
      if (importInFlight) return;
      const stat = document.getElementById('importStatus');
      stat.style.display = 'block';
      retryBtn.hidden = true;
      importInFlight = true;
      try {
        const {validateLocalFiles}=await import('/assets/stock-local-files.mjs');
        const invalid=validateLocalFiles(files);if(invalid){stat.textContent=invalid;return;}
        const total = files.length;
        const hechos = [];
        for (let i = 0; i < total; i++) {
          const prefijo = total > 1 ? `// [${i + 1}/${total}] ` : '// ';
          const r = await publicarUnLocal(files[i], stat, prefijo);
          hechos.push({ nombre: files[i].name, ...(r || { ok: false, error: 'sin resultado' }) });
        }
        const ok = hechos.filter(h => h.ok);
        if (total > 1) {
          stat.textContent = `// ${ok.length} de ${total} en el Stock\n`
            + hechos.map(h => `// ${h.ok ? '✅' : '❌'} ${h.nombre}${h.ok ? '' : ' — ' + String(h.error).slice(0, 160)}`).join('\n');
        }
        if (ok.length && ok.length === total) {
          const selected = ok.find(h => h.fmt === 'video' && h.url === chromeCustomFormat?.url) || ok[ok.length - 1];
          const newId = selected.id || '';
          setTimeout(() => {
            try { dlg.close(); } catch {}
            const destination=new URL('https://www.admira.studio/stock.html');
            if(newId)destination.searchParams.set('highlight',newId);
            if(chromeCustomFormat&&selected.fmt==='video'&&selected.url===chromeCustomFormat.url){destination.searchParams.set('adapterProject',chromeCustomFormat.project);destination.searchParams.set('adapterFormat',chromeCustomFormat.custom);}
            location.href=destination.href;
          }, total > 1 ? 1800 : 900);
        }
      } finally {
        importInFlight = false;
      }
    }

    // Pre-chequeo de salud del backend (rápido, abortable). true = responde.
    async function importHealthOk(ep, ms = useStockImportRelay() ? 12000 : 4500) {
      if (!ep.healthUrl) return true;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), ms);
      try {
        const r = await fetch(ep.healthUrl, { method: 'GET', signal: ctrl.signal, cache: 'no-store' });
        if (useStockImportRelay() && r.status === 401) throw new Error('session-required');
        if (!r.ok) return false;
        try { const j = await r.json(); return j.ok !== false && j.available !== false; }
        catch { return !useStockImportRelay(); }
      } catch (error) {
        if (error.message === 'session-required') throw error;
        return false;
      }
      finally { clearTimeout(timer); }
    }

    // Elige el primer backend sano de la lista (fallback automático).
    async function pickHealthyEndpoint(stat) {
      for (const ep of importEndpoints()) {
        if (stat) stat.textContent = `// comprobando ${ep.kind}…`;
        if (await importHealthOk(ep)) return ep;
      }
      return null;
    }

    // Flujo asíncrono start → status → get: peticiones cortas para no disparar
    // el timeout del Funnel con descargas largas. Devuelve {blob, title}, o el
    // string 'fallback' si el server aún no tiene los endpoints nuevos (404).
    async function importViaJob(ep, url, fmt, progress, stat, clip = null) {
      const began = Date.now();
      const { downloadWithFailover, IMPORT_NODES, relayNodes } = await import('/assets/import-failover.mjs?v=21');
      const available = useStockImportRelay() ? relayNodes() : IMPORT_NODES;
      const selected = available.find(node => node.base === ep.jobBase);
      const nodes = selected ? [selected, ...available.filter(node => node.id !== selected.id)] : available;
      const {youtubeVideoId}=await import('/assets/import-clip.mjs?v=21');
      return downloadWithFailover({url,format:fmt,clip,captions:!!youtubeVideoId(url),nodes,healthMs:useStockImportRelay()?12000:4500,maxBytes:STOCK_PARTES_MAX,jobMs:31*60*1000,onProgress:state=>{
        if(stat)stat.textContent=state.phase==='switching'?(ETIQ_EN?'// Continuing the import automatically…':'// Continuando la importación automáticamente…'):(ETIQ_EN?'// Importing media…':'// Importando contenido…')+(state.bytes?' '+(state.bytes/1048576).toFixed(1)+' MB':'');
        progress?.update(state.bytes||0,state.total||0,(Date.now()-began)/1000);
      }});
    }

    // Flujo de un solo POST (suno-local, o admira-tube antiguo como fallback).
    // El proxy responde en JSON y con frases hechas: {error, message, allowed}.
    // Volcarlo crudo (era `ERROR 400: {"ok":false,"error":"Host not allowed"…`)
    // llenaba la caja de comillas y se cortaba justo donde estaba el dato útil.
    async function errorLegible(r) {
      let d = null, txt = '';
      try { txt = await r.text(); d = JSON.parse(txt); } catch {}
      if (d && typeof d === 'object') {
        if (d.message) return String(d.message);
        const base = String(d.error || `HTTP ${r.status}`);
        if (Array.isArray(d.allowed)) {
          return `${base}${d.host ? ` (${d.host})` : ''}. Hosts permitidos: ${d.allowed.join(', ')}.`;
        }
        return base;
      }
      return `HTTP ${r.status}: ${String(txt).slice(0, 200)}`;
    }

    async function importOneShot(ep, url, fmt, progress) {
      const r = await fetch(ep.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ep.bodyFor(url, fmt)),
      });
      if (!r.ok) throw new Error(await errorLegible(r));
      let title = ''; try { title = decodeURIComponent(r.headers.get('X-Tube-Title') || ''); } catch {}
      const { blob } = await fetchWithProgress(r, (received, total, sec) => progress?.update(received, total, sec));
      return { blob, title };
    }

    // Importa UNA url. Devuelve {ok, id, error} — no navega: de eso se encarga
    // el lote, que puede tener varias detrás. (Antes esto era todo `runImport`
    // y saltaba a /stock nada más publicar, que con varias URLs cortaba el resto.)
    async function importarUna(ep, url, fmt, comment, stat, prefijo, clip = null) {
      {
        const progress = importProgressStart(fmt);
        const t0 = Date.now();
        try {
          // El relevo solo repite descargas. La subida y publicación quedan fuera.
          // suno-local conserva el POST único de su API local.
          if (!ep.jobBase && fmt==='video' && (await import('/assets/import-clip.mjs?v=21')).youtubeVideoId(url)) throw Error('import-captions-unavailable');
          if (clip && !ep.jobBase) throw Error('Este descargador no admite recortes. No se ha importado el vídeo completo.');
          let out = ep.jobBase ? await importViaJob(ep, url, fmt, progress, stat, clip) : 'fallback';
          if (out === 'fallback') { if (clip) throw Error('Recorte no disponible en este descargador.'); out = await importOneShot(ep, url, fmt, progress); }
          const blob = out.blob;
          const actualKind = out.kind || ep.kind;
          const importedTitle = out.title || '';
          const sec = ((Date.now() - t0) / 1000).toFixed(1);
          const sizeMB = (blob.size / 1024 / 1024).toFixed(2);
          progress?.update(blob.size, blob.size);
          const progressKind = document.getElementById('importProgressKind');
          if (progressKind) progressKind.textContent = (fmt === 'video' ? '🎬 VIDEO' : '🎵 AUDIO') + ' · subiendo a Stock';
          const blobUrl = URL.createObjectURL(blob);
          const kind = fmt === 'video' ? 'video' : 'audio';
          const elTag = kind;
          const mime = fmt === 'video' ? 'video/mp4' : 'audio/mpeg';
          const ytMatch = url.match(/(?:youtube\.com\/.*[?&]v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/);
          const thumbnail = ytMatch ? `https://img.youtube.com/vi/${ytMatch[1]}/hqdefault.jpg` : null;
          const importMeta = {
            type: kind,
            motor: 'yt-dlp',
            prompt: url,
            title: clip?.segments ? `${importedTitle || 'Vídeo'} · ${clip.segments.length} ${ETIQ_EN?'clips':'tramos'}` : clip ? `${importedTitle || 'Vídeo'} · ${clip.start}–${clip.end} s` : importedTitle || null,
            ...(clip ? {clip} : {}),
            ...(out.captions ? {captions:out.captions} : {}),
            comment: comment || null,
            tags: kind === 'audio'
              ? ['winamp', ...(etiquetasImport(kind, importedTitle) || []).filter(tag => !/^(?:winamp|adaptar-(?:vertical|horizontal|ambos)|formato-original|sin-subtitulos|subtitulos-es|subtitles-en)$/i.test(tag))].slice(0, TOPE_TAGS_STOCK)
              : etiquetasImport(kind, importedTitle, !!out.captions),
            searchContext:{version:1,description:typeof out.description==='string' ? out.description : ''},
            costEst: `gratis · ${sizeMB}MB · ${sec}s`,
            url: blobUrl,
            mime,
            thumbnail,
          };
          const player = document.getElementById('player');
          if (player) {
            player.hidden = false;
            player.innerHTML = `
              <div class="player-card">
                <div class="player-head">📥 IMPORTADO · ${kind.toUpperCase()} · ${sizeMB} MB · ${sec}s · ${actualKind}</div>
                <${elTag} controls autoplay src="${blobUrl}" style="width:100%;${kind === 'video' ? 'max-height:55vh;' : ''}"></${elTag}>
                <pre class="player-body">${url.replace(/</g, '&lt;')}</pre>
                ${downloadBtnHTML(importMeta, 'Descargar')}
                ${publishBtnHTML(importMeta)}
                <small class="player-foot">// vía yt-dlp (${actualKind}) · publicando en Stock automáticamente...</small>
              </div>`;
          }
          stat.textContent = `${prefijo}✓ Importado (${sizeMB} MB en ${sec}s) · subiendo a Stock…`;
          // Auto-publicar en Stock al finalizar la importación
          const publishBtn = player?.querySelector('.publish-btn');
          // Más de 8 MB: sube por partes; el texto de estado enseña el avance.
          const result = await publishToStock(importMeta, publishBtn, {
            onProgress: (hecho, total) => { progress?.update(hecho, total); stat.textContent = `${prefijo}✓ Importado (${sizeMB} MB en ${sec}s) · subiendo a Stock… ${Math.floor(hecho / total * 100)} %`; },
          });
          if (result && result.ok) {
            progress?.done(blob.size);
            stat.textContent = `${prefijo}✓ Importado (${sizeMB} MB en ${sec}s) · ✅ en Stock`;
            return { ok: true, id: result.id || '' };
          }
          const fallo = (result && result.error || 'fallo').slice(0, 120);
          progress?.error(fallo);
          stat.textContent = `${prefijo}✓ Importado (${sizeMB} MB en ${sec}s) · ❌ Stock: ${fallo}\n// el archivo sigue en el player; pulsa 📌 para reintentar`;
          return { ok: false, error: 'Stock: ' + fallo };
        } catch (e) {
          const reason = String(e && e.message || e);
          const messages = {
            'import-edit-failed': ETIQ_EN?'Could not prepare the media or captions. Retry.':'No se pudo preparar el archivo o sus pistas. Reintenta la importación.',
            'import-captions-unavailable': ETIQ_EN?'Subtitle import is unavailable. Retry.':'El servicio de subtítulos no está disponible. Vuelve a intentarlo.',
            'import-clip-unavailable': ETIQ_EN ? 'Clip cutting is unavailable. The full video has not been imported.' : 'El recorte no está disponible. No se ha importado el vídeo completo.',
            'import-clip-mismatch': ETIQ_EN ? 'The downloader did not confirm the requested clip.' : 'El descargador no ha confirmado el fragmento solicitado.',
            'import-offline': ETIQ_EN ? 'Import nodes unavailable' : 'Los nodos de importación no responden',
            'import-too-large': ETIQ_EN ? 'File exceeds the 2 GiB Stock limit' : 'El archivo supera el límite de Stock de 2 GiB',
            'import-timeout': ETIQ_EN ? 'Download timed out' : 'La descarga excedió el tiempo de espera',
            'import-download': ETIQ_EN ? 'The node could not download the media' : 'El nodo respondió, pero falló la descarga del contenido'
          };
          const detail = String(e && e.detail || '').replace(/^\[youtube\]\s*[A-Za-z0-9_-]{11}:\s*/, '');
          const msg = (messages[reason] || reason) + (detail ? ' · ' + detail : '');
          progress?.error(msg.slice(0, 80));
          stat.textContent = `${prefijo}No se ha podido completar la importación. La URL queda preparada para reintentar.\n// ${msg}`;
          return { ok: false, error: msg, reason, detail, retry: { message: reason, detail, terminal: !!(e && e.terminal) } };
        }
      }
    }

    // ── LOTE ─────────────────────────────────────────────────────────────────
    // El campo URL admite VARIAS (una por línea, o separadas por espacios): se
    // importan una detrás de otra y solo se salta al Stock cuando acaban todas.
    // Antes solo cabía una, y quien pegaba cinco veía «Invalid URL».
    function parseUrls(raw) {
      return String(raw || '')
        .split(/[\s,;]+/)
        .map(u => u.trim().replace(/[<>()\[\]"']/g, ''))
        .filter(u => /^https?:\/\//i.test(u));
    }

    async function runImport() {
      if (importInFlight || !lastImportArgs) return;
      const { jobs, comment } = lastImportArgs;
      const stat = document.getElementById('importStatus');
      stat.style.display = 'block';
      retryBtn.hidden = true;
      trimReady.then(t=>t.setDisabled(true)).catch(()=>{});
      importInFlight = true;
      try {
        // Pre-chequeo: ¿hay backend vivo? Evita esperar a un timeout largo.
        let ep;
        try {
          ep = await pickHealthyEndpoint(stat);
        } catch (error) {
          if (error.message !== 'session-required') throw error;
          jobs.forEach(j => importHostReport('result', { ok: false, reason: 'sesion', videoId: importHostVideoId(j.url), error: 'Admira Studio pide iniciar sesión' }));
          stat.textContent = ETIQ_EN
            ? 'Sign in to admira.studio, then retry here. Your URL and tags are saved in this panel.'
            : 'Inicia sesión en admira.studio y pulsa Reintentar aquí. La URL y las etiquetas siguen en el panel.';
          retryBtn.hidden = false;
          return;
        }
        if (!ep) {
          jobs.forEach(j => importHostReport('result', { ok: false, reason: 'nodos', videoId: importHostVideoId(j.url), error: 'Los importadores no responden' }));
          stat.textContent = `// Los importadores no responden ahora mismo.\n`
            + `// PLAN B: pulsa «📂 Archivo local → Stock» para subir un archivo\n`
            + `//   desde este dispositivo directo al Stock (funciona sin el Mac).\n`
            + `// O reintenta (↻) en unos segundos por si el Mac despierta.`;
          retryBtn.hidden = false;
          try { localBtn.focus(); } catch {}
          return;
        }

        const total = jobs.length;
        const hechos = [];
        for (let i = 0; i < total; i++) {
          const { url, fmt, clip = null } = jobs[i];
          stat.dataset.importFormat = fmt;
          stat.dataset.importUrl = url;
          const prefijo = total > 1 ? `// [${i + 1}/${total}] ` : '// ';
          stat.textContent = `${prefijo}${ep.kind} OK · descargando ${fmt}…\n// puede tardar 10-60s según media\n// ${url}`;
          importHostReport('start', { videoId: importHostVideoId(url), formato: fmt });
          // 10-dic-2026: hasta 2 reintentos con espera creciente si el fallo es pasajero (YouTube, nodo); nunca si
          // el vídeo no existe, es privado o es demasiado grande. Un vídeo detrás de otro, nunca a la vez.
          let r = await importarUna(ep, url, fmt, comment, stat, prefijo, clip);
          const { importRetryable, IMPORT_RETRY_DELAYS } = await import('/assets/import-failover.mjs?v=21');
          for (let intento = 0; r && !r.ok && r.retry && intento < IMPORT_RETRY_DELAYS.length && importRetryable(r.retry); intento++) {
            const espera = IMPORT_RETRY_DELAYS[intento];
            stat.textContent = `${prefijo}Reintento ${intento + 1} de ${IMPORT_RETRY_DELAYS.length} en ${Math.round(espera / 1000)} s · ${String(r.error).slice(0, 140)}`;
            importHostReport('start', { videoId: importHostVideoId(url), formato: fmt, reintento: intento + 1 });
            await new Promise(ok => setTimeout(ok, espera));
            r = await importarUna(ep, url, fmt, comment, stat, `${prefijo}[reintento ${intento + 1}] `, clip);
          }
          hechos.push({ url, fmt, clip, ...(r || { ok: false, error: 'sin resultado' }) });
          importHostReport('result', { videoId: importHostVideoId(url), formato: fmt, ok: !!(r && r.ok), id: (r && r.id) || '', reason: r && r.ok ? '' : 'importacion', error: r && r.ok ? '' : String((r && r.error) || 'sin resultado').slice(0, 160) });
          if (total > 1 && i < total - 1) await new Promise(r2 => setTimeout(r2, 600));
        }

        const ok = hechos.filter(h => h.ok);
        if (total > 1) {
          stat.textContent = `// ${ok.length} de ${total} en el Stock\n`
            + hechos.map(h => `// ${h.ok ? '✅' : '❌'} ${h.fmt.toUpperCase()} · ${h.url}${h.ok ? '' : ' — ' + String(h.error).slice(0, 140)}`).join('\n');
        }
        // Las que fallaron se quedan en el campo para poder reintentarlas solas.
        const fallidas = hechos.filter(h => !h.ok);
        if (fallidas.length) {
          const campo = document.getElementById('import-url');
          if (campo) campo.value = [...new Set(fallidas.map(h => h.url))].join('\n');
          lastImportArgs = { jobs: fallidas, comment };
          retryBtn.hidden = false;
        } else if (ok.length) {
          const selected = ok.find(h => h.fmt === 'video' && h.url === chromeCustomFormat?.url) || ok[ok.length - 1];
          const newId = selected.id || '';
          setTimeout(() => {
            try { dlg.close(); } catch {}
            const destination=new URL('https://www.admira.studio/stock.html');
            if(newId)destination.searchParams.set('highlight',newId);
            if(chromeCustomFormat&&selected.fmt==='video'&&selected.url===chromeCustomFormat.url){destination.searchParams.set('adapterProject',chromeCustomFormat.project);destination.searchParams.set('adapterFormat',chromeCustomFormat.custom);}
            location.href=destination.href;
          }, total > 1 ? 1800 : 900);
        }
      } finally {
        importInFlight = false;
        trimReady.then(t=>t.setDisabled(false)).catch(()=>{});
      }
    }

    retryBtn.addEventListener('click', runImport);
    const chromeImportButton = document.getElementById('doImport');
    chromeImportButton?.addEventListener('click', async () => {
      const raw = document.getElementById('import-url').value;
      const urls = parseUrls(raw);
      const formats = [...document.querySelectorAll('input[name="import-fmt"]:checked')].map(input => input.value);
      if (!formats.length) {
        const stat = document.getElementById('importStatus');
        stat.style.display = 'block';
        stat.textContent = ETIQ_EN ? 'Select video, audio or both.' : 'Selecciona vídeo, audio o ambos.';
        return;
      }
      const comment = (document.getElementById('import-comment')?.value || '').trim();
      if (!urls.length) {
        const stat = document.getElementById('importStatus');
        if (stat && raw.trim()) { stat.style.display = 'block'; stat.textContent = '// Ninguna URL válida: tienen que empezar por http:// o https://'; }
        return;
      }
      let clip;
      try { clip = (await trimReady).read(); } catch (error) { const stat=document.getElementById('importStatus'); stat.style.display='block'; stat.textContent=error.message || 'No se pudieron cargar las marcas de recorte. Recarga la página.'; return; }
      lastImportArgs = { jobs: urls.flatMap(url => formats.map(fmt => ({ url, fmt, clip }))), comment };
      runImport();
    });

    // Handoff de AdmiraStudioImporter (extensión Chrome). La extensión solo
    // entrega datos; este flujo conserva el importador yt-dlp, la sesión y todo
    // el feedback dentro de Admira Studio. Solo acepta vídeos reales de YouTube.
    function youtubeUrlFromChrome(raw) {
      try {
        const u = new URL(String(raw || ''));
        const host = u.hostname.toLowerCase();
        let id = '';
        if (host === 'youtu.be') id = u.pathname.split('/').filter(Boolean)[0] || '';
        else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
          if (u.pathname === '/watch') id = u.searchParams.get('v') || '';
          else id = (u.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/) || [])[1] || '';
        }
        return /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : '';
      } catch (_) {
        return '';
      }
    }

    // ── AVISO AL ANFITRIÓN (admira.live · Demo Ventiladores) ──────────────────────────────────────
    // La Demo Ventiladores de admira.live manda cada Short a esta página (ventana propia o visor) y no puede ver
    // nuestra sesión ni el progreso (otro origen; la cookie de sesión es SameSite=Lax y no viaja dentro de un
    // iframe de admira.live). Esta página SÍ tiene la sesión, así que es ella quien avisa de lo que de verdad pasa:
    // {source:'admira-studio-importer', type:'session'|'start'|'result', videoId, ok, id, reason, error}.
    // Solo se manda con postMessage a un origen admira.live concreto (nunca '*') y solo si el handoff viene de allí.
    const IMPORT_HOSTS = ['https://www.admira.live', 'https://admira.live'];
    const IMPORT_HOST_WINDOW = 'admira-importer';
    let importHostOrigins = [];
    function importHostVideoId(url) {
      const m = String(url || '').match(/[?&]v=([A-Za-z0-9_-]{11})(?:[&#]|$)/) || String(url || '').match(/youtu\.be\/([A-Za-z0-9_-]{11})/);
      return m ? m[1] : '';
    }
    function importHostDetect(win, doc) {
      const hints = [];
      try { hints.push(new URL(doc.referrer).origin); } catch (_) {}
      try { for (const o of Array.from(win.location.ancestorOrigins || [])) hints.push(o); } catch (_) {}
      try { const s = win.sessionStorage.getItem('admira:import-host'); if (s) hints.push(s); } catch (_) {}
      let found = IMPORT_HOSTS.filter(o => hints.includes(o));
      if (!found.length && win.name === IMPORT_HOST_WINDOW) found = IMPORT_HOSTS.slice();
      try { if (found.length) win.sessionStorage.setItem('admira:import-host', found[0]); } catch (_) {}
      return found;
    }
    function importHostReport(type, data, win, doc) {
      win = win || window; doc = doc || document;
      if (!importHostOrigins.length) return 0;
      const targets = [];
      try { if (win.opener && win.opener !== win && !win.opener.closed) targets.push(win.opener); } catch (_) {}
      try { if (win.parent && win.parent !== win && !targets.includes(win.parent)) targets.push(win.parent); } catch (_) {}
      const msg = Object.assign({ source: 'admira-studio-importer', v: 1, type, at: Date.now() }, data || {});
      let sent = 0;
      for (const target of targets) {
        for (const origin of importHostOrigins) {
          try { target.postMessage(msg, origin); sent++; } catch (_) {}
        }
      }
      return sent;
    }
    // ── FIN AVISO AL ANFITRIÓN ──

    let chromeCustomFormat = null;
    function openChromeImporterHandoff() {
      const params = new URLSearchParams(location.search);
      if (params.get('importSource') !== 'chrome') return;
      const url = youtubeUrlFromChrome(params.get('importUrl'));
      const format = ['audio', 'both'].includes(params.get('importFormat')) ? params.get('importFormat') : 'video';
      const comment = String(params.get('importComment') || '').slice(0, 500);
      const tags = String(params.get('importTags') || '').slice(0, 900).split(',').filter(t=>!/^#?sin-subt[ií]tulos$/i.test(t.trim())).join(',');
      const title = String(params.get('importTitle') || '').slice(0, 180);
      const autostart = params.get('importAutostart') === '1';
      const project=params.get('importProject'),custom=params.get('importCustomFormat');
      chromeCustomFormat=/^[a-z0-9][a-z0-9-]{0,79}$/.test(project||'')&&(custom==='all'||/^(project|layout):[a-z0-9][a-z0-9:-]{0,79}$/.test(custom||''))?{project,custom,url}:null;

      // Evita reimportar al recargar o volver atrás, y no deja el título/notas
      // del contenido en la barra de direcciones ni en un marcador compartido.
      const clean = new URL(location.href);
      ['importSource', 'importUrl', 'importFormat', 'importComment', 'importTags', 'importTitle', 'importAutostart', 'importProject', 'importCustomFormat', 'importStart', 'importEnd', 'importTrim']
        .forEach(key => clean.searchParams.delete(key));
      history.replaceState({}, '', clean.pathname + clean.search + clean.hash);
      if (!url) return;
      importHostOrigins = importHostDetect(window, document);
      importHostReport('session', { videoId: importHostVideoId(url), sesion: true });

      let source = document.getElementById('import-extension-source');
      if (!source) {
        source = document.createElement('div');
        source.id = 'import-extension-source';
        source.className = 'import-extension-source';
        dlg.querySelector('h3')?.insertAdjacentElement('afterend', source);
      }
      source.textContent = `⚡ AdmiraStudioImporter · YouTube → Stock${title ? ` · ${title}` : ''}`;
      dlg.showModal();

      // El MutationObserver del diálogo repone las etiquetas sugeridas al abrir.
      // Se rellenan después para que las elegidas en la extensión prevalezcan.
      setTimeout(async () => {
        const urlField = document.getElementById('import-url');
        const commentField = document.getElementById('import-comment');
        const tagsField = campoEtiquetasImport();
        if (urlField) urlField.value = url;
        try { const {parseClipTime} = await import('/assets/import-clip.mjs?v=21'); (await trimReady).fill(params.get('importUrl'), {start:parseClipTime(params.get('importStart')),end:parseClipTime(params.get('importEnd'))}); } catch { return; }
        if (commentField) commentField.value = comment;
        if (tagsField && tags) tagsField.value = tags;
        for (const formatField of document.querySelectorAll('input[name="import-fmt"]')) {
          formatField.checked = format === 'both' || formatField.value === format;
          formatField.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const stat = document.getElementById('importStatus');
        if (stat) {
          stat.style.display = 'block';
          stat.textContent = autostart
            ? '// AdmiraStudioImporter conectado · iniciando importación…'
            : '// AdmiraStudioImporter conectado · revisa los datos y pulsa Importar.';
        }
        if(params.get('importTrim')==='1')(await trimReady).openEditor();
        else if (autostart) chromeImportButton?.click();
      }, 0);
    }

    openChromeImporterHandoff();
  }

  // Handoff desde el Consejo (admira.live): ?from=consejo&prompt=…&ar=…&motor=…&autoplay=1
  function bindConsejoHandoff() {
    const params = new URLSearchParams(location.search);
    if (params.get('from') !== 'consejo') return;
    const page = document.body.dataset.page;
    const prompt = (params.get('prompt') || '').trim();
    const ar = params.get('ar') || '';
    const motor = params.get('motor') || '';
    const encMap = { '1:1': 'Cuadrado 1:1', '16:9': 'Horizontal 16:9', '9:16': 'Vertical 9:16' };
    const store = loadStore();
    if (page === 'imagenes') {
      store.imagenes = { ...(store.imagenes || {}) };
      if (prompt) store.imagenes.prompt = prompt;
      if (ar && encMap[ar]) store.imagenes.encuadre = encMap[ar];
      if (motor) {
        store.imagenes.motor = motor;
        store.imagenes.motors = [motor];
      }
      saveStore(store);
      const form = document.getElementById('briefForm');
      if (form) hydrate(form);
      showToast(prompt ? 'Brief recibido desde el Consejo' : 'Conexión desde el Consejo');
      if (params.get('autoplay') === '1' && prompt) {
        setTimeout(() => { try { playImagenes(); } catch (e) { console.warn('[Admira Studio] consejo autoplay', e); } }, 500);
      }
    }
  }


  // ─── Imágenes · galería de la sesión ─────────────────────────────
  // Cada imagen que termina de cargar en #player (motor único o comparativa)
  // se copia a una galería de sesión (últimas IMAGE_GALLERY_MAX) bajo la
  // pantalla. La copia se congela como data: URL cuando el CORS lo permite:
  // las URL de Nano Banana (imagen.admira.store/img?prompt=…) regeneran al
  // volver a pedirse, así que la galería guarda EXACTAMENTE lo que se vio.
  // Solo memoria de la pestaña: no toca localStorage (los base64 pesan megas).
  const IMAGE_GALLERY_MAX = 12;
  const imageGallery = [];
  let imageGallerySeq = 0;

  function galleryFreezeSrc(img) {
    const src = img.currentSrc || img.src || '';
    if (!src || src.startsWith('data:')) return src;
    try {
      if (!img.naturalWidth) return src;
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      cv.getContext('2d').drawImage(img, 0, 0);
      return cv.toDataURL('image/png');
    } catch (_) { return src; }  // canvas tainted (p.ej. Grok sin CORS) → URL original
  }

  function galleryMetaFor(img) {
    const holder = img.closest('.compare-cell, .player-card') || getPlayer();
    const btn = holder && holder.querySelector('.publish-btn[data-publish-meta]');
    let meta = {};
    try { meta = btn ? JSON.parse(btn.dataset.publishMeta) : {}; } catch (_) {}
    let label = '';
    const cell = img.closest('.compare-cell');
    if (cell) label = cell.dataset.motorLabel || '';
    if (!label) {
      const head = holder && holder.querySelector('.player-head');
      label = head ? head.textContent.replace(/^▶\s*IMAGEN\s*·\s*/i, '').split('·')[0].replace(/\s*\([^)]*\)\s*/g, ' ').trim() : '';
    }
    return { meta, label: label || meta.motor || 'Imagen' };
  }

  function addToImageGallery(img) {
    if (!img || img.dataset.fromGallery === '1' || img.dataset.galleryAdded === '1') return;
    if (!img.naturalWidth) return;
    img.dataset.galleryAdded = '1';
    const { meta, label } = galleryMetaFor(img);
    const src = galleryFreezeSrc(img);
    if (!src) return;
    const isData = src.startsWith('data:');
    const mime = isData ? ((src.match(/^data:([^;,]+)/) || [])[1] || 'image/png') : (meta.mime || 'image/png');
    const entry = {
      id: ++imageGallerySeq,
      src,
      label,
      title: (img.dataset && img.dataset.pixerTitle) || '',
      ts: new Date(),
      meta: Object.assign({ type: 'image' }, meta, { url: src, mime }),
    };
    imageGallery.unshift(entry);
    if (imageGallery.length > IMAGE_GALLERY_MAX) imageGallery.length = IMAGE_GALLERY_MAX;
    renderImageGallery(entry.id);
  }

  function renderImageGallery(activeId) {
    const wrap = document.getElementById('imageGalleryWrap');
    const grid = document.getElementById('imageGallery');
    if (!wrap || !grid) return;
    // Conserva el «✅ EN STOCK» de lo ya publicado desde la galería al re-pintar.
    grid.querySelectorAll('.image-gallery-item .publish-btn.done').forEach(b => {
      const id = Number(b.closest('.image-gallery-item')?.dataset.galleryId);
      const e = imageGallery.find(x => x.id === id);
      if (e) e.published = true;
    });
    wrap.hidden = imageGallery.length === 0;
    const isEn = document.documentElement.lang === 'en';
    grid.innerHTML = imageGallery.map(e => {
      const hhmm = e.ts.toLocaleTimeString(isEn ? 'en-GB' : 'es-ES', { hour: '2-digit', minute: '2-digit' });
      const prompt = String(e.meta.prompt || '');
      return `
      <figure class="image-gallery-item${e.id === activeId ? ' is-active' : ''}" data-gallery-id="${e.id}">
        <button type="button" class="image-gallery-thumb" data-gallery-show="${e.id}" title="${escAttr(prompt.slice(0, 200) || (isEn ? 'Show on screen' : 'Ver en pantalla'))}">
          <img src="${e.src}" alt="${escAttr(e.label)}" loading="lazy" data-from-gallery="1">
        </button>
        <figcaption><b>${escAttr(e.label)}</b> <span>${hhmm}</span></figcaption>
        <div class="image-gallery-actions">
          ${downloadBtnHTML({ ...e.meta, title: e.title || prompt }, isEn ? 'Save' : 'Bajar')}
          ${e.published ? '<button type="button" class="btn publish-btn done" disabled>✅ EN STOCK</button>' : publishBtnHTML(e.meta)}
        </div>
      </figure>`;
    }).join('');
  }

  function showGalleryEntry(id) {
    const e = imageGallery.find(x => x.id === id);
    if (!e) return;
    const isEn = document.documentElement.lang === 'en';
    const prompt = String(e.meta.prompt || '');
    showPlayer(`
      <div class="player-card">
        <div class="player-head">▶ IMAGEN · ${escAttr(e.label)} · ${isEn ? 'from gallery' : 'de la galería'}</div>
        <div class="player-img-wrap">
          <img class="player-img" src="${e.src}" alt="generada" data-from-gallery="1" data-pixer-title="${escAttr(e.title)}">
        </div>
        <pre class="player-body">${prompt.replace(/</g, '&lt;')}</pre>
        ${downloadBtnHTML({ ...e.meta, title: e.title || prompt }, isEn ? 'Download image' : 'Descargar imagen')}
        ${publishBtnHTML(e.meta)}
      </div>`);
    document.querySelectorAll('.image-gallery-item.is-active').forEach(x => x.classList.remove('is-active'));
    document.querySelector(`.image-gallery-item[data-gallery-id="${id}"]`)?.classList.add('is-active');
    document.getElementById('imageStage')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function bindImageGallery() {
    if (document.body.dataset.page !== 'imagenes') return;
    const player = getPlayer();
    if (!player) return;
    // load no burbujea → captura. Vale para todos los motores y la comparativa.
    document.addEventListener('load', (ev) => {
      const img = ev.target;
      if (!img || img.tagName !== 'IMG' || !player.contains(img)) return;
      if (!img.matches('img.player-img, .compare-cell-img img')) return;
      addToImageGallery(img);
    }, true);
    document.getElementById('imageGallery')?.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-gallery-show]');
      if (!b) return;
      ev.preventDefault();
      showGalleryEntry(Number(b.dataset.galleryShow));
    });
    document.getElementById('clearImageGallery')?.addEventListener('click', () => {
      imageGallery.length = 0;
      renderImageGallery();
    });
    // Ctrl/⌘ + Enter en el prompt = CREAR IMAGEN
    document.getElementById('i-prompt')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) {
        ev.preventDefault();
        document.getElementById('playOutput')?.click();
      }
    });
  }

  // Init por página
  document.addEventListener('DOMContentLoaded', () => {
    applyDefaults();
    bindImportModal();
    bindXtoreBadge();
    bindSettingsModal();
    renderMotorSelectors();
    renderMotorCatalog();
    const form = document.getElementById('briefForm');
    if (form) {
      hydrate(form);
      bindQuadChrome();
      bindMusicProductionUX();
      bindPersistence(form);
      bindCliente();
      const out = document.getElementById('briefOut');
      const page = document.body.dataset.page;
      const scopeMap = {
        audio: ['audio'],
        musica: ['musica'],
        imagenes: ['imagenes'],
        video: ['video'],
        publicidad: ['publicidad'],
        plataforma: ['audio', 'musica', 'imagenes', 'video'],
      };
      const scope = scopeMap[page] || null;
      if (out) bindBriefActions(out, scope);
      bindPlay(page);
      if (page === 'musica') setDefaultMatrixCover();   // portada Matrix por defecto
      bindGenLyrics();
      bindSegmentedAds();
      bindSendToAdmiraXP();
      bindImageGallery();
      bindConsejoHandoff();

      const demoBtn = document.getElementById('loadDemo');
      if (demoBtn && window.PIXER_DEMO) {
        demoBtn.addEventListener('click', () => loadDemo(window.PIXER_DEMO.fields, window.PIXER_DEMO.chips));
      }
    }
  });

  bindSunoCapsula();
  syncSunoCapsulaPanel();
  window.PIXER = { loadStore, saveStore, buildBrief, showToast, MOTORES, publishToStock, publishBtnHTML };
})();
