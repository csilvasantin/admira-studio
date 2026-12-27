// Entrega voluntaria desde la mesa autenticada. Nunca se reenvían la sesión,
// el SVG, el identificador de Disney ni la respuesta del servicio.
export function editorOrigin(host) {
  return ['ainimation.studio','www.ainimation.studio'].includes(host) ? 'https://' + host : null;
}

export function accepts(event, peer, origin, id) {
  return !!peer && !!origin && event.source === peer && event.origin === origin &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) && event.data?.id === id;
}

async function png(url, svg) {
  const box = svg.viewBox.baseVal;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = Math.min(800, Math.max(1, Math.round(1200 * box.height / box.width)));
  // La fuente es la copia final que ofrece «Guardar SVG», previa a la animación.
  const img = new Image();
  img.src = url;
  await img.decode();
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const data = canvas.toDataURL('image/png');
  if (data.length > 820000) throw Error();
  return data;
}

export function connectEditor({preparar, en, ultimo}) {
  const params = new URLSearchParams(location.search);
  const id = params.get('ainimation'), peer = window.opener;
  const origin = editorOrigin(params.get('editor'));
  if (!peer || !origin || window !== top || !id) return;
  const t = (es, english) => en ? english : es;
  const post = (type, extra = {}) => peer.postMessage({type, id, ...extra}, origin);
  let attached = false, delivered = false;
  const message = document.createElement('span'), send = document.createElement('button');
  const bar = document.createElement('div');
  bar.style.cssText = 'background:#211e30;color:white;padding:8px;display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;font:13px system-ui';
  send.type = 'button';
  send.className = 'btn';
  send.style.cssText = 'min-height:32px;font:bold 13px system-ui';
  send.textContent = t('Usar en AInimation','Use in AInimation');
  message.setAttribute('role','status');
  const workshop = document.querySelector('#asistf .body');
  const download = () => workshop.querySelector('#asistTaller header a[download]:not([hidden])');
  const valid = () => download() && workshop.querySelector('#asistEncargo').value.trim() === ultimo();
  function refresh() { send.disabled = !valid() || delivered; }

  addEventListener('message', async event => {
    if (!accepts(event, peer, origin, id)) return;
    if (event.data.type === 'ain:accepted' && delivered) {
      message.textContent = t('Dibujo recibido. Vuelve al editor para aplicarlo.', 'Drawing received. Return to the editor to apply it.');
      peer.focus();
      return;
    }
    const brief = event.data.brief;
    if (attached || event.data.type !== 'ain:brief' || typeof brief !== 'string' || !brief.trim() || brief.length > 800) return;
    attached = true;
    await preparar(brief, true);
    bar.append(message, send);
    workshop.prepend(bar);
    message.textContent = t('Revisa el encargo y pulsa Diseñar. Después puedes enviar el dibujo.', 'Review the brief and press Design. Then send the drawing.');
    new MutationObserver(refresh).observe(workshop.querySelector('#asistTaller'), {attributes:true,subtree:true,attributeFilter:['hidden','href']});
    workshop.addEventListener('input',refresh);
    refresh();
    post('creativito:connected');
  });
  send.onclick = async () => {
    if (!valid() || send.disabled) return;
    const url = download().href;
    send.disabled = true;
    try {
      const data = await png(url,workshop.querySelector('.lienzo svg'));
      if (download()?.href !== url || !valid() || peer.closed) throw Error();
      delivered = true;
      post('creativito:drawing',{image:data});
      message.textContent = t('Enviado. Si cerraste el editor, guarda el SVG.', 'Sent. Save the SVG if the editor was closed.');
    } catch {
      message.textContent = t('No se pudo entregar. Guarda el SVG para conservarlo.', 'Delivery failed. Save the SVG to keep the drawing.');
      refresh();
    }
  };
  post('creativito:ready');
}
