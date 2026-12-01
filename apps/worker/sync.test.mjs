import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { createFixtureAdapter, createFixtureIncrementalAdapter } from './adapter.mjs';
import { catalogResponse } from './catalog-api.mjs';
import { migrateCatalog } from './migrate-catalog.mjs';
import { runSync } from './run-sync.mjs';
import { syncCatalog } from './sync.mjs';

test('sync imports, replays, updates and preserves existing episodes', async () => {
  const db = new PGlite();
  try {
    await migrateCatalog(db);
    const catalog = JSON.parse(await readFile(new URL('./fixture.json', import.meta.url), 'utf8'));
    assert.deepEqual(await syncCatalog(db, catalog), { titles: 1, episodes: 1 });
    await syncCatalog(db, catalog);
    assert.equal((await db.query('SELECT * FROM catalog_episode')).rows.length, 1);
    catalog.titles[0].episodes = [{ id: 'demo-2', number: 2, name: 'Second Cut' }];
    await syncCatalog(db, catalog);
    catalog.titles[0].episodes[0].name = 'Revised Cut';
    await syncCatalog(db, catalog);
    const query = 'SELECT upstream_id, name FROM catalog_episode ORDER BY episode_number';
    const expected = [
      { upstream_id: 'demo-1', name: 'First Cut' },
      { upstream_id: 'demo-2', name: 'Revised Cut' },
    ];
    assert.deepEqual((await db.query(query)).rows, expected);
    catalog.titles[0].episodes[0].number = 0;
    await assert.rejects(syncCatalog(db, catalog), /Invalid episode/);
    assert.deepEqual((await db.query(query)).rows, expected);

    catalog.titles[0].name = 'Uncommitted revision';
    catalog.titles[0].episodes[0].number = 2;
    const failingConnection = {
      query(sql, params) {
        if (sql.includes('INSERT INTO catalog_episode')) throw new Error('Simulated write failure');
        return db.query(sql, params);
      },
    };
    await assert.rejects(syncCatalog(failingConnection, catalog), /Simulated write failure/);
    assert.equal((await db.query('SELECT name FROM catalog_title')).rows[0].name, 'The Missing Reel');
  } finally {
    await db.close();
  }
});

test('a failed page leaves a durable resume cursor and run history', async () => {
  const { runSync } = await import('./run-sync.mjs');
  const db = new PGlite();
  try {
    await migrateCatalog(db);
    const { titles } = JSON.parse(await readFile(new URL('./fixture.json', import.meta.url), 'utf8'));
    const source = 'paged-fixture';
    await assert.rejects(runSync(db, {
      source,
      async fetchPage(cursor) {
        if (cursor === null) return { titles, nextCursor: 'page-2' };
        return { titles: [{ ...titles[0], episodes: null }], nextCursor: null };
      },
    }), /Invalid title/);
    assert.deepEqual((await db.query('SELECT cursor FROM catalog_checkpoint')).rows, [{ cursor: 'page-2' }]);
    assert.equal((await db.query('SELECT * FROM catalog_episode')).rows.length, 1);

    await runSync(db, {
      source,
      async fetchPage(cursor) {
        assert.equal(cursor, 'page-2');
        const episodes = [{ id: 'demo-2', number: 2, name: 'Second Cut' }];
        return { titles: [{ ...titles[0], episodes }], nextCursor: null };
      },
    });
    assert.deepEqual((await db.query('SELECT cursor FROM catalog_checkpoint')).rows, [{ cursor: null }]);
    assert.deepEqual((await db.query(
      'SELECT status, pages FROM catalog_sync_run ORDER BY started_at',
    )).rows, [{ status: 'failed', pages: 1 }, { status: 'succeeded', pages: 1 }]);
    assert.equal((await db.query('SELECT * FROM catalog_episode')).rows.length, 2);
  } finally {
    await db.close();
  }
});

