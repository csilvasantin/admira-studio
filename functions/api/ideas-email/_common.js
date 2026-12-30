import { sessionInfo, esSuperusuario } from '../../_auth.js';

export const UNLOCK_COOKIE = '__Host-admira_email_unlock';
export const UNLOCK_TTL_S = 600; // 10 minutos
export const RL_MAX_FAILS = 5;
export const RL_WINDOW_S = 15 * 60; // 15 minutos
export const TELEGRAM_VERIFY_URL = 'https://bot.yokup.com/api/bot-inbox?persona=_email_unlock_check_';
export const STOCK_API_DEFAULT = 'https://api.admira.store';

const memRl = new Map();

export function jsonResp(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      ...extraHeaders,
    },
  });
}

export function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

export async function requireStudioSession(request, env) {
  const info = await sessionInfo(request, env);
  if (!info) return null;
  return { ...info, superusuario: esSuperusuario(info) };
}

function b64url(bytes) {
  let s = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(str) {
  const pad = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(pad + '='.repeat((4 - (pad.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function constantTimeEqual(a, b) {
  const enc = new TextEncoder();
  const ha = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(a || ''))));
  const hb = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(b || ''))));
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0;
}

async function hmacSign(secret, payload) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return b64url(new Uint8Array(sig));
}

export async function createUnlockToken(email, secret, nowMs = Date.now()) {
  const exp = Math.floor(nowMs / 1000) + UNLOCK_TTL_S;
  const payload = b64url(new TextEncoder().encode(JSON.stringify({ email: String(email || '').toLowerCase(), exp })));
  const sig = await hmacSign(secret, 'ideas-email:' + payload);
  return { token: `${payload}.${sig}`, exp };
}

export function readCookie(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return '';
}

export async function verifyUnlockCookie(request, email, secret, nowMs = Date.now()) {
  if (!secret || !email) return { unlocked: false, exp: 0 };
  const token = readCookie(request, UNLOCK_COOKIE);
  const parts = token.split('.');
  if (parts.length !== 2) return { unlocked: false, exp: 0 };
  const [payload, sig] = parts;
  const expected = await hmacSign(secret, 'ideas-email:' + payload);
  if (!(await constantTimeEqual(sig, expected))) return { unlocked: false, exp: 0 };
  try {
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    const nowS = Math.floor(nowMs / 1000);
    if (data.email !== String(email).toLowerCase()) return { unlocked: false, exp: 0 };
    if (!Number.isFinite(data.exp) || data.exp <= nowS) return { unlocked: false, exp: 0 };
    return { unlocked: true, exp: data.exp };
  } catch {
    return { unlocked: false, exp: 0 };
  }
}

export function unlockSetCookieHeader(token, maxAge = UNLOCK_TTL_S) {
  return `${UNLOCK_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export function clearUnlockCookieHeader() {
  return `${UNLOCK_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

function rlKey(request, email) {
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'local';
  return `${String(email || '').toLowerCase()}|${String(ip).split(',')[0].trim()}`;
}

export async function checkRateLimit(request, env, email, nowMs = Date.now()) {
  const key = rlKey(request, email);
  const nowS = Math.floor(nowMs / 1000);
  if (env && env.AUTH_DB) {
    try {
      await env.AUTH_DB.prepare(
        'CREATE TABLE IF NOT EXISTS email_idea_unlock_rl (k TEXT PRIMARY KEY, fails INTEGER NOT NULL, reset_at INTEGER NOT NULL)'
      ).run();
      const row = await env.AUTH_DB.prepare('SELECT fails, reset_at FROM email_idea_unlock_rl WHERE k = ?').bind(key).first();
      if (row && row.reset_at > nowS && row.fails >= RL_MAX_FAILS) {
        return { blocked: true, retryAfter: row.reset_at - nowS };
      }
      return { blocked: false, retryAfter: 0 };
    } catch { /* fallback to memory */ }
  }
  const cur = memRl.get(key);
  if (cur && cur.resetAt > nowS && cur.fails >= RL_MAX_FAILS) {
    return { blocked: true, retryAfter: cur.resetAt - nowS };
  }
  return { blocked: false, retryAfter: 0 };
}

export async function recordRateLimitFailure(request, env, email, nowMs = Date.now()) {
  const key = rlKey(request, email);
  const nowS = Math.floor(nowMs / 1000);
  const resetAt = nowS + RL_WINDOW_S;
  if (env && env.AUTH_DB) {
    try {
      const row = await env.AUTH_DB.prepare('SELECT fails, reset_at FROM email_idea_unlock_rl WHERE k = ?').bind(key).first();
      const nextFails = (row && row.reset_at > nowS) ? (Number(row.fails) + 1) : 1;
      const nextReset = (row && row.reset_at > nowS) ? Number(row.reset_at) : resetAt;
      await env.AUTH_DB.prepare(
        'INSERT INTO email_idea_unlock_rl (k, fails, reset_at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET fails = excluded.fails, reset_at = excluded.reset_at'
      ).bind(key, nextFails, nextReset).run();
      return { fails: nextFails, retryAfter: nextReset - nowS };
    } catch { /* fallback to memory */ }
  }
  const cur = memRl.get(key);
  const nextFails = (cur && cur.resetAt > nowS) ? (cur.fails + 1) : 1;
  const nextReset = (cur && cur.resetAt > nowS) ? cur.resetAt : resetAt;
  memRl.set(key, { fails: nextFails, resetAt: nextReset });
  return { fails: nextFails, retryAfter: nextReset - nowS };
}

export async function clearRateLimit(request, env, email) {
  const key = rlKey(request, email);
  memRl.delete(key);
  if (env && env.AUTH_DB) {
    try { await env.AUTH_DB.prepare('DELETE FROM email_idea_unlock_rl WHERE k = ?').bind(key).run(); } catch {}
  }
}

/**
 * Verifica la contraseña de Telegram (PANEL_KEY) en servidor:
 * - Nunca acepta un JWT (a.b.c) como contraseña.
 * - Si ADMIRA_TELEGRAM_PANEL_KEY está definida en Pages, compara en tiempo constante.
 * - Si no, delega la comprobación de solo lectura al worker de Telegram (bot.yokup.com),
 *   reutilizando el mismo secreto PANEL_KEY sin duplicarlo ni exponerlo.
 */
export async function verifyTelegramPassword(candidate, env, fetchImpl = fetch) {
  const pw = typeof candidate === 'string' ? candidate.trim() : '';
  if (!pw || pw.length < 4 || pw.length > 256) return false;
  // Nunca permitir que un Google id_token (JWT de 3 partes) pase como contraseña.
  if (pw.split('.').length === 3) return false;
  const localSecret = String((env && env.ADMIRA_TELEGRAM_PANEL_KEY) || '').trim();
  if (localSecret) {
    return constantTimeEqual(pw, localSecret);
  }
  try {
    const r = await fetchImpl(TELEGRAM_VERIFY_URL, {
      method: 'GET',
      headers: {
        Authorization: 'Bearer ' + pw,
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; AdmiraStudio/1.0)',
      },
      signal: AbortSignal.timeout(6000),
    });
    return r.status === 200;
  } catch {
    return false;
  }
}

export function stockApiBase(env) {
  const v = env && typeof env.STOCK_API_BASE === 'string' ? env.STOCK_API_BASE.trim() : '';
  return /^https?:\/\/[^/?#\s]+$/.test(v) ? v : STOCK_API_DEFAULT;
}
