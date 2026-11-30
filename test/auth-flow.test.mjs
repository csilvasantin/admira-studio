import test from 'node:test';
import assert from 'node:assert/strict';
import {handleAuth, verifyGoogleCredential} from '../functions/_auth.js';
import {readFile} from 'node:fs/promises';

function fakeDatabase() {
  return {
    prepare() {
      let values = [];
      return {
        bind(...next) { values = next; return this; },
        async run() { return {success:true, values}; }
      };
    }
  };
}

test('Google vuelve al dominio apex autorizado de admira.studio', async () => {
  const response = await handleAuth(
    new Request('https://admira.studio/auth/login?return_to=%2F'),
    {AUTH_DB:fakeDatabase(), PIXERIA_SIGNING_KEY:'test-signing-key'}
  );
  const html = await response.text();

  assert.equal(response.status, 401);
  assert.match(html, /data-login_uri="https:\/\/admira\.studio\/auth\/callback"/);
  assert.doesNotMatch(html, /data-login_uri="https:\/\/www\.admira\.studio/);
});

test('la siguiente regeneración conserva el callback autorizado', async () => {
  const config = JSON.parse(await readFile(new URL('../marca.json', import.meta.url), 'utf8'));
  const generated = config.sustituciones.reduce(
    (source, [from, to]) => source.replaceAll(from, to),
    "const CALLBACK_URI = 'https://www.pixeria.com/auth/callback';"
  );

  assert.match(generated, /https:\/\/admira\.studio\/auth\/callback/);
  assert.doesNotMatch(generated, /https:\/\/www\.admira\.studio\/auth\/callback/);
});

test('una cuenta corporativa verificada no depende del claim opcional hd', async () => {
  const keyPair = await crypto.subtle.generateKey(
    {name:'RSASSA-PKCS1-v1_5', modulusLength:2048, publicExponent:new Uint8Array([1,0,1]), hash:'SHA-256'},
    true,
    ['sign', 'verify']
  );
  const publicJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const encoded = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encoded({alg:'RS256', kid:'test-key'});
  const payload = encoded({
    sub:'corporate-owner',
    email:'csilva@admira.com',
    email_verified:true,
    aud:'861856772040-e1ri6kpu6maagtb6crdfbb923hsaalgb.apps.googleusercontent.com',
    iss:'https://accounts.google.com',
    exp:Math.floor(Date.now() / 1000) + 300,
    nonce:'test-nonce'
  });
  const signature = await crypto.subtle.sign(
    {name:'RSASSA-PKCS1-v1_5'},
    keyPair.privateKey,
    new TextEncoder().encode(`${header}.${payload}`)
  );
  const token = `${header}.${payload}.${Buffer.from(signature).toString('base64url')}`;
  const fetchJwks = async () => Response.json({keys:[{...publicJwk, kid:'test-key', alg:'RS256'}]});

  assert.deepEqual(await verifyGoogleCredential(token, fetchJwks), {
    email:'csilva@admira.com', sub:'corporate-owner', nonce:'test-nonce'
  });
});

test('la siguiente regeneración conserva la compatibilidad corporativa', async () => {
  const config = JSON.parse(await readFile(new URL('../marca.json', import.meta.url), 'utf8'));
  const original = "const googleAuthoritative = email.endsWith('@gmail.com') || (emailVerified && typeof payload.hd === 'string' && payload.hd.length > 0);";
  const generated = config.sustituciones.reduce(
    (source, [from, to]) => source.replaceAll(from, to), original
  );

  assert.equal(generated, 'const googleAuthoritative = emailVerified;');
});


test('Google login exposes only the origin and allows the GIS stylesheet', async () => {
  const response = await handleAuth(new Request('https://admira.studio/auth/login'),
    {AUTH_DB:fakeDatabase(), PIXERIA_SIGNING_KEY:'test-signing-key'});
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.match(response.headers.get('content-security-policy'), /style-src 'unsafe-inline' https:\/\/accounts\.google\.com\/gsi\/style;/);
  assert.match(response.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=None/);
});

test('canonical login host is selected before issuing a host-only nonce', async () => {
  // No DB bindings: issuing a challenge here would throw and fail the test.
  const response = await handleAuth(new Request('https://www.admira.studio/auth/login?return_to=%2Fbackoffice%2F'), {});
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), 'https://admira.studio/auth/login?return_to=%2Fbackoffice%2F');
  assert.equal(response.headers.get('set-cookie'), null);
});