test('recovers an interrupted run and advances its watermark only on completion', async () => {
  const db = new PGlite();
  try {
    await migrateCatalog(db);
    const source = 'incremental-fixture';
    const run = fetchPage => runSync(db, { source, fetchPage });
    const health = async () => (await db.query('SELECT * FROM catalog_source_health')).rows[0];

    await run(async (cursor, options) => {
      assert.equal(cursor, null);
      assert.equal(options.watermark, null);
      return { titles: [], nextCursor: null, watermark: 'version-1' };
    });
    const lastSuccess = (await health()).last_success_at;
    await db.query(
      "INSERT INTO catalog_sync_run (id, source, status, started_at) VALUES (gen_random_uuid(), $1, 'running', now() - interval '1 hour')",
      [source],
    );

    await assert.rejects(run(async (cursor, options) => {
      assert.equal(options.watermark, 'version-1');
      if (cursor === null) return { titles: [], nextCursor: 'delta-2' };
      throw new Error('feed unavailable');
    }), /feed unavailable/);
    assert.equal((await health()).status, 'failed');
    assert.equal((await health()).resume_cursor, 'delta-2');
    assert.equal((await health()).failure_code, 'sync_failed');
    assert.deepEqual((await health()).last_success_at, lastSuccess);
    assert.equal((await db.query("SELECT * FROM catalog_sync_run WHERE status = 'failed'")).rows.length, 2);

    await run(async (cursor, options) => {
      assert.equal(cursor, 'delta-2');
      assert.equal(options.watermark, 'version-1');
      return { titles: [], nextCursor: null, watermark: 'version-2' };
    });
    assert.equal((await health()).status, 'succeeded');
    assert.equal((await health()).resume_cursor, null);
    assert.equal((await health()).watermark, 'version-2');
    assert.equal((await health()).failure_code, null);
    await run(async (cursor, options) => {
      assert.equal(cursor, null);
      assert.equal(options.watermark, 'version-2');
      return { titles: [], nextCursor: null };
    });
  } finally {
    await db.close();
  }
});

test('runSync retries transient pages and stores only normalized terminal failure codes', async () => {
  const db = new PGlite();
  try {
    await migrateCatalog(db);
    const delays = [];
    let calls = 0;
    await runSync(db, {
      source: 'retry-fixture',
      async fetchPage() {
        calls += 1;
        if (calls === 1) throw Object.assign(new Error('private upstream response'), {
          status: 429, headers: new Headers({ 'Retry-After': '0.2' }),
        });
        return { titles: [], nextCursor: null, watermark: 'retry-v1' };
      },
    }, { retry: { maxAttempts: 3, maxDelayMs: 100, sleep: async ms => delays.push(ms) } });
    assert.equal(calls, 2);
    assert.deepEqual(delays, [100]);

    await assert.rejects(runSync(db, {
      source: 'retry-fixture',
      async fetchPage() { throw Object.assign(new Error('private contract body'), { status: 400 }); },
    }, { retry: { sleep: async () => assert.fail('contract errors are never retried') } }), /private contract body/);
    const { rows } = await db.query(
      'SELECT status, failure_code, watermark, resume_cursor FROM catalog_source_health WHERE source = $1', ['retry-fixture'],
    );
    assert.deepEqual(rows, [{ status: 'failed', failure_code: 'upstream_http_400', watermark: 'retry-v1', resume_cursor: null }]);
    assert.equal(JSON.stringify(rows).includes('private'), false);
  } finally {
    await db.close();
  }
});

