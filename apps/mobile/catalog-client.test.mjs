import assert from 'node:assert/strict';
import test from 'node:test';
import { createCatalogClient } from './catalog-client.mjs';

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

test('native viewer library lists progress and lists, saves and removes bookmarks using complete title identity', async () => {
  const requests = [];
  const client = createCatalogClient('http://localhost:3103', async (url, options) => {
    requests.push({ url: new URL(url), options });
    return jsonResponse(requests.length <= 2 ? { items: [] } : { saved: options.method === 'PUT' });
  }, { nativeFixture: true });
  const title = { source: 'provider/one', id: 'series/one', locale: 'ar' };

  await client.bookmarks();
  await client.progressList();
  await client.saveBookmark(title);
  await client.removeBookmark(title);

  assert.deepEqual(requests.map(({ url, options }) => [url.pathname, options.method]), [
    ['/v1/native/me/bookmarks', 'GET'],
    ['/v1/native/me/progress', 'GET'],
    ['/v1/native/me/bookmarks', 'PUT'],
    ['/v1/native/me/bookmarks', 'DELETE'],
  ]);
  for (const { url } of requests.slice(2)) {
    assert.equal(url.searchParams.get('source'), 'provider/one');
    assert.equal(url.searchParams.get('titleId'), 'series/one');
    assert.equal(url.searchParams.get('locale'), 'ar');
  }
});
