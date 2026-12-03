import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { proxyAdminRoute } from './admin-proxy.mjs';

test('admin proxy limits operations routes and forwards only the bearer credential', async () => {
  const previousSite = process.env.VIEWER_PUBLIC_ORIGIN;
  const previousAdmin = process.env.MEDIA_ADMIN_ORIGIN;
  let observed;
  const server = createServer((request, response) => {
    observed = { url: request.url, method: request.method, authorization: request.headers.authorization,
      cookie: request.headers.cookie };
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ sources: [] }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  process.env.VIEWER_PUBLIC_ORIGIN = 'http://127.0.0.1:3000';
  process.env.MEDIA_ADMIN_ORIGIN = `http://127.0.0.1:${server.address().port}`;
  try {
    const badPath = await proxyAdminRoute(new Request('http://127.0.0.1:3000/api/admin/users', {
      headers: { authorization: 'Bearer test-secret' },
    }));
    assert.equal(badPath.status, 404);

    const noCredential = await proxyAdminRoute(new Request('http://127.0.0.1:3000/api/admin/catalog/health', {
      headers: { host: '127.0.0.1:3000' },
    }));
    assert.equal(noCredential.status, 401);

    const wrongMethod = await proxyAdminRoute(new Request('http://127.0.0.1:3000/api/admin/catalog/resync', {
      method: 'GET', headers: { host: '127.0.0.1:3000', authorization: 'Bearer test-secret' },
    }));
    assert.equal(wrongMethod.status, 405);

    const response = await proxyAdminRoute(new Request('http://127.0.0.1:3000/api/admin/catalog/health', {
      headers: { host: '127.0.0.1:3000', authorization: 'Bearer test-secret', cookie: 'viewer=session-secret' },
    }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { sources: [] });
    assert.deepEqual(observed, {
      url: '/admin/catalog/health', method: 'GET', authorization: 'Bearer test-secret', cookie: undefined,
    });
  } finally {
    await new Promise(resolve => server.close(resolve));
    if (previousSite === undefined) delete process.env.VIEWER_PUBLIC_ORIGIN;
    else process.env.VIEWER_PUBLIC_ORIGIN = previousSite;
    if (previousAdmin === undefined) delete process.env.MEDIA_ADMIN_ORIGIN;
    else process.env.MEDIA_ADMIN_ORIGIN = previousAdmin;
  }
});
