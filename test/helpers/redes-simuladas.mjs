/* Google (OAuth y YouTube), LinkedIn y el Stock de mentira, para probar el exportador con los proveedores de verdad.
 * No son respuestas preparadas: guardan lo que reciben y exigen lo mismo que exige la red (PKCE, dirección de vuelta,
 * cabeceras, trozos contiguos, partes en orden…). Si el código pide algo mal, responden con el error, no con un éxito.
 *
 *   const redes = crearRedes({indice: [items del Stock], ficheros: {'/stock/<id>/<fichero>': {bytes, mime}}});
 *   redes.f                              → se pasa como data.fetchImpl
 *   redes.env                            → client_id y client_secret, inventados en cada ejecución
 *   redes.consentir(url, {cuenta, sin})  → lo que hace la persona en la pantalla de permiso. Devuelve la dirección de vuelta
 *   redes.cancelar(url)                  → ídem, pulsando «Cancelar»
 *   redes.romper(casa, como)             → estropea UNA petición que cumpla casa(u, init). `como`:
 *                                            'no-llega'  se corta antes de que la red la atienda
 *                                            'sin-respuesta'  la red la atiende y la respuesta se pierde
 *                                            'a-medias'  la red recibe la mitad del trozo y se corta (subida de YouTube)
 *                                            Response    contesta eso
 *   redes.antes = async (u, init) => …   → se espera antes de cada salida: sirve para parar una subida a mitad
 *   redes.youtube.videos · redes.linkedin.posts · redes.linkedin.medios → lo que ha quedado publicado o subido
 *   redes.secretos                       → todo lo que no puede aparecer nunca en una respuesta nuestra
 *   redes.salidas                        → [{metodo, host, ruta}], en orden
 */
import {createHash, randomBytes} from 'node:crypto';

const MiB = 1024 * 1024, TROZO_MINIMO = 256 * 1024, PARTE_LINKEDIN = 4 * MiB;
const azar = () => randomBytes(24).toString('base64url');
export const huella = bytes => createHash('sha256').update(bytes).digest('hex');
const exigir = (condicion, que) => { if (!condicion) throw new Rechazada(que); };

// Petición mal hecha: la red contesta 400 y la prueba puede ver por qué en `redes.rechazos`.
class Rechazada extends Error {}