test('authoritative snapshot removals wait for completion and resume the same snapshot', async () => {
  const db = new PGlite();
  const source = 'fixture';
  try {
    await migrateCatalog(db);
    const original = {
      source,
      titles: [
        { id: 'keep', locale: 'en', name: 'Keep', synopsis: '', episodes: [
          { id: 'one', number: 1, name: 'One' }, { id: 'two', number: 2, name: 'Two' },
        ] },
        { id: 'retire', locale: 'en', name: 'Retire', synopsis: '', episodes: [
          { id: 'last', number: 1, name: 'Last' },
        ] },
      ],
    };
    await syncCatalog(db, original);

    await assert.rejects(runSync(db, {
      source,
      async fetchPage(cursor, checkpoint) {
        if (cursor === null) {
          assert.equal(checkpoint.snapshotId, null);
          return {
            titles: [{ ...original.titles[0], episodes: [original.titles[0].episodes[0]] }],
            nextCursor: 'snapshot-page-2', snapshotId: 'authoritative-v2',
          };
        }
        assert.equal(checkpoint.snapshotId, 'authoritative-v2');
        throw new Error('feed interrupted');
      },
    }), /feed interrupted/);
    assert.deepEqual((await db.query(
      'SELECT upstream_id, is_available FROM catalog_title WHERE source = $1 ORDER BY upstream_id', [source],
    )).rows, [{ upstream_id: 'keep', is_available: true }, { upstream_id: 'retire', is_available: true }]);
    assert.deepEqual((await db.query(
      `SELECT upstream_id, is_available FROM catalog_episode
       WHERE source = $1 AND title_id = 'keep' ORDER BY upstream_id`, [source],
    )).rows, [{ upstream_id: 'one', is_available: true }, { upstream_id: 'two', is_available: true }]);

    await runSync(db, {
      source,
      async fetchPage(cursor, checkpoint) {
        assert.equal(cursor, 'snapshot-page-2');
        assert.equal(checkpoint.snapshotId, 'authoritative-v2');
        return { titles: [], nextCursor: null, snapshotId: 'authoritative-v2', snapshotComplete: true, watermark: 'v2' };
      },
    });
    assert.deepEqual((await db.query(
      'SELECT upstream_id, is_available FROM catalog_title WHERE source = $1 ORDER BY upstream_id', [source],
    )).rows, [{ upstream_id: 'keep', is_available: true }, { upstream_id: 'retire', is_available: false }]);
    assert.deepEqual((await db.query(
      `SELECT upstream_id, is_available FROM catalog_episode
       WHERE source = $1 AND title_id = 'keep' ORDER BY upstream_id`, [source],
    )).rows, [{ upstream_id: 'one', is_available: true }, { upstream_id: 'two', is_available: false }]);
    assert.equal((await db.query(
      'SELECT count(*)::int AS count FROM catalog_title WHERE source = $1', [source],
    )).rows[0].count, 2, 'removed records remain available for history and foreign-key references');
    assert.deepEqual((await db.query(
      'SELECT cursor, watermark, snapshot_id FROM catalog_checkpoint WHERE source = $1', [source],
    )).rows, [{ cursor: null, watermark: 'v2', snapshot_id: null }]);
    assert.equal((await db.query('SELECT * FROM catalog_sync_snapshot_seen')).rows.length, 0);
  } finally {
    await db.close();
  }
});

test('incremental tombstones are explicit and commit with their watermark', async () => {
  const db = new PGlite();
  try {
    await migrateCatalog(db);
    await syncCatalog(db, {
      source: 'fixture',
      titles: [
        { id: 'series', locale: 'en', name: 'Series', synopsis: '', episodes: [
          { id: 'one', number: 1, name: 'One' }, { id: 'two', number: 2, name: 'Two' },
        ] },
        { id: 'deleted', locale: 'en', name: 'Deleted', synopsis: '', episodes: [
          { id: 'last', number: 1, name: 'Last' },
        ] },
      ],
    });
    const delta = createFixtureIncrementalAdapter('fixture', {
      baseWatermark: null,
      watermark: 'delta-v2',
      pages: [
        { removedEpisodes: [{ titleId: 'series', locale: 'en', episodeId: 'two' }] },
        { removedTitles: [{ titleId: 'deleted', locale: 'en' }] },
      ],
    });
    assert.equal((await runSync(db, delta)).pages, 2);
    assert.deepEqual((await db.query(
      'SELECT upstream_id, is_available FROM catalog_title WHERE source = $1 ORDER BY upstream_id', ['fixture'],
    )).rows, [{ upstream_id: 'deleted', is_available: false }, { upstream_id: 'series', is_available: true }]);
    assert.deepEqual((await db.query(
      `SELECT title_id, upstream_id, is_available FROM catalog_episode
       WHERE source = $1 ORDER BY title_id, upstream_id`, ['fixture'],
    )).rows, [
      { title_id: 'deleted', upstream_id: 'last', is_available: false },
      { title_id: 'series', upstream_id: 'one', is_available: true },
      { title_id: 'series', upstream_id: 'two', is_available: false },
    ]);
    assert.equal((await db.query(
      'SELECT watermark FROM catalog_checkpoint WHERE source = $1', ['fixture'],
    )).rows[0].watermark, 'delta-v2');
    assert.equal((await runSync(db, delta)).pages, 1, 'an already-applied fixture delta is empty at its watermark');
    const get = path => catalogResponse(db, new URL(path, 'http://localhost'), 'GET');
    assert.deepEqual(await (await get('/v1/providers')).json(), { providers: ['fixture'] });
    assert.deepEqual((await (await get('/v1/titles?source=fixture')).json()).titles.map(item => item.id), ['series']);
    assert.equal((await get('/v1/title?source=fixture&locale=en&id=deleted')).status, 404);
    assert.deepEqual((await (await get('/v1/title?source=fixture&locale=en&id=series')).json()).episodes.map(item => item.id), ['one']);
  } finally {
    await db.close();
  }
});

