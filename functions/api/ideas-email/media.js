import {
  jsonResp,
  requireStudioSession,
  verifyUnlockCookie,
  stockApiBase,
} from './_common.js';

export async function onRequestGet({ request, env, fetchImpl }) {
  const session = await requireStudioSession(request, env);
  if (!session) return jsonResp({ ok: false, error: 'unauthorized' }, 401);

  const st = await verifyUnlockCookie(request, session.email, env.PIXERIA_SIGNING_KEY);
  if (!st.unlocked) return jsonResp({ ok: false, error: 'password_required' }, 403);

  const id = (new URL(request.url).searchParams.get('id') || '').trim();
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(id)) return jsonResp({ ok: false, error: 'bad_id' }, 400);
  if (!env.STOCK_NOTIFY_KEY) return jsonResp({ ok: false, error: 'unavailable' }, 503);

  const f = fetchImpl || fetch;
  const upstream = await f(`${stockApiBase(env)}/stock/idea-email/${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: {
      'X-Notify-Key': env.STOCK_NOTIFY_KEY,
      'User-Agent': 'Mozilla/5.0 (compatible; AdmiraStudio/1.0)',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!upstream.ok) return jsonResp({ ok: false, error: 'not_found' }, upstream.status === 404 ? 404 : 502);

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': upstream.headers.get('Content-Type') || 'image/png',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
