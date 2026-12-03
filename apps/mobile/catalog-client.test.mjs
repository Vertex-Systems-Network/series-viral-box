import assert from 'node:assert/strict';
import test from 'node:test';
import { createCatalogClient } from '../catalog-client/catalog-client.generated.mjs';

function jsonResponse(body) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

test('native catalog client forwards search and source filters to the shared API', async () => {
  const requests = [];
  const client = createCatalogClient('https://catalog.example', async (url, options) => {
    requests.push({ url: new URL(url), options });
    return jsonResponse({ titles: [], nextCursor: null });
  });

  await client.list({ source: 'fixture', locale: 'en', q: 'space opera', limit: 20 });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url.pathname, '/v1/titles');
  assert.equal(requests[0].url.searchParams.get('source'), 'fixture');
  assert.equal(requests[0].url.searchParams.get('locale'), 'en');
  assert.equal(requests[0].url.searchParams.get('q'), 'space opera');
  assert.equal(requests[0].url.searchParams.get('limit'), '20');
  assert.equal(requests[0].options.method, 'GET');
});

test('native catalog client loads details using all source-specific identity fields', async () => {
  let requestUrl;
  const client = createCatalogClient('https://catalog.example', async url => {
    requestUrl = new URL(url);
    return jsonResponse({ source: 'fixture', id: 'series/one', locale: 'ar', name: 'Title', synopsis: '', episodes: [] });
  });

  const result = await client.title({ source: 'fixture', id: 'series/one', locale: 'ar' });

  assert.equal(requestUrl.pathname, '/v1/titles/series%2Fone');
  assert.equal(requestUrl.searchParams.get('source'), 'fixture');
  assert.equal(requestUrl.searchParams.get('locale'), 'ar');
  assert.equal(result.id, 'series/one');
});
