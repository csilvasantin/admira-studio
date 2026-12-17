// Cada trabajo de publicación se identifica con un token efímero de GitHub.
// El conversor y los PR de terceros no reciben acceso al bucket.
import {createRemoteJWKSet, jwtVerify} from 'jose';

const issuer = 'https://token.actions.githubusercontent.com';
const audience = 'urn:admira-studio:stock-ios';
const repo = 'csilvasantin/admira-studio';
const jwks = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks'));
const maxPart = 32 * 1024 * 1024;
const reply = (status, text = '') => new Response(text, {status, headers: {'cache-control':'no-store'}});

export async function allowed(token, keys = jwks) {
  try {
    const {payload:p} = await jwtVerify(token, keys, {issuer, audience, algorithms:['RS256'],
      requiredClaims:['exp','iat','nbf'], maxTokenAge:'6m', clockTolerance:5});
    return p.repository_id === '1236973280' && p.repository === repo && p.ref === 'refs/heads/main' &&
      p.workflow_ref === repo + '/.github/workflows/stock-ios.yml@refs/heads/main' &&
      ['schedule','workflow_dispatch'].includes(p.event_name);
  } catch { return false; }
}

export async function serve(req, bucket) {
  const {pathname,searchParams:q} = new URL(req.url);
  const index = /^\/ios-(h264|scan)-v1\.json$/.test(pathname);
  const video = /^\/([A-Za-z0-9_-]{1,100})\/asset-h264\.mp4$/.exec(pathname);
  const key = 'stock' + pathname;
  if (!index && !video) return reply(404);
  if (index && req.method === 'GET') {
    const obj = await bucket.get(key);
    return obj ? new Response(obj.body,{headers:{'cache-control':'no-store','content-type':'application/json'}}) : reply(404);
  }
  if (req.method !== 'PUT') return reply(405);
  const len = Number(req.headers.get('content-length'));
  if (index) {
    if (!len || len > 4 * 1024 * 1024) return reply(413);
    const data = await req.json();
    if (data?.version !== 1 || !data.items || Array.isArray(data.items) || typeof data.items !== 'object') return reply(400);
    await bucket.put(key, JSON.stringify(data), {httpMetadata:{contentType:'application/json',cacheControl:'public, max-age=30'}});
    return reply(200);
  }
  const opts = {httpMetadata:{contentType:'video/mp4'}};
  const action = q.get('action');
  if (action === 'part' || action === 'finish' || action === 'abort') {
    const id = q.get('upload');
    if (!id) return reply(400);
    const upload = bucket.resumeMultipartUpload(key, id);
    if (action === 'abort') { await upload.abort(); return reply(200); }
    if (action === 'part') {
      const n = Number(q.get('n'));
      if (!Number.isInteger(n) || n < 1 || n > 10 || !len || len > maxPart) return reply(400);
      return Response.json(await upload.uploadPart(n, req.body));
    }
    if (!len || len > 4096) return reply(413);
    const parts = await req.json();
    if (!Array.isArray(parts) || !parts.length || parts.length > 10) return reply(400);
    if (await bucket.head(key)) return reply(409);
    await upload.complete(parts);
    return reply(200);
  }
  const prefix = 'stock/' + video[1] + '/asset.';
  const ext = q.get('ext');
  if (!['mp4','mov','webm'].includes(ext)) return reply(400);
  const source = await bucket.head(prefix + ext);
  if (!source || source.size !== Number(q.get('size'))) return reply(409);
  if (action === 'begin') {
    if (await bucket.head(key)) return reply(409);
    return Response.json({upload:(await bucket.createMultipartUpload(key,opts)).uploadId});
  }
  if (action || !len || len > maxPart) return reply(400);
  const put = await bucket.put(key, req.body, {...opts, onlyIf:{etagDoesNotMatch:'*'}});
  return reply(put ? 200 : 409);
}

export default {
  async fetch(req, env) {
    const match = /^Bearer ([\w.-]+)$/.exec(req.headers.get('Authorization') || '');
    if (!match || !await allowed(match[1])) return reply(403);
    return serve(req, env.STOCK);
  }
};
