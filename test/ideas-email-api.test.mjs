import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as unlockGet, onRequestPost as unlockPost, onRequestDelete as unlockDel } from '../functions/api/ideas-email/unlock.js';
import { onRequestGet as mediaGet } from '../functions/api/ideas-email/media.js';
import { onRequestPost as intakePost } from '../functions/api/ideas-email/intake.js';
import { handleAuth } from '../functions/_auth.js';

const SIGNING = 'test-signing-key-with-plenty-of-entropy-12345';
const AGENT_TOKEN = 'agent-test-token-with-plenty-of-entropy-98765';
const envBase = {
  PIXERIA_SIGNING_KEY: SIGNING,
  ADMIRA_AGENT_LOGIN_TOKEN: AGENT_TOKEN,
  ADMIRA_TELEGRAM_PANEL_KEY: 'tg-secret-panel-key-test',
  STOCK_NOTIFY_KEY: 'notify-secret-test',
};

async function makeSessionCookie() {
  const r = await handleAuth(new Request('https://www.admira.studio/auth/agente', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://www.admira.studio' },
    body: JSON.stringify({ token: AGENT_TOKEN }),
  }), envBase);
  assert.equal(r.status, 303);
  const sc = r.headers.get('Set-Cookie') || '';
  return sc.split(';')[0];
}

test('anonymous requests get 401 on unlock, media and intake', async () => {
  const r1 = await unlockGet({ request: new Request('https://www.admira.studio/api/ideas-email/unlock'), env: envBase });
  const r2 = await mediaGet({ request: new Request('https://www.admira.studio/api/ideas-email/media?id=123456-abc'), env: envBase });
  const r3 = await intakePost({ request: new Request('https://www.admira.studio/api/ideas-email/intake', { method: 'POST', body: '{}' }), env: envBase });
  assert.equal(r1.status, 401);
  assert.equal(r2.status, 401);
  assert.equal(r3.status, 401);
});

test('media returns 403 without password unlock, then 200 after valid password, and rate-limits wrong passwords', async () => {
  const sessionCookie = await makeSessionCookie();
  // Without unlock cookie -> 403
  const locked = await mediaGet({
    request: new Request('https://www.admira.studio/api/ideas-email/media?id=123456-abc', {
      headers: { Cookie: sessionCookie },
    }),
    env: envBase,
  });
  assert.equal(locked.status, 403);

  // JWT-shaped password is rejected
  const jwtTry = await unlockPost({
    request: new Request('https://www.admira.studio/api/ideas-email/unlock', {
      method: 'POST',
      headers: { Cookie: sessionCookie, 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.1' },
      body: JSON.stringify({ password: 'aaa.bbb.ccc' }),
    }),
    env: envBase,
  });
  assert.equal(jwtTry.status, 401);

  // 4 more wrong attempts -> 5th triggers rate limit on 6th
  for (let i = 0; i < 4; i++) {
    const w = await unlockPost({
      request: new Request('https://www.admira.studio/api/ideas-email/unlock', {
        method: 'POST',
        headers: { Cookie: sessionCookie, 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.1' },
        body: JSON.stringify({ password: 'wrong-password' }),
      }),
      env: envBase,
    });
    assert.equal(w.status, 401);
  }
  const rl = await unlockPost({
    request: new Request('https://www.admira.studio/api/ideas-email/unlock', {
      method: 'POST',
      headers: { Cookie: sessionCookie, 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.1' },
      body: JSON.stringify({ password: 'tg-secret-panel-key-test' }),
    }),
    env: envBase,
  });
  assert.equal(rl.status, 429);

  // Valid password from another IP succeeds and unlocks media
  const ok = await unlockPost({
    request: new Request('https://www.admira.studio/api/ideas-email/unlock', {
      method: 'POST',
      headers: { Cookie: sessionCookie, 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.2' },
      body: JSON.stringify({ password: 'tg-secret-panel-key-test' }),
    }),
    env: envBase,
  });
  assert.equal(ok.status, 200);
  const unlockCookie = (ok.headers.get('Set-Cookie') || '').split(';')[0];
  assert.match(unlockCookie, /^__Host-admira_email_unlock=/);

  const img = await mediaGet({
    request: new Request('https://www.admira.studio/api/ideas-email/media?id=123456-abc', {
      headers: { Cookie: sessionCookie + '; ' + unlockCookie },
    }),
    env: envBase,
    fetchImpl: async () => new Response(new Uint8Array([137, 80, 78, 71]), {
      status: 200,
      headers: { 'Content-Type': 'image/png' },
    }),
  });
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('Cache-Control'), 'private, no-store');

  // Lock clears cookie
  const del = await unlockDel({
    request: new Request('https://www.admira.studio/api/ideas-email/unlock', {
      method: 'DELETE',
      headers: { Cookie: sessionCookie + '; ' + unlockCookie },
    }),
    env: envBase,
  });
  assert.equal(del.status, 200);
  assert.match(del.headers.get('Set-Cookie') || '', /Max-Age=0/);
});

test('stock.html, en/stock.html and navigation state expose Ideas category', async () => {
  const fs = await import('node:fs');
  const es = fs.readFileSync(new URL('../stock.html', import.meta.url), 'utf8');
  const en = fs.readFileSync(new URL('../en/stock.html', import.meta.url), 'utf8');
  const { normalizeNavigation } = await import('../assets/stock-navigation-state.mjs');
  assert.match(es, /<option value="idea">Ideas<\/option>/);
  assert.match(en, /<option value="idea">Ideas<\/option>/);
  assert.equal(normalizeNavigation({ type: 'idea' }).type, 'idea');
});
