import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { adminCatalogSyncResponse } from './admin-catalog-sync.mjs';
import { createFixtureAdapter } from './adapter.mjs';
import { migrateCatalog } from './migrate-catalog.mjs';
import { runSync } from './run-sync.mjs';

const token = 'fixture-admin-token';
const request = (path, method = 'GET', authorization = 'Bearer ' + token) =>
  new Request('http://localhost' + path, { method, headers: { authorization } });

test('admin health is authenticated and exposes source/checkpoint health without secrets', async () => {
  const db = new PGlite();
  try {
    await migrateCatalog(db);
    const adapters = new Map([['fixture', createFixtureAdapter({ source: 'fixture', titles: [] })]]);
    const denied = await adminCatalogSyncResponse(db, request('/admin/catalog/health', 'GET', ''), token, adapters);
    assert.equal(denied.status, 401);
    const run = await adminCatalogSyncResponse(db, request('/admin/catalog/resync?source=fixture', 'POST'), token, adapters);
    assert.equal(run.status, 200);
    const response = await (await adminCatalogSyncResponse(db, request('/admin/catalog/health'), token, adapters)).json();
    assert.equal(response.sources[0].source, 'fixture');
    assert.equal(response.sources[0].status, 'succeeded');
    assert.equal(response.sources[0].resume_cursor, null);
    assert.ok(Object.hasOwn(response.sources[0], 'watermark'));
    assert.equal(JSON.stringify(response).includes(token), false);
  } finally {
    await db.close();
  }
});

test('admin asset inventory is authenticated and omits storage identifiers', async () => {
  const db = new PGlite();
  try {
    await migrateCatalog(db);
    await runSync(db, createFixtureAdapter({ source: 'fixture', titles: [{
      id: 'demo-series', locale: 'en', name: 'Demo series', synopsis: '',
      episodes: [{ id: 'demo-episode', number: 1, name: 'Episode one' }],
    }] }));
    await db.query(
      `INSERT INTO fixture_media_asset
       (source, title_id, locale, episode_id, checksum, storage_bucket, storage_prefix, available_at, is_active)
       VALUES ('fixture', 'demo-series', 'en', 'demo-episode', $1, 'private-bucket', 'secret/prefix', now(), true)`,
      ['a'.repeat(64)],
    );
    const adapters = new Map([['fixture', createFixtureAdapter({ source: 'fixture', titles: [] })]]);
    const denied = await adminCatalogSyncResponse(db, request('/admin/catalog/assets', 'GET', ''), token, adapters);
    assert.equal(denied.status, 401);
    const response = await adminCatalogSyncResponse(db, request('/admin/catalog/assets'), token, adapters);
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(payload.assets.map(({ source, titleId, locale, episodeId, titleName, episodeNumber, active, status }) =>
      [source, titleId, locale, episodeId, titleName, episodeNumber, active, status]),
    [['fixture', 'demo-series', 'en', 'demo-episode', 'Demo series', 1, true, 'ready']]);
    assert.equal(JSON.stringify(payload).includes('private-bucket'), false);
    assert.equal(JSON.stringify(payload).includes('secret/prefix'), false);
    assert.equal(JSON.stringify(payload).includes('a'.repeat(64)), false);
  } finally {
    await db.close();
  }
});

test('admin resync only runs configured sources and records outcome and actor', async () => {
  const db = new PGlite();
  try {
    await migrateCatalog(db);
    const adapters = new Map([
      ['fixture', createFixtureAdapter({ source: 'fixture', titles: [] })],
      ['broken', { source: 'broken', async fetchPage() { throw Object.assign(new Error('secret upstream text'), { status: 400 }); } }],
    ]);
    const unknown = await adminCatalogSyncResponse(db, request('/admin/catalog/resync?source=unconfigured', 'POST'), token, adapters);
    assert.equal(unknown.status, 404);
    const success = await adminCatalogSyncResponse(db, request('/admin/catalog/resync?source=fixture', 'POST'), token, adapters, 'operator-7');
    assert.equal(success.status, 200);
    const failure = await adminCatalogSyncResponse(db, request('/admin/catalog/resync?source=broken', 'POST'), token, adapters, 'operator-7');
    assert.equal(failure.status, 502);
    assert.deepEqual((await failure.json()).failureCode, 'upstream_http_400');
    const { rows } = await db.query(
      'SELECT source, actor, outcome, failure_code FROM catalog_admin_sync_event ORDER BY requested_at, id',
    );
    assert.deepEqual(rows.map(row => [row.source, row.actor, row.outcome, row.failure_code]), [
      ['fixture', 'operator-7', 'completed', null],
      ['broken', 'operator-7', 'failed', 'upstream_http_400'],
    ]);
    assert.equal(JSON.stringify(rows).includes('secret upstream text'), false);
  } finally {
    await db.close();
  }
});

test('admin resync resumes the committed cursor instead of restarting a partial run', async () => {
  const db = new PGlite();
  const calls = [];
  let recover = false;
  const adapter = {
    source: 'fixture',
    async fetchPage(cursor) {
      calls.push(cursor);
      if (cursor === null) return { titles: [], nextCursor: 'resume-page-2' };
      assert.equal(cursor, 'resume-page-2');
      if (!recover) throw new Error('temporary fixture failure');
      return { titles: [], nextCursor: null, watermark: 'resumed-v1' };
    },
  };
  try {
    await migrateCatalog(db);
    await assert.rejects(runSync(db, adapter), /temporary fixture failure/);
    assert.deepEqual((await db.query('SELECT cursor FROM catalog_checkpoint WHERE source = $1', ['fixture'])).rows,
      [{ cursor: 'resume-page-2' }]);

    recover = true;
    const response = await adminCatalogSyncResponse(db,
      request('/admin/catalog/resync?source=fixture', 'POST'), token, new Map([['fixture', adapter]]));
    assert.equal(response.status, 200);
    assert.deepEqual(calls, [null, 'resume-page-2', 'resume-page-2']);
    assert.deepEqual((await db.query('SELECT cursor, watermark FROM catalog_checkpoint WHERE source = $1', ['fixture'])).rows,
      [{ cursor: null, watermark: 'resumed-v1' }]);
    assert.equal((await db.query('SELECT outcome FROM catalog_admin_sync_event')).rows[0].outcome, 'completed');
  } finally {
    await db.close();
  }
});
