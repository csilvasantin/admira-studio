/* La mesa solo existe en español. En las páginas en inglés se traducen los textos según los escribe, sin tocarla. */
const FRASES = {
  'Creativito · Walt Disney · Leyendas': 'Creativito · Walt Disney · Legends',
  'Repetir': 'Redraw', 'Diseñar': 'Design', 'Cancelar espera': 'Stop waiting', 'Guardar SVG': 'Save SVG',
  'Misión · ¿qué quieres diseñar?': 'Mission · what do you want to design?',
  'Tu diseño': 'Your design', 'Listo para diseñar': 'Ready to design', 'Diseño terminado': 'Design finished',
  'Creativito se gira hacia el lienzo…': 'Creativito turns to the canvas…',
  'Creativito está dibujando tu encargo': 'Creativito is drawing your request',
  '¡Listo! ¿Qué dibujamos ahora?': 'Done! What shall we draw next?',
  'Esperando tu siguiente indicación': 'Waiting for your next request',
  'Creativito está pensando en tu encargo…': 'Creativito is thinking about your request…',
  'Espera cancelada. Puedes cambiar el encargo o volver a intentarlo.': 'Stopped waiting. You can change the request or try again.',
  'Tu misión está guardada. Pulsa Diseñar para ejecutarla.': 'Your mission is saved. Press Design to run it.',
  'Logo de Admira · demo local, sin encargo al consejero.': 'Admira logo · local demo, nothing sent to the adviser.',
  'Tu sesión de admira.studio ha caducado. Vuelve a entrar y repite el encargo.': 'Your admira.studio session has expired. Sign in again and repeat the request.',
  'Tu cuenta no puede encargar diseños a Walt Disney. Los dibujos de ejemplo, como «Dibuja el logo de Nike», sí funcionan.': 'Your account cannot send design requests to Walt Disney. The sample drawings, such as “Dibuja el logo de Nike”, do work.',
  'No se ha podido comprobar tu cuenta. No se ha enviado nada: vuelve a intentarlo.': 'Your account could not be checked. Nothing was sent: please try again.',
  'admira.live no ha aceptado encargos desde admira.studio. No se ha enviado nada.': 'admira.live did not accept requests from admira.studio. Nothing was sent.',
  'No se ha podido confirmar la entrega a Disney. No se reenviará solo, para no duplicar el encargo.': 'Delivery to Disney could not be confirmed. It will not be sent again automatically, to avoid a duplicate request.',
  'No se ha podido consultar el encargo. Se conserva: pulsa Diseñar para volver a mirarlo.': 'The request could not be checked. It is kept: press Design to look again.',
  'Espera unos segundos antes de enviar otro encargo.': 'Wait a few seconds before sending another request.',
  'Nike · demo local, sin encargo al consejero; no es un archivo oficial. Puedes ajustar el encargo.': 'Nike · local demo, nothing sent to the adviser; not an official file. You can adjust the request.',
};
const PATRONES = [
  [/^Dibujando: (.*)$/s, 'Drawing: $1'],
  [/^Creativito está pensando… · (\d+) s$/, 'Creativito is thinking… · $1 s'],
  [/^Sigo esperando la respuesta del consejero… · (\d+) s$/, 'Still waiting for the adviser… · $1 s'],
  [/^Walt Disney · encargo #(.+) · esperando acuse$/, 'Walt Disney · request #$1 · waiting for receipt'],
  [/^Walt Disney · encargo #(.+) · recibido$/, 'Walt Disney · request #$1 · received'],
  [/^Walt Disney · encargo #(.+) · diseñando$/, 'Walt Disney · request #$1 · designing'],
  [/^Walt Disney · encargo #(.+) · dibujo recibido$/, 'Walt Disney · request #$1 · drawing received'],
  [/^(.*) · encargo #(\d+) a Walt Disney · boceto vectorial\. Puedes ajustar el encargo y volver a diseñar\.$/s, '$1 · request #$2 to Walt Disney · vector sketch. You can adjust the request and design again.'],
];

export function enIngles(texto) {
  const limpio = texto.trim();
  if (Object.hasOwn(FRASES, limpio)) return FRASES[limpio];
  for (const [patron, ingles] of PATRONES) if (patron.test(limpio)) return limpio.replace(patron, ingles);
  return texto; // Lo que no está en la lista, como un título o un error, se deja como viene.
}

export function traducir(raiz) {
  const nodo = n => {
    if (n.nodeType === 3) { const t = enIngles(n.data); if (t !== n.data) n.data = t; }
    // El dibujo no se toca: sus textos son parte del diseño.
    else if (n.nodeType === 1 && !n.closest('.lienzo')) n.childNodes.forEach(nodo);
  };
  nodo(raiz);
  new MutationObserver(cambios => cambios.forEach(c => {
    if (c.type === 'characterData') nodo(c.target); else c.addedNodes.forEach(nodo);
  })).observe(raiz, {childList: true, subtree: true, characterData: true});
}
