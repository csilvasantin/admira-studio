import {hasSession} from '../_auth.js';

const SCREENS = new Set(['admiranext01-b', 'admiranext05-b', 'p7-mupi']);
const ORIGINS = new Set(['https://admira.tv', 'https://www.admira.tv']);
const WEEK = 7 * 86400000;
const SCHEMA = `CREATE TABLE IF NOT EXISTS pong_impressions (
  screen TEXT NOT NULL, point_id TEXT NOT NULL, piece_id TEXT NOT NULL,
  at INTEGER NOT NULL, received_at INTEGER NOT NULL, winner TEXT NOT NULL,
  score_north INTEGER NOT NULL, score_south INTEGER NOT NULL,
  PRIMARY KEY(screen, point_id, piece_id))`;
function headers(request) {
  const h = {'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex, nofollow', 'Vary':'Origin'};
  const origin = request.headers.get('Origin');
  if (ORIGINS.has(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}
const json = (request, body, status = 200) => Response.json(body, {status, headers:headers(request)});

async function bodyOf(request) {
  if (!request.body) throw Error('body');
  const reader = request.body.getReader(), chunks = []; let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > 2048) { await reader.cancel(); throw Error('size'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function sameKey(a, b) {
  const digest = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const [x,y] = await Promise.all([digest(a), digest(b)]); let diff = 0;
  const xx = new Uint8Array(x), yy = new Uint8Array(y);
  for (let i=0; i<xx.length; i++) diff |= xx[i] ^ yy[i];
  return diff === 0;
}

export async function onRequestOptions({request}) {
  if (!ORIGINS.has(request.headers.get('Origin'))) return json(request, {ok:false,error:'origin'},403);
  return new Response(null, {status:204, headers:{...headers(request),
    'Access-Control-Allow-Methods':'POST', 'Access-Control-Allow-Headers':'Content-Type, Authorization'}});
}

export async function onRequestPost({request, env}) {
  if (!ORIGINS.has(request.headers.get('Origin'))) return json(request,{ok:false,error:'origin'},403);
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return json(request,{ok:false,error:'type'},415);
  let b; try { b = await bodyOf(request); } catch { return json(request,{ok:false,error:'body'},400); }
  const now = Date.now();
  if (!b || !SCREENS.has(b.screen) || !/^\d{13}$/.test(b.pointId) ||
      typeof b.pieceId !== 'string' || !/^[a-zA-Z0-9._:-]{1,120}$/.test(b.pieceId) ||
      !Number.isSafeInteger(b.at) || b.at < now-WEEK || b.at > now+30000 ||
      b.at < Number(b.pointId) || b.at > Number(b.pointId)+12000 ||
      !['norte','sur'].includes(b.winner) ||
      !Number.isSafeInteger(b.scoreNorth) || b.scoreNorth < 0 || b.scoreNorth > 10000 ||
      !Number.isSafeInteger(b.scoreSouth) || b.scoreSouth < 0 || b.scoreSouth > 10000 ||
      b.media !== 'video' || b.visibleMs < 1000 || b.frames < 2 || b.fallback !== false ||
      !Number.isFinite(b.visibleMs) || !Number.isFinite(b.frames)) return json(request,{ok:false,error:'impression'},400);
  let keys; try { keys = JSON.parse(env.PONG_PLAYER_KEYS_JSON || '{}'); } catch { keys = {}; }
  const expected = keys[b.screen], supplied = /^Bearer ([^\s]{32,256})$/.exec(request.headers.get('Authorization') || '')?.[1];
  if (typeof expected !== 'string' || expected.length < 32) return json(request,{ok:false,error:'screen_not_paired'},503);
  if (!supplied || !(await sameKey(expected, supplied))) return json(request,{ok:false,error:'unauthorized'},401);
  if (!env.AUTH_DB) return json(request,{ok:false,error:'storage'},503);
  try {
    await env.AUTH_DB.prepare(SCHEMA).run();
    const result = await env.AUTH_DB.prepare(`INSERT INTO pong_impressions
      (screen, point_id, piece_id, at, received_at, winner, score_north, score_south)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(screen, point_id, piece_id) DO NOTHING`)
      .bind(b.screen,b.pointId,b.pieceId,b.at,now,b.winner,b.scoreNorth,b.scoreSouth).run();
    return json(request,{ok:true,duplicate:result.meta?.changes === 0});
  } catch { return json(request,{ok:false,error:'storage'},503); }
}

export async function onRequestGet({request, env}) {
  // No query flag, Accept header or device write credential grants report access.
  if (!(await hasSession(request, env))) return json(request,{ok:false,error:'unauthorized'},401);
  const u = new URL(request.url), screen = u.searchParams.get('screen');
  if (screen && !SCREENS.has(screen)) return json(request,{ok:false,error:'screen'},400);
  if (!env.AUTH_DB) return json(request,{ok:false,error:'storage'},503);
  try {
    await env.AUTH_DB.prepare(SCHEMA).run();
    const rows = await env.AUTH_DB.prepare(`SELECT screen, point_id AS pointId, piece_id AS pieceId,
      at, received_at AS receivedAt, winner, score_north AS scoreNorth, score_south AS scoreSouth
      FROM pong_impressions ${screen?'WHERE screen = ?':''} ORDER BY at DESC, screen, point_id, piece_id LIMIT 500`)
      .bind(...(screen?[screen]:[])).all();
    return json(request,{ok:true,impressions:rows.results || [],limit:500,basis:'player-reported-video'});
  } catch { return json(request,{ok:false,error:'storage'},503); }
}
