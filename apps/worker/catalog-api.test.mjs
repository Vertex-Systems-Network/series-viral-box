import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { catalogResponse } from './catalog-api.mjs';
import { migrateCatalog } from './migrate-catalog.mjs';
import { syncCatalog } from './sync.mjs';

test('catalog reads, filters and paginates imported records', async () => {
  const db = new PGlite();
  try {
    await migrateCatalog(db);
    const fixture = JSON.parse(await readFile(new URL('./fixture.json', import.meta.url)));
    await syncCatalog(db, fixture);
    const [title] = fixture.titles;
    await syncCatalog(db, { source: 'second', titles: [{ ...title, locale: 'es' }] });
    const get = (path, method = 'GET') => catalogResponse(db, new URL(path, 'http://localhost'), method);
    const first = await (await get('/v1/titles?limit=1')).json();
    assert.equal(first.titles[0].source, 'fixture');
    const searched = await (await get('/v1/titles?q=missing')).json();
    assert.equal(searched.titles.length, 2, 'search finds matching titles across locales');
    const paddedSearch = await (await get('/v1/titles?q=%20missing%20')).json();
    assert.equal(paddedSearch.titles.length, 2, 'search trims surrounding whitespace');
    const searchMiss = await (await get('/v1/titles?q=unknown')).json();
    assert.equal(searchMiss.titles.length, 0);
    const searchCursor = (await (await get('/v1/titles?q=fictional&limit=1')).json()).nextCursor;
    assert.ok(searchCursor);
    assert.equal((await get('/v1/titles?q=fictional&limit=1&cursor=' + searchCursor)).status, 200);
    assert.equal((await get('/v1/titles?q=missing&limit=1&cursor=' + searchCursor)).status, 400,
      'a cursor cannot be reused with a different search term');
    assert.ok(first.nextCursor);
    const second = await (await get('/v1/titles?limit=1&cursor=' + first.nextCursor)).json();
    assert.equal(second.titles[0].source, 'second');
    assert.equal(second.nextCursor, null);
    const filtered = await (await get('/v1/titles?source=fixture&locale=en')).json();
    assert.equal(filtered.titles.length, 1);
    assert.deepEqual([filtered.titles[0].source, filtered.titles[0].locale], ['fixture', 'en']);
    assert.equal((await get('/v1/titles?source=fixture&locale=es')).status, 200);
    assert.equal((await get('/v1/titles?source=fixture&limit=1&cursor=' + first.nextCursor)).status, 400,
      'a cursor cannot be reused with different source filters');
    assert.equal((await get('/v1/titles?limit=0')).status, 400);
    assert.equal((await get('/v1/titles?limit=1&limit=2')).status, 400);
    assert.equal((await (await get('/v1/titles?source=fixture&locale=es')).json()).titles.length, 0);
    const detail = await (await get('/v1/title?source=fixture&locale=en&id=demo-series')).json();
    assert.equal(detail.episodes[0].id, 'demo-1');
    assert.equal((await get('/v1/title?source=fixture&locale=en&id=missing')).status, 404);
    assert.equal((await get('/v1/titles/demo-series?source=fixture&locale=en')).status, 200);
    assert.equal((await get('/v1/titles/demo-series?source=fixture&locale=es')).status, 404);
    assert.equal((await get('/v1/titles/demo-series')).status, 400);
    assert.equal((await get('/v1/titles?cursor=bad')).status, 400);
    assert.equal((await get('/v1/providers', 'POST')).status, 405);
  } finally {
    await db.close();
  }
});
