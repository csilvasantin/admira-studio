import {handleAuth, hasSession, safeReturnTo, sessionInfo} from './_auth.js';
import {withAvatar} from './_avatar-loader.js';
import {studioHomeForGuest} from './_studio-home.js';
import {withPresence} from './_live-presence.js';

const PUBLIC_EXTENSION_DOCUMENTS = new Set([
  '/extensions/admira-studio-importer/privacy',
  '/extensions/admira-studio-importer/privacy.html',
  '/extensions/admira-studio-importer/support',
  '/extensions/admira-studio-importer/support.html',
  // Solo el número de versión publicada en la Chrome Web Store; lo lee el aviso de actualización 1.0.13.
  '/extensions/admira-studio-importer/release.json',
]);

// Privacidad y términos se leen sin cuenta: Google y LinkedIn lo exigen para verificar la conexión de cuentas.
const PUBLIC_LEGAL_DOCUMENT = /^\/(?:en\/)?(?:privacidad|privacy|terminos|terms)(?:\.html|\/)?$/;

// La ventana que publica en las cuentas de los clientes no carga nada de fuera: un script ajeno podría publicar o
// desconectar con la sesión de quien la tiene abierta. Solo se admiten imágenes de las cuentas y medios del Stock.
const PUBLISH_PAGE_HEADERS = {
  'content-security-policy':[
    "default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'self'",
    "img-src 'self' data: https://stock.admira.store https://yt3.ggpht.com https://yt3.googleusercontent.com https://media.licdn.com",
    'media-src https://stock.admira.store', "font-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  ].join('; '),
  'referrer-policy':'no-referrer',
  'x-content-type-options':'nosniff',
  'cache-control':'no-store',
};

// El avatar digital se añade a las páginas que ya pasaron la verja (encargo avatar · 4-oct-2026).
export async function onRequest(context) {
  const url = new URL(context.request.url);
  // 1.0.7 sends generic media through Stock. Keep older YouTube handoffs on their original route.
  if (context.request.method === 'GET' && /^\/(?:en\/)?stock(?:\.html)?\/?$/.test(url.pathname) &&
      url.searchParams.get('importSource') === 'chrome' && (url.searchParams.get('importFormat') === 'auto' || url.searchParams.get('importDelivery') === '1')) {
    return new Response(null, {status:302,headers:{location:'/importar-enlace/'+url.search,'cache-control':'no-store','referrer-policy':'no-referrer'}});
  }
  const plainPath = decodePath(url.pathname).replace(/\/{2,}/g, '/');
  if (/^\/demo\/hawkins(?:\/|$)/i.test(plainPath)) {
    return hawkinsDemo(context, url);
  }
  if (/^\/publicar(?:\/|$)/i.test(plainPath)) return publishPage(context, url);
  // A moved public address redirects before Studio login; the destination keeps its own perimeter.
  const movedAssets = new Map([
    ['/crear','/assets/'],['/crear/','/assets/'],['/crear/index.html','/assets/'],
    ['/en/crear','/assets/en/'],['/en/crear/','/assets/en/'],['/en/crear/index.html','/assets/en/'],
    ['/assets','/assets/'],['/assets/','/assets/']
  ]);
  if (['GET','HEAD'].includes(context.request.method) && movedAssets.has(url.pathname)) {
    const destination = new URL(movedAssets.get(url.pathname),'https://www.admira.store');
    destination.search = url.search;
    return new Response(null,{status:301,headers:{location:destination.href,'cache-control':'no-store'}});
  }

  if ((context.request.method === 'GET' || context.request.method === 'HEAD') && (PUBLIC_EXTENSION_DOCUMENTS.has(url.pathname) || PUBLIC_LEGAL_DOCUMENT.test(url.pathname))) {
    return context.next();
  }
  const response = await guardedRequest(context);
  const guestHome = studioHomeForGuest(context.request, response);
  if (guestHome) return guestHome;
  return withPresence(withAvatar(response, url));
}

function decodePath(pathname) {
  try { return decodeURIComponent(pathname); }
  catch { return pathname; }
}

async function hawkinsDemo(context, url) {
  const headers = {
    'cache-control':'private, no-store',
    'x-robots-tag':'noindex, nofollow',
    'referrer-policy':'no-referrer'
  };
  const session = await sessionInfo(context.request, context.env);
  if (!session) {
    const returnTo = safeReturnTo(url.pathname + url.search);
    return new Response(null, {status:302, headers:{
      ...headers, location:`/auth/login?return_to=${encodeURIComponent(returnTo)}`
    }});
  }
  if (session.agent || !['csilva@admira.com', 'csilvasantin@gmail.com'].includes(session.email)) {
    return new Response(null, {status:403, headers});
  }
  const asset = await context.next();
  const response = new Response(asset.body, asset);
  for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
  return response;
}

/* /publicar/: la misma verja que cualquier página, pero sin avatar, sello ni presencia y con su propia CSP. La sesión y
 * las direcciones de vuelta de Google y LinkedIn solo valen en admira.studio, así que www lleva allí antes de entrar. */
async function publishPage(context, url) {
  if (url.hostname === 'www.admira.studio') {
    return new Response(null, {status:302, headers:{...PUBLISH_PAGE_HEADERS, location:'https://admira.studio/publicar/' + url.search}});
  }
  const page = await guardedRequest(context);
  const response = new Response(page.body, page);
  for (const [key, value] of Object.entries(PUBLISH_PAGE_HEADERS)) response.headers.set(key, value);
  return response;
}

async function guardedRequest(context) {
  const {request, env} = context;
  const url = new URL(request.url);
  const authResponse = await handleAuth(request, env, context.waitUntil ? context.waitUntil.bind(context) : null);
  if (authResponse) return authResponse;

  // El español vive en la raíz (/adaptaciones/) y el inglés en /en/. /es/… no existía y daba 404:
  // se lleva a la misma ruta sin /es, conservando la query (?cliente=…) y con ?lang=es.
  if ((request.method === 'GET' || request.method === 'HEAD') && /^\/es(\/|$)/.test(url.pathname)) {
    // En admira.studio las páginas pasan a /en/ salvo con ?lang=es: /es/ lo añade para quedarse en español.
    const destino = new URL(url.pathname.replace(/^\/es(?=\/|$)/, '') || '/', url.origin);
    destino.search = url.search; destino.searchParams.set('lang', 'es');
    return new Response(null, {status:301, headers:{location: destino.pathname + destino.search, 'cache-control':'no-store'}});
  }

  // Pregunta del avatar (FLT-101350). Solo llega a la función /avatar-ask, que
  // devuelve JSON. No abre ninguna página del estudio.
  if (url.pathname === '/starbucks-360-clock' && request.method === 'GET') return context.next(); // Public UTC clock only; never exposes playlist or device data.
  if (url.pathname === '/creator-campaigns') return context.next(); // Authenticated owner-scoped cloud API.
  if (url.pathname.startsWith('/creator-ai/')) return context.next(); // Each action verifies the existing session.
  if (url.pathname.startsWith('/creativo-import/')) return context.next(); // Each import relay action checks the session and origin.
  if (url.pathname.startsWith('/creativo-music/')) return context.next(); // The music relay verifies session and origin.
  if (url.pathname.startsWith('/api/redes/')) return context.next(); // Each action verifies session, origin and client.
  if (url.pathname.startsWith('/api/council/')) return context.next();
  if (url.pathname.startsWith('/api/ideas-email/')) return context.next(); // Each endpoint enforces session (401) + Telegram password unlock (403). // Creativito: diseno checks the session; vale only answers whoever holds one.
  if (url.pathname === '/avatar-ask') return context.next();
  // The proof API owns its JSON 401 and authenticates write-only screen receipts.
  if (url.pathname === '/api/pong-proof') return context.next();
  if (url.pathname === '/stock-index') return context.next();

  // La verja NO puede depender de lo que diga el cliente. Hasta el 1-sep-2026
  // bastaba `curl https://www.admira.studio/` (Accept: */*) para llevarse la página
  // entera sin sesión: el Accept lo elige quien llama, así que cualquier bot o
  // scraper con cabecera por defecto entraba (FLT-1484). Ahora manda la RUTA:
  // es documento todo lo que no sea un asset con extensión propia.
  const wantsDocument = request.method === 'GET' && (
    isDocumentPath(url.pathname) ||
    request.headers.get('Sec-Fetch-Dest') === 'document' ||
    (request.headers.get('Accept') || '').includes('text/html')
  );
  if (!wantsDocument) return context.next();
  // La ficha de cada aparato de la Cafebrería se pega con un QR. Tiene que abrir sin sesión.
  if (request.method === 'GET' && (url.pathname === '/xpacios/cafebreria/ci' || url.pathname === '/xpacios/cafebreria/ci/')) return context.next();
  // Mapa de zonas de Aulestia i Pijoan: entregable público, una sola ruta.
  if (request.method === 'GET' && (url.pathname === '/xpacios/aulestia-i-pijoan' || url.pathname === '/xpacios/aulestia-i-pijoan/')) return context.next();
  if (await hasSession(request, env)) return context.next();

  const returnTo = safeReturnTo(url.pathname + url.search);
  return new Response(null, {
    status:302,
    headers:{
      location:`/auth/login?return_to=${encodeURIComponent(returnTo)}`,
      'cache-control':'no-store',
      'x-robots-tag':'noindex, nofollow',
      'referrer-policy':'no-referrer'
    }
  });
}

// Documento = lo que sirve una página: raíz, carpeta, .html o ruta sin extensión.
// Los assets (.js, .css, .png, .woff2, .txt, .json…) se sirven sin verja para que
// no se rompan las páginas ni /llms.txt, /robots.txt y compañía.
function isDocumentPath(pathname) {
  if (pathname.endsWith('/')) return true;
  const last = pathname.slice(pathname.lastIndexOf('/') + 1);
  if (!last.includes('.')) return true;
  return last.endsWith('.html') || last.endsWith('.htm');
}
