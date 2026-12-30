// Módulo de categoría «Ideas» y visor protegido por contraseña de Telegram para capturas de email.
const esc = (s) => String(s || '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let overlayEl = null;

function ensureOverlay() {
  if (overlayEl && overlayEl.isConnected) return overlayEl;
  overlayEl = document.createElement('div');
  overlayEl.className = 'idea-email-overlay';
  overlayEl.hidden = true;
  overlayEl.setAttribute('role', 'dialog');
  overlayEl.setAttribute('aria-modal', 'true');
  overlayEl.addEventListener('click', (e) => {
    if (e.target === overlayEl) closeOverlay();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlayEl && !overlayEl.hidden) closeOverlay();
  });
  document.body.appendChild(overlayEl);
  return overlayEl;
}

function closeOverlay() {
  if (!overlayEl) return;
  overlayEl.hidden = true;
  overlayEl.innerHTML = '';
}

export function isIdeaItem(it) {
  return Boolean(it && it.type === 'idea');
}

export function renderIdeaCardPreview(it) {
  const consejero = it?.idea?.consejero || 'Consejo';
  const isPriv = Boolean(it?.ideaPrivate || it?.ideaSource === 'email' || it?.idea?.emailPrivado);
  const pill = isPriv ? `🔒 Email privado · ${esc(consejero)}` : `💡 ${esc(consejero)}`;
  return `<div class="stock-idea-card-wrap">
    <img src="${esc(it.url)}" alt="${esc(it.title || 'Idea')}" loading="lazy">
    <span class="stock-idea-lock-pill">${pill}</span>
  </div>`;
}

export function renderIdeaLightboxHtml(it) {
  const idea = it?.idea || {};
  const isPriv = Boolean(it?.ideaPrivate || it?.ideaSource === 'email' || idea.emailPrivado);
  const consejero = idea.consejero || 'Consejo AdmiraNeXT';
  const dia = idea.dia || '';
  const titulo = idea.titulo || it.title || 'Idea';
  const lema = idea.lema || it.prompt || '';
  const resumen = idea.resumen || it.comment || '';
  const adaptacion = idea.adaptacion || '';
  const motivo = idea.motivoAsignacion || '';
  const pe = idea.primerEncargo || null;
  const pdfUrl = idea.pdf || (idea.pieza ? `https://www.admira.live/api/consejo/ideas-consejeros?pdf=${encodeURIComponent(idea.pieza)}` : '');

  return `<div class="stock-idea-lightbox" data-idea-id="${esc(it.id)}">
    <div class="stock-idea-lb-head">
      <span class="stock-idea-badge">💡 Idea ${it.num ? '#' + esc(it.num) : ''} · ${esc(consejero)}</span>
      <span class="stock-idea-badge">${isPriv ? '🔒 Fuente: email privado' : '📌 Fuente: ' + esc(idea.fuente || 'consejo')}${dia ? ' · ' + esc(dia) : ''}</span>
    </div>
    <h3 class="stock-idea-title">${esc(titulo)}</h3>
    ${lema ? `<p class="stock-idea-lema">${esc(lema)}</p>` : ''}
    <div class="stock-idea-grid">
      <div class="stock-idea-box">
        <h4>Resumen de la idea</h4>
        <div>${esc(resumen)}</div>
      </div>
      ${adaptacion ? `<div class="stock-idea-box">
        <h4>Adaptación a AdmiraNeXT</h4>
        <div>${esc(adaptacion)}</div>
      </div>` : ''}
      ${motivo ? `<div class="stock-idea-box">
        <h4>Por qué este consejero</h4>
        <div>${esc(motivo)}</div>
      </div>` : ''}
      ${pe && pe.texto ? `<div class="stock-idea-box">
        <h4>Primer encargo propuesto</h4>
        <div><strong>${esc(pe.agente || '')} (${esc(pe.equipo || '')})</strong> · ${esc(pe.pata || '')}<br>${esc(pe.texto)}</div>
      </div>` : ''}
    </div>
    ${isPriv ? `<div class="stock-idea-email-gate">
      <p>🔒 <strong>Captura de email protegida.</strong> En el listado y miniaturas el contenido permanece oculto. Para ver el email original en pantalla completa, introduce la contraseña de Telegram.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn primary" data-act="idea-email-fullscreen" data-id="${esc(it.id)}">🔓 Ver email en pantalla completa</button>
        ${pdfUrl ? `<a class="btn" href="${esc(pdfUrl)}" target="_blank" rel="noopener">📄 Ver PDF</a>` : ''}
      </div>
    </div>` : (pdfUrl ? `<div><a class="btn" href="${esc(pdfUrl)}" target="_blank" rel="noopener">📄 Ver PDF</a></div>` : '')}
  </div>`;
}