export function crearRedes({indice = [], ficheros = {}, vueltas = 1} = {}) {
  const secretos = new Set(), averias = [], rechazos = [], salidas = [];
  const secreto = () => { const s = azar(); secretos.add(s); return s; };
  const env = {
    REDES_YOUTUBE_CLIENT_ID: 'app-de-youtube', REDES_YOUTUBE_CLIENT_SECRET: secreto(),
    REDES_LINKEDIN_CLIENT_ID: 'app-de-linkedin', REDES_LINKEDIN_CLIENT_SECRET: secreto(),
  };
  // Quién puede entrar en cada red. `consentir` elige una.
  const cuentas = {
    youtube: [{id: 'cuenta-1', canal: 'UCstarbucks1', nombre: 'Starbucks España', foto: 'https://yt3.ggpht.com/canal-1.png'},
      {id: 'cuenta-2', canal: 'UCotro2', nombre: 'Otro canal', foto: ''}],
    linkedin: [{id: 'ana-1', nombre: 'Ana López', foto: 'https://media.licdn.com/ana.png'}, {id: 'bea-2', nombre: 'Bea Ruiz', foto: ''}],
  };
  const codigos = new Map();  // code → autorización pendiente de canjear
  const youtube = {accesos: new Map(), renovaciones: new Map(), sesiones: new Map(), videos: new Map(), revocadas: [], aperturas: 0};
  const linkedin = {accesos: new Map(), medios: new Map(), subidas: new Map(), posts: []};

  // ---------------------------------------------------------------- la persona, en la pantalla de permiso

  const redDe = u => ({'accounts.google.com': 'youtube', 'www.linkedin.com': 'linkedin'})[u.hostname];

  function consentir(url, {cuenta = 0, sin = ''} = {}) {
    const u = new URL(url), red = redDe(u), q = u.searchParams;
    exigir(red && u.pathname === {youtube: '/o/oauth2/v2/auth', linkedin: '/oauth/v2/authorization'}[red], 'dirección de autorización');
    exigir(q.get('client_id') === env[`REDES_${red.toUpperCase()}_CLIENT_ID`] && q.get('response_type') === 'code', 'client_id o response_type');
    exigir(q.get('redirect_uri')?.endsWith(`/api/redes/${red}/callback`), 'redirect_uri');
    exigir(q.get('state')?.length >= 32, 'state');
    if (red === 'youtube') {
      exigir(q.get('code_challenge')?.length === 43 && q.get('code_challenge_method') === 'S256', 'PKCE');
      exigir(q.get('access_type') === 'offline' && q.get('prompt').includes('consent'), 'sin permiso duradero');
    }
    const code = secreto();
    codigos.set(code, {red, cuenta: cuentas[red][cuenta], redireccion: q.get('redirect_uri'), reto: q.get('code_challenge'),
      permisos: q.get('scope').split(' ').filter(p => p !== sin)});
    return `${q.get('redirect_uri')}?${new URLSearchParams({state: q.get('state'), code})}`;
  }

  function cancelar(url) {
    const q = new URL(url).searchParams;
    const error = redDe(new URL(url)) === 'youtube' ? 'access_denied' : 'user_cancelled_login';
    return `${q.get('redirect_uri')}?${new URLSearchParams({state: q.get('state'), error})}`;
  }

  // Un code vale una vez, y solo para la dirección de vuelta con la que se pidió.
  function gastarCodigo(red, datos) {
    const a = codigos.get(datos.get('code'));
    codigos.delete(datos.get('code'));
    const bueno = a && a.red === red && a.redireccion === datos.get('redirect_uri');
    const reto = red !== 'youtube' || createHash('sha256').update(datos.get('code_verifier') || '').digest('base64url') === a?.reto;
    return bueno && reto ? a : null;
  }

  const esCliente = (red, datos) => ['ID', 'SECRET'].every(x => datos.get(`client_${x.toLowerCase()}`) === env[`REDES_${red.toUpperCase()}_CLIENT_${x}`]);
  const leerForm = async init => new URLSearchParams(await new Response(init.body).text());
  const portador = init => /^Bearer (.+)$/.exec(new Headers(init.headers).get('authorization') || '')?.[1];
  const bytesDe = async init => Buffer.from(await new Response(init.body).arrayBuffer());

  // ---------------------------------------------------------------- Stock

  function stock(u, init) {
    if (u.pathname === '/stock/index.json') return Response.json({items: indice});
    const fichero = ficheros[u.pathname];
    if (!fichero) return new Response('no está', {status: 404});
    const [, a, b] = /^bytes=(\d+)-(\d+)$/.exec(new Headers(init.headers).get('range')).map(Number);
    const fin = Math.min(b, fichero.bytes.length - 1);
    // En pedazos irregulares: los límites de lectura de un stream no tienen por qué coincidir con nada.
    let en = a;
    const body = new ReadableStream({pull(c) {
      if (en > fin) return c.close();
      const hasta = Math.min(en + 65_537, fin + 1);
      c.enqueue(new Uint8Array(fichero.bytes.subarray(en, hasta)));
      en = hasta;
    }});
    return new Response(body, {status: 206, headers: {'Content-Range': `bytes ${a}-${fin}/${fichero.bytes.length}`,
      'Content-Length': String(fin - a + 1), 'Content-Type': fichero.mime}});
  }

  // ---------------------------------------------------------------- Google

  const errorYoutube = (status, reason) => Response.json({error: {code: status, message: 'texto de Google', errors: [{reason}]}}, {status});
  const tokenGoogle = cuenta => { const t = secreto(); youtube.accesos.set(t, cuenta); return t; };

  async function google(u, init) {
    if (u.hostname === 'oauth2.googleapis.com') {
      const datos = await leerForm(init);
      if (u.pathname === '/revoke') {
        const cuenta = youtube.renovaciones.get(datos.get('token')) || youtube.accesos.get(datos.get('token'));
        if (!cuenta) return Response.json({error: 'invalid_token'}, {status: 400});
        // Como Google: cae todo lo de esa cuenta con nuestra app, no solo ese token.
        for (const mapa of [youtube.accesos, youtube.renovaciones]) for (const [t, c] of mapa) if (c === cuenta) mapa.delete(t);
        youtube.revocadas.push(cuenta.id);
        return Response.json({});
      }
      if (!esCliente('youtube', datos)) return Response.json({error: 'invalid_client'}, {status: 401});
      if (datos.get('grant_type') === 'refresh_token') {
        const cuenta = youtube.renovaciones.get(datos.get('refresh_token'));
        if (!cuenta) return Response.json({error: 'invalid_grant'}, {status: 400});
        return Response.json({access_token: tokenGoogle(cuenta), expires_in: 3599, token_type: 'Bearer'});
      }
      const a = gastarCodigo('youtube', datos);
      if (!a) return Response.json({error: 'invalid_grant'}, {status: 400});
      const refresh = secreto();
      youtube.renovaciones.set(refresh, a.cuenta);
      const carga = Buffer.from(JSON.stringify({iss: 'https://accounts.google.com', aud: env.REDES_YOUTUBE_CLIENT_ID, sub: a.cuenta.id})).toString('base64url');
      secretos.add(carga);
      return Response.json({access_token: tokenGoogle(a.cuenta), refresh_token: refresh, expires_in: 3599, scope: a.permisos.join(' '),
        token_type: 'Bearer', id_token: `cabecera.${carga}.firma`});
    }

    const cuenta = youtube.accesos.get(portador(init));
    if (!cuenta) return errorYoutube(401, 'authError');
    if (u.pathname === '/youtube/v3/channels') {
      exigir(u.searchParams.get('mine') === 'true', 'mine=true');
      return Response.json({items: [{id: cuenta.canal, snippet: {title: cuenta.nombre, thumbnails: {medium: {url: cuenta.foto}}}}]});
    }
    if (u.pathname === '/youtube/v3/videos') {
      const video = youtube.videos.get(u.searchParams.get('id'));
      if (!video) return Response.json({items: []});
      video.consultas++;
      const status = video.consultas > vueltas ? {uploadStatus: 'processed'} : {uploadStatus: 'uploaded'};
      return Response.json({items: [{id: video.id, status, processingDetails: {processingStatus: 'processing'}}]});
    }
    exigir(u.pathname === '/upload/youtube/v3/videos', `ruta de YouTube ${u.pathname}`);
    return init.method === 'POST' ? abrirYoutube(u, init, cuenta) : recibirYoutube(u, init, cuenta);
  }

  async function abrirYoutube(u, init, cuenta) {
    const h = new Headers(init.headers), recurso = JSON.parse(init.body);
    exigir(u.searchParams.get('uploadType') === 'resumable' && u.searchParams.get('part') === 'snippet,status', 'parámetros de videos.insert');
    // Sin privacidad, YouTube publicaría en abierto: aquí es un fallo del exportador.
    exigir(['public', 'private', 'unlisted'].includes(recurso.status.privacyStatus), 'privacyStatus');
    exigir(typeof recurso.status.selfDeclaredMadeForKids === 'boolean', 'selfDeclaredMadeForKids');
    youtube.aperturas++;
    const id = secreto();
    youtube.sesiones.set(id, {cuenta, recurso, mime: h.get('x-upload-content-type'), total: Number(h.get('x-upload-content-length')), recibido: Buffer.alloc(0), video: null});
    return new Response(null, {status: 200, headers: {Location: `https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=${id}`}});
  }

  async function recibirYoutube(u, init, cuenta) {
    exigir(init.method === 'PUT', 'método');
    const s = youtube.sesiones.get(u.searchParams.get('upload_id'));
    if (!s || s.cuenta !== cuenta) return new Response(null, {status: 404});
    const h = new Headers(init.headers);
    const [, desde, hasta, total] = /^bytes (?:\*|(\d+)-(\d+))\/(\d+)$/.exec(h.get('content-range'));
    exigir(Number(total) === s.total, 'tamaño total distinto del anunciado');
    if (desde !== undefined) {
      let trozo = await bytesDe(init);
      exigir(Number(desde) === s.recibido.length, `trozo en ${desde}, se esperaba ${s.recibido.length}`);
      exigir(trozo.length === Number(hasta) - Number(desde) + 1 && Number(h.get('content-length')) === trozo.length, 'longitud del trozo');
      exigir(Number(hasta) + 1 === s.total || trozo.length % TROZO_MINIMO === 0, 'trozo que no es múltiplo de 256 KB');
      if (init.aMedias) trozo = trozo.subarray(0, Math.floor(trozo.length / 2 / TROZO_MINIMO) * TROZO_MINIMO);
      s.recibido = Buffer.concat([s.recibido, trozo]);
    }
    if (s.recibido.length < s.total) {
      return new Response(null, {status: 308, headers: s.recibido.length ? {Range: `bytes=0-${s.recibido.length - 1}`} : {}});
    }
    if (!s.video) {
      s.video = {id: `video-${youtube.videos.size + 1}`, canal: cuenta.canal, recurso: s.recurso, mime: s.mime, bytes: s.recibido, consultas: 0};
      youtube.videos.set(s.video.id, s.video);
    }
    return Response.json({id: s.video.id}, {status: 201});
  }

  // ---------------------------------------------------------------- LinkedIn

  const errorLinkedin = (status, code) => Response.json({status, code, message: 'texto de LinkedIn'}, {status});

  async function redLinkedin(u, init) {
    if (u.pathname === '/oauth/v2/accessToken') {
      const datos = await leerForm(init);
      if (!esCliente('linkedin', datos)) return Response.json({error: 'invalid_client'}, {status: 401});
      const a = gastarCodigo('linkedin', datos);
      if (!a) return Response.json({error: 'invalid_request'}, {status: 400});
      const access = secreto();
      linkedin.accesos.set(access, a.cuenta);
      return Response.json({access_token: access, expires_in: 5_184_000, scope: a.permisos.join(',')});
    }
    if (u.pathname.startsWith('/dms-uploads/')) return recibirLinkedin(u, init);

    const cuenta = linkedin.accesos.get(portador(init));
    if (!cuenta) return errorLinkedin(401, 'EXPIRED_ACCESS_TOKEN');
    if (u.pathname === '/v2/userinfo') return Response.json({sub: cuenta.id, name: cuenta.nombre, picture: cuenta.foto});

    const h = new Headers(init.headers), autor = `urn:li:person:${cuenta.id}`;
    exigir(/^20\d{4}$/.test(h.get('linkedin-version')) && h.get('x-restli-protocol-version') === '2.0.0', 'cabeceras de versión');
    const cuerpo = init.body ? JSON.parse(init.body) : null, accion = u.searchParams.get('action');
    if (accion === 'initializeUpload') {
      const {owner, fileSizeBytes} = cuerpo.initializeUploadRequest, video = u.pathname === '/rest/videos';
      exigir(owner === autor, 'owner de otra persona');
      const medio = {urn: `urn:li:${video ? 'video' : 'image'}:M${linkedin.medios.size + 1}`, autor, video, total: fileSizeBytes, partes: [], token: secreto(), listo: false, consultas: 0};
      linkedin.medios.set(medio.urn, medio);
      const direccion = (desde, hasta) => {
        const id = secreto();
        linkedin.subidas.set(id, {medio, desde, hasta});
        return `https://www.linkedin.com/dms-uploads/${id}`;
      };
      const caduca = Date.now() + 3600_000;
      if (!video) return Response.json({value: {image: medio.urn, uploadUrl: direccion(), uploadUrlExpiresAt: caduca}});
      const uploadInstructions = [];
      for (let en = 0; en < fileSizeBytes; en += PARTE_LINKEDIN) {
        const hasta = Math.min(en + PARTE_LINKEDIN, fileSizeBytes) - 1;
        uploadInstructions.push({uploadUrl: direccion(en, hasta), firstByte: en, lastByte: hasta});
      }
      return Response.json({value: {video: medio.urn, uploadToken: medio.token, uploadInstructions, uploadUrlsExpireAt: caduca}});
    }
    if (accion === 'finalizeUpload') {
      const {video, uploadToken, uploadedPartIds} = cuerpo.finalizeUploadRequest, medio = linkedin.medios.get(video);
      exigir(medio?.autor === autor && uploadToken === medio.token, 'finalizar un vídeo ajeno');
      const partes = uploadedPartIds.map(id => medio.partes.find(p => p.etag === id));
      exigir(partes.every(Boolean), 'parte desconocida');
      medio.bytes = Buffer.concat(partes.map(p => p.bytes));
      exigir(medio.bytes.length === medio.total, 'faltan partes');
      return new Response(null, {status: 200});
    }
    if (init.method === 'GET' && u.pathname.startsWith('/rest/videos/')) {
      const medio = linkedin.medios.get(decodeURIComponent(u.pathname.slice('/rest/videos/'.length)));
      if (!medio?.bytes) return errorLinkedin(404, 'NOT_FOUND');
      medio.listo = ++medio.consultas > vueltas;
      return Response.json({status: medio.listo ? 'AVAILABLE' : 'PROCESSING'});
    }
    exigir(u.pathname === '/rest/posts' && init.method === 'POST', `ruta de LinkedIn ${u.pathname}`);
    const medio = linkedin.medios.get(cuerpo.content.media.id);
    exigir(medio?.bytes && medio.autor === autor && cuerpo.author === autor, 'post con un medio ajeno o sin subir');
    exigir(['PUBLIC', 'CONNECTIONS'].includes(cuerpo.visibility) && cuerpo.lifecycleState === 'PUBLISHED', 'visibilidad');
    if (medio.video && !medio.listo) return errorLinkedin(422, 'MEDIA_ASSET_WAITING_UPLOAD');
    const id = `urn:li:share:${7000 + linkedin.posts.length}`;
    linkedin.posts.push({id, cuerpo, bytes: medio.bytes});
    return new Response(null, {status: 201, headers: {'x-restli-id': id}});
  }

  async function recibirLinkedin(u, init) {
    const subida = linkedin.subidas.get(u.pathname.slice('/dms-uploads/'.length));
    if (!subida) return new Response(null, {status: 401});
    const bytes = await bytesDe(init), {medio, desde, hasta} = subida;
    exigir(Number(new Headers(init.headers).get('content-length')) === bytes.length, 'Content-Length');
    // Justo al revés una que otra: el vídeo no admite el token del cliente y la imagen lo necesita.
    exigir(Boolean(portador(init)) === !medio.video, 'Authorization');
    if (!medio.video) {
      exigir(linkedin.accesos.has(portador(init)), 'token caducado');
      medio.bytes = bytes;
      return new Response(null, {status: 201});
    }
    exigir(bytes.length === hasta - desde + 1, 'longitud de la parte');
    const etag = `parte-${medio.partes.length + 1}`;
    medio.partes.push({etag, bytes});
    return new Response(null, {status: 200, headers: {ETag: `"${etag}"`}});
  }

  // ---------------------------------------------------------------- salida única

  const HOSTS = {'stock.admira.store': stock, 'oauth2.googleapis.com': google, 'www.googleapis.com': google,
    'www.linkedin.com': redLinkedin, 'api.linkedin.com': redLinkedin};

  async function f(url, init = {}) {
    const u = new URL(url);
    if (!Object.hasOwn(HOSTS, u.hostname)) throw new Error(`salida no prevista: ${u.hostname}`);
    salidas.push({metodo: init.method || 'GET', host: u.hostname, ruta: u.pathname});
    if (init.redirect !== 'manual') throw new Error('toda salida debe llevar redirect: manual');
    if (redes.antes) await redes.antes(u, init);
    const n = averias.findIndex(a => a.casa(u, init)), averia = n < 0 ? null : averias.splice(n, 1)[0].como;
    if (averia instanceof Response) return averia;
    if (averia === 'no-llega') throw new TypeError('fetch failed');
    let respuesta;
    try {
      respuesta = await HOSTS[u.hostname](u, averia === 'a-medias' ? {...init, aMedias: true} : init);
    } catch (e) {
      if (!(e instanceof Rechazada)) throw e;
      rechazos.push(e.message);
      return Response.json({message: 'petición mal hecha'}, {status: 400});
    }
    if (averia) throw new TypeError('fetch failed');
    return respuesta;
  }

  const redes = {f, env, cuentas, antes: null, consentir, cancelar, secretos, rechazos, salidas, youtube, linkedin, averias,
    romper: (casa, como) => averias.push({casa, como})};
  return redes;
}

// Ayudas para `romper`: el n-ésimo trozo con datos hacia YouTube, una parte hacia LinkedIn, el post.
export const trozoYoutube = (u, init) => u.pathname.startsWith('/upload/') && init.method === 'PUT' && !/\*/.test(new Headers(init.headers).get('content-range'));
export const parteLinkedin = u => u.pathname.startsWith('/dms-uploads/');
export const postLinkedin = (u, init) => u.pathname === '/rest/posts' && init.method === 'POST';

// Bytes que no se repiten por trozos: un trozo perdido, repetido o cambiado de sitio cambia la huella.
export function fichero(tamano, mime = 'video/mp4') {
  const bytes = Buffer.alloc(tamano);
  let x = 2463534242;
  for (let i = 0; i + 4 <= tamano; i += 4) {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    bytes.writeInt32LE(x | 0, i);
  }
  return {bytes, mime};
}
