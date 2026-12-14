// Etiqueta de entreno de consejero (Carlos, 14-dic-2026): «cada vez que entrenemos un consejero hay que crear la
// etiqueta #entrenoJobs o #entrenoWoz etc. en los n vídeos que se importen al admira.Studio».
// Si la importación viene de «Entrenar consejero» del Win95 (comentario «Entrenar consejero · <persona> #hashtag») o
// trae la marca #consejero<Nombre> / #entreno<Nombre>, se añade #entreno<Nombre>. Espejo en Win95: win95-entrenar-lib.mjs.
export const ENTRENO_CONSEJEROS = Object.freeze({
  csilva: 'Silva', sjobs: 'Jobs', swozniak: 'Woz', wdisney: 'Disney', glucas: 'Lucas', wbuffett: 'Buffett', drams: 'Rams',
  hschultz: 'Schultz', emusk: 'Musk', jhuang: 'Huang', jlasseter: 'Lasseter', jive: 'Ive', rreynolds: 'Reynolds', mmurati: 'Murati',
});
const ALIAS = Object.freeze({
  silva: 'Silva', carlossilva: 'Silva', csilva: 'Silva',
  jobs: 'Jobs', stevejobs: 'Jobs', sjobs: 'Jobs',
  woz: 'Woz', wozniak: 'Woz', stevewozniak: 'Woz', swozniak: 'Woz',
  disney: 'Disney', waltdisney: 'Disney', wdisney: 'Disney',
  lucas: 'Lucas', georgelucas: 'Lucas', glucas: 'Lucas',
  buffett: 'Buffett', warrenbuffett: 'Buffett', wbuffett: 'Buffett',
  rams: 'Rams', dieterrams: 'Rams', drams: 'Rams',
  schultz: 'Schultz', howardschultz: 'Schultz', hschultz: 'Schultz',
  musk: 'Musk', elonmusk: 'Musk', elon: 'Musk', emusk: 'Musk',
  huang: 'Huang', jensenhuang: 'Huang', jensen: 'Huang', jhuang: 'Huang',
  lasseter: 'Lasseter', johnlasseter: 'Lasseter', jlasseter: 'Lasseter',
  ive: 'Ive', jonyive: 'Ive', jive: 'Ive',
  reynolds: 'Reynolds', ryanreynolds: 'Reynolds', rreynolds: 'Reynolds',
  murati: 'Murati', miramurati: 'Murati', mira: 'Murati', mmurati: 'Murati',
});
const clave = t => String(t || '').trim().replace(/^#+/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function tagEntreno(nombre) {
  const n = ENTRENO_CONSEJEROS[clave(nombre)] || ALIAS[clave(nombre)];
  return n ? 'entreno' + n : '';
}

/** Etiqueta #entreno<Nombre> (sin #) que corresponde a esta importación, o '' si no es de entreno de un consejero. */
export function entrenoDeImportacion(tags, ...textos) {
  const lista = (Array.isArray(tags) ? tags : String(tags || '').split(/[,;\n]/)).map(clave).filter(Boolean);
  for (const t of lista) {
    const m = t.match(/^(?:consejero|entreno)([a-z]+)$/);
    if (m && ALIAS[m[1]]) return 'entreno' + ALIAS[m[1]];
  }
  for (const texto of textos) {
    const s = String(texto || '');
    if (!/entrenar\s+consejero/i.test(s)) continue;
    for (const h of s.match(/#[\p{L}\p{N}_-]+/gu) || []) {
      const k = clave(h);
      if (ENTRENO_CONSEJEROS[k]) return 'entreno' + ENTRENO_CONSEJEROS[k];
    }
    for (const [persona, corto] of Object.entries({ 'carlos silva': 'Silva', 'steve jobs': 'Jobs', 'steve wozniak': 'Woz', 'walt disney': 'Disney',
      'george lucas': 'Lucas', 'warren buffett': 'Buffett', 'dieter rams': 'Rams', 'howard schultz': 'Schultz', 'elon musk': 'Musk',
      'jensen huang': 'Huang', 'john lasseter': 'Lasseter', 'jony ive': 'Ive', 'ryan reynolds': 'Reynolds', 'mira murati': 'Murati' })) {
      if (s.toLowerCase().includes(persona)) return 'entreno' + corto;
    }
  }
  return '';
}

/** Añade la etiqueta de entreno si falta, sin pasar de `tope`. */
export function conEntreno(tags, extra, tope = 22) {
  const lista = Array.isArray(tags) ? tags.slice() : [];
  if (!extra || lista.some(t => clave(t) === clave(extra))) return lista;
  if (lista.length >= tope) lista.pop();
  lista.push(extra);
  return lista;
}