async function openFullscreenEmail(it) {
  const ov = ensureOverlay();
  const id = it.id;
  const mediaUrl = `/api/ideas-email/media?id=${encodeURIComponent(id)}&t=${Date.now()}`;
  ov.hidden = false;
  ov.innerHTML = `<div class="idea-email-fullscreen">
    <div class="idea-email-fs-bar">
      <span>🔓 <strong>Email original · Idea #${esc(it.num || '')}</strong> · ${esc(it.title || '')} (sesión corta activa)</span>
      <div style="display:flex;gap:8px">
        <button type="button" class="btn" data-fs-lock>🔒 Bloquear ahora</button>
        <button type="button" class="btn" data-fs-close>✕ Cerrar</button>
      </div>
    </div>
    <div class="idea-email-fs-body">
      <img src="${esc(mediaUrl)}" alt="Captura de email desbloqueada">
    </div>
  </div>`;
  ov.querySelector('[data-fs-close]')?.addEventListener('click', closeOverlay);
  ov.querySelector('[data-fs-lock]')?.addEventListener('click', async () => {
    await fetch('/api/ideas-email/unlock', { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
    closeOverlay();
  });
}

async function promptTelegramPassword(it) {
  // Primero comprobamos si ya tiene sesión corta activa
  try {
    const st = await fetch('/api/ideas-email/unlock', { credentials: 'same-origin' }).then(r => r.json());
    if (st && st.ok && st.unlocked) {
      return openFullscreenEmail(it);
    }
  } catch {}

  const ov = ensureOverlay();
  ov.hidden = false;
  ov.innerHTML = `<form class="idea-email-dialog" data-pw-form>
    <h3>🔒 Contraseña de Telegram requerida</h3>
    <p>Los emails fuente suelen ser privados. Introduce la contraseña de Telegram para ver esta captura en pantalla completa durante 10 minutos.</p>
    <input type="password" name="password" placeholder="Contraseña de Telegram" autocomplete="off" required autofocus>
    <p class="idea-email-err" data-pw-err></p>
    <div class="idea-email-actions">
      <button type="button" class="btn" data-pw-cancel>Cancelar</button>
      <button type="submit" class="btn primary" data-pw-submit>Desbloquear</button>
    </div>
  </form>`;

  const form = ov.querySelector('[data-pw-form]');
  const input = form.querySelector('input[name="password"]');
  const errEl = form.querySelector('[data-pw-err]');
  const submitBtn = form.querySelector('[data-pw-submit]');
  ov.querySelector('[data-pw-cancel]')?.addEventListener('click', closeOverlay);
  setTimeout(() => input?.focus(), 30);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.textContent = '';
    submitBtn.disabled = true;
    try {
      const r = await fetch('/api/ideas-email/unlock', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: input.value }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok && d.unlocked) {
        input.value = '';
        await openFullscreenEmail(it);
        return;
      }
      if (r.status === 429) {
        const mins = Math.max(1, Math.ceil((Number(d.retryAfterSeconds) || 900) / 60));
        errEl.textContent = `Demasiados intentos fallidos. Espera ${mins} min antes de reintentar.`;
      } else {
        const rem = Number.isInteger(d.remainingAttempts) ? ` (quedan ${d.remainingAttempts} intentos)` : '';
        errEl.textContent = `Contraseña incorrecta${rem}.`;
      }
      input.select();
    } catch {
      errEl.textContent = 'No se pudo verificar la contraseña. Reintenta.';
    } finally {
      submitBtn.disabled = false;
    }
  });
}

export function bindIdeaLightbox(container, it) {
  if (!container || !it) return;
  const btn = container.querySelector('[data-act="idea-email-fullscreen"]');
  if (btn) {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      promptTelegramPassword(it);
    });
  }
}

window.AdmiraStockIdeas = {
  isIdeaItem,
  renderIdeaCardPreview,
  renderIdeaLightboxHtml,
  bindIdeaLightbox,
  promptTelegramPassword,
};
