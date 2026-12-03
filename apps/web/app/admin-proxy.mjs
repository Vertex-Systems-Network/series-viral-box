import { request as httpRequest } from 'node:http';
import { Readable } from 'node:stream';

const adminPath = /^\/admin\/catalog\/(?:health|assets|resync)$/;

function parseLoopbackOrigin(value) {
  const url = new URL(value);
  if (url.origin !== value || url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname)) {
    throw new Error('Expected a loopback HTTP origin for the media admin');
  }
  return url;
}

export function proxyAdminRoute(request) {
  const input = new URL(request.url);
  const path = input.pathname.replace(/^\/api/, '');
  if (!adminPath.test(path)) return new Response(null, { status: 404 });
  const allowed = (path.endsWith('/resync') && request.method === 'POST') ||
    (!path.endsWith('/resync') && ['GET', 'HEAD'].includes(request.method));
  if (!allowed) return new Response(null, { status: 405, headers: { Allow: path.endsWith('/resync') ? 'POST' : 'GET, HEAD' } });
  if (!process.env.VIEWER_PUBLIC_ORIGIN || !process.env.MEDIA_ADMIN_ORIGIN) {
    return Response.json({ error: 'admin_unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  let site;
  let upstream;
  try {
    site = new URL(process.env.VIEWER_PUBLIC_ORIGIN);
    if (!['http:', 'https:'].includes(site.protocol) || site.origin !== process.env.VIEWER_PUBLIC_ORIGIN) throw new Error();
    upstream = parseLoopbackOrigin(process.env.MEDIA_ADMIN_ORIGIN);
  } catch {
    return Response.json({ error: 'admin_unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  if (request.headers.get('host') !== site.host) return new Response(null, { status: 403 });
  const authorization = request.headers.get('authorization');
  if (!authorization || authorization.length > 1024) {
    return Response.json({ error: 'unauthorized' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }

  return new Promise(resolve => {
    const outgoing = httpRequest(new URL(path + input.search, upstream), {
      method: request.method,
      headers: { Host: upstream.host, Authorization: authorization },
      signal: request.signal,
    }, incoming => {
      clearTimeout(timeout);
      const headers = new Headers({ 'Cache-Control': 'no-store' });
      if (typeof incoming.headers['content-type'] === 'string') headers.set('Content-Type', incoming.headers['content-type']);
      if (request.method === 'HEAD' || [204, 205, 304].includes(incoming.statusCode)) incoming.resume();
      const noBody = request.method === 'HEAD' || [204, 205, 304].includes(incoming.statusCode);
      resolve(new Response(noBody ? null : Readable.toWeb(incoming), { status: incoming.statusCode, headers }));
    });
    const timeout = setTimeout(() => outgoing.destroy(), 10_000);
    outgoing.once('error', () => {
      clearTimeout(timeout);
      resolve(Response.json({ error: 'admin_unavailable' }, { status: 502, headers: { 'Cache-Control': 'no-store' } }));
    });
    outgoing.end();
  });
}