test('fixture adapter pages an immutable authoritative snapshot', async () => {
  const catalog = {
    source: 'fixture',
    titles: [
      { id: 'one', locale: 'en', name: 'One', synopsis: '', episodes: [] },
      { id: 'two', locale: 'en', name: 'Two', synopsis: '', episodes: [] },
    ],
  };
  const adapter = createFixtureAdapter(catalog, { pageSize: 1 });
  const first = await adapter.fetchPage(null, { snapshotId: null });
  assert.equal(first.titles[0].id, 'one');
  assert.equal(first.snapshotComplete, false);
  assert.ok(first.nextCursor);
  const final = await adapter.fetchPage(first.nextCursor, { snapshotId: first.snapshotId });
  assert.equal(final.titles[0].id, 'two');
  assert.equal(final.snapshotComplete, true);
  assert.equal(final.nextCursor, null);
  const changed = createFixtureAdapter({ ...catalog, titles: [{ ...catalog.titles[0], name: 'Changed' }] }, { pageSize: 1 });
  await assert.rejects(changed.fetchPage(first.nextCursor, { snapshotId: first.snapshotId }), /Fixture changed/);
});

test('a failed page transaction rolls back titles and its checkpoint together', async () => {
  const db = new PGlite();
  try {
    await migrateCatalog(db);
    const fixture = JSON.parse(await readFile(new URL('./fixture.json', import.meta.url)));
    const connection = {
      async query(sql, params) {
        if (sql.includes('INSERT INTO catalog_checkpoint')) throw new Error('checkpoint write failed');
        return db.query(sql, params);
      },
    };
    await assert.rejects(runSync(connection, {
      source: fixture.source,
      async fetchPage() { return { titles: fixture.titles, nextCursor: null }; },
    }), /checkpoint write failed/);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM catalog_title')).rows[0].count, 0);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM catalog_checkpoint')).rows[0].count, 0);
    assert.deepEqual((await db.query('SELECT status, pages FROM catalog_sync_run')).rows,
      [{ status: 'failed', pages: 0 }]);
  } finally {
    await db.close();
  }
});

test('a repeated page cursor fails without replaying or advancing the checkpoint', async () => {
  const db = new PGlite();
  try {
    await migrateCatalog(db);
    const fixture = JSON.parse(await readFile(new URL('./fixture.json', import.meta.url)));
    let calls = 0;
    await assert.rejects(runSync(db, {
      source: 'repeat-fixture',
      async fetchPage(cursor) {
        calls += 1;
        if (cursor === null) return { titles: fixture.titles, nextCursor: 'repeat-page' };
        return { titles: fixture.titles, nextCursor: 'repeat-page' };
      },
    }), /Invalid or repeated pagination cursor/);
    assert.equal(calls, 2);
    assert.deepEqual((await db.query('SELECT cursor FROM catalog_checkpoint WHERE source = $1', ['repeat-fixture'])).rows,
      [{ cursor: 'repeat-page' }]);
    assert.equal((await db.query('SELECT count(*)::int AS count FROM catalog_title WHERE source = $1', ['repeat-fixture'])).rows[0].count, 1);
    assert.deepEqual((await db.query('SELECT status, pages FROM catalog_sync_run')).rows,
      [{ status: 'failed', pages: 1 }]);
  } finally {
    await db.close();
  }
});