test('el pie del acceso enseña las direcciones: Cloudflare no las cambia por «[email protected]»', async () => {
  const response = await handleAuth(new Request('https://admira.studio/auth/login?return_to=%2F'), {AUTH_DB:fakeDatabase(), PIXERIA_SIGNING_KEY:'test-signing-key'});
  const html = await response.text();
  assert.match(html, /<div class="foot"><!--email_off-->csilva@admira\.com · csilvasantin@gmail\.com<!--\/email_off--><\/div>/);
});

import {
  houseFrameAncestors,
  HOUSE_FRAME_ORIGINS,
  loginContentSecurityPolicy,
  GUEST_HOME_FRAME_SCRIPT,
  FRAMED_LOGIN_SCRIPT,
} from '../functions/_house-frame.js';
import {studioHomeForGuest} from '../functions/_studio-home.js';

test('frame-ancestors permite solo orígenes de casa, nunca none ni extraños', () => {
  const list = houseFrameAncestors();
  assert.match(list, /^'self' /);
  assert.doesNotMatch(list, /'none'/);
  for (const origin of [
    'https://admira.live', 'https://www.admira.live',
    'https://admiranext.com', 'https://www.admiranext.com',
    'https://admira.store', 'https://www.admira.store',
    'https://admira.tv', 'https://www.admira.tv',
    'https://admira.studio', 'https://www.admira.studio',
  ]) {
    assert.ok(HOUSE_FRAME_ORIGINS.includes(origin), origin);
    assert.match(list, new RegExp(origin.replaceAll('.', '\\.')));
  }
  assert.doesNotMatch(list, /carlossilva\.info/);
  assert.doesNotMatch(list, /clearchannel\.tv/);
  const csp = loginContentSecurityPolicy('abc123');
  assert.match(csp, /frame-ancestors 'self' https:\/\/admira\.live/);
  assert.match(csp, /script-src 'nonce-abc123' https:\/\/accounts\.google\.com\/gsi\/client/);
  assert.doesNotMatch(csp, /frame-ancestors 'none'/);
});

test('el acceso de Google declara los orígenes de casa y el script con nonce', async () => {
  const response = await handleAuth(new Request('https://admira.studio/auth/login'),
    {AUTH_DB:fakeDatabase(), PIXERIA_SIGNING_KEY:'test-signing-key'});
  const csp = response.headers.get('content-security-policy');
  assert.match(csp, /frame-ancestors 'self' https:\/\/admira\.live/);
  assert.doesNotMatch(csp, /frame-ancestors 'none'/);
  assert.match(csp, /style-src 'unsafe-inline' https:\/\/accounts\.google\.com\/gsi\/style/);
  const html = await response.text();
  assert.match(html, /type:'framed-login'/);
  assert.match(html, /<script nonce="[0-9a-f-]+">/);
  assert.ok(html.includes(FRAMED_LOGIN_SCRIPT));
});

test('la portada de invitado, si está en un iframe, pide al Netscape abrir Iniciar sesión fuera', async () => {
  const login = '/auth/login?return_to=%2F';
  const response = studioHomeForGuest(
    new Request('https://admira.studio/'),
    new Response(null, {status:302, headers:{location:login}})
  );
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Crea contenidos con IA/);
  assert.match(html, /Iniciar sesión/);
  assert.match(html, /<script>/);
  assert.ok(html.includes(GUEST_HOME_FRAME_SCRIPT));
  assert.match(html, /open-external/);
  assert.match(html, /auth\/login/);
});

