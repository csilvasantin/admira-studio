import {
  jsonResp,
  sameOrigin,
  requireStudioSession,
  verifyUnlockCookie,
  createUnlockToken,
  unlockSetCookieHeader,
  clearUnlockCookieHeader,
  checkRateLimit,
  recordRateLimitFailure,
  clearRateLimit,
  verifyTelegramPassword,
} from './_common.js';

export async function onRequestGet({ request, env }) {
  const session = await requireStudioSession(request, env);
  if (!session) return jsonResp({ ok: false, error: 'unauthorized' }, 401);
  const st = await verifyUnlockCookie(request, session.email, env.PIXERIA_SIGNING_KEY);
  return jsonResp({ ok: true, unlocked: st.unlocked, expiresAt: st.exp ? new Date(st.exp * 1000).toISOString() : null });
}

export async function onRequestPost({ request, env, fetchImpl }) {
  if (!sameOrigin(request)) return jsonResp({ ok: false, error: 'origin' }, 403);
  const session = await requireStudioSession(request, env);
  if (!session) return jsonResp({ ok: false, error: 'unauthorized' }, 401);
  if (!env.PIXERIA_SIGNING_KEY) return jsonResp({ ok: false, error: 'server_misconfigured' }, 503);

  const rl = await checkRateLimit(request, env, session.email);
  if (rl.blocked) {
    return jsonResp(
      { ok: false, error: 'rate_limited', retryAfterSeconds: rl.retryAfter },
      429,
      { 'Retry-After': String(rl.retryAfter) }
    );
  }

  let body = null;
  try { body = await request.json(); } catch { return jsonResp({ ok: false, error: 'bad_json' }, 400); }
  const password = body && typeof body.password === 'string' ? body.password : '';
  const valid = await verifyTelegramPassword(password, env, fetchImpl || fetch);
  if (!valid) {
    const f = await recordRateLimitFailure(request, env, session.email);
    const remaining = Math.max(0, 5 - f.fails);
    return jsonResp({ ok: false, error: 'invalid_password', remainingAttempts: remaining }, 401);
  }

  await clearRateLimit(request, env, session.email);
  const { token, exp } = await createUnlockToken(session.email, env.PIXERIA_SIGNING_KEY);
  return jsonResp(
    { ok: true, unlocked: true, expiresAt: new Date(exp * 1000).toISOString() },
    200,
    { 'Set-Cookie': unlockSetCookieHeader(token) }
  );
}

export async function onRequestDelete({ request, env }) {
  if (!sameOrigin(request)) return jsonResp({ ok: false, error: 'origin' }, 403);
  const session = await requireStudioSession(request, env);
  if (!session) return jsonResp({ ok: false, error: 'unauthorized' }, 401);
  return jsonResp({ ok: true, unlocked: false }, 200, { 'Set-Cookie': clearUnlockCookieHeader() });
}
