import {
  jsonResp,
  sameOrigin,
  requireStudioSession,
  stockApiBase,
} from './_common.js';

export async function onRequestPost({ request, env, fetchImpl }) {
  if (!sameOrigin(request)) return jsonResp({ ok: false, error: 'origin' }, 403);
  const session = await requireStudioSession(request, env);
  if (!session) return jsonResp({ ok: false, error: 'unauthorized' }, 401);
  if (!session.superusuario) return jsonResp({ ok: false, error: 'forbidden' }, 403);
  if (!env.STOCK_NOTIFY_KEY) return jsonResp({ ok: false, error: 'unavailable' }, 503);

  const raw = await request.text();
  if (raw.length > 15_000_000) return jsonResp({ ok: false, error: 'too_large' }, 413);

  const f = fetchImpl || fetch;
  const upstream = await f(`${stockApiBase(env)}/telegram/idea-email-intake`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Notify-Key': env.STOCK_NOTIFY_KEY,
      'User-Agent': 'Mozilla/5.0 (compatible; AdmiraStudio/1.0)',
    },
    body: raw,
    signal: AbortSignal.timeout(60000),
  });
  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
