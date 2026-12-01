import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { migrateCatalog } from './migrate-catalog.mjs';

const versionQuery = 'SELECT version, name, checksum, applied_at FROM catalog_schema_migration ORDER BY version';

test('installs the catalog schema once and rejects divergent history', async () => {
  const db = new PGlite();
  try {
    assert.deepEqual(await migrateCatalog(db), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const { rows } = await db.query(versionQuery);
    assert.deepEqual(rows.map(row => row.version), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.ok(rows.every(row => /^[a-f0-9]{64}$/.test(row.checksum)));
    assert.deepEqual(await migrateCatalog(db), []);
    assert.deepEqual((await db.query(versionQuery)).rows, rows);
    await db.query("UPDATE catalog_schema_migration SET checksum = 'different' WHERE version = 1");
    await assert.rejects(migrateCatalog(db), /migration history mismatch at version 1/);
    assert.equal((await db.query(versionQuery)).rows[0].checksum, 'different');
  } finally {
    await db.close();
  }
});

test('adopts existing catalog, account and published asset rows', async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL('../../db/catalog.sql', import.meta.url), 'utf8'));
    await db.exec(`
      INSERT INTO catalog_title VALUES ('fixture', 'title', 'en', 'Title', 'Synopsis');
      INSERT INTO catalog_episode VALUES ('fixture', 'title', 'en', 'episode', 1, 'Episode');
      INSERT INTO app_user (id, email, password_hash, email_verified_at)
      VALUES ('00000000-0000-4000-8000-000000000001', 'viewer@example.test', 'fixture-hash', now());
      INSERT INTO fixture_media_asset
        (source, title_id, locale, episode_id, checksum, storage_bucket, storage_prefix, available_at)
      VALUES ('fixture', 'title', 'en', 'episode', repeat('a', 64), 'fixture-bucket', 'fixture-prefix', now());
    `);
    const queries = [
      'SELECT source, upstream_id, locale, name, synopsis FROM catalog_title',
      'SELECT source, title_id, locale, upstream_id, episode_number, name FROM catalog_episode',
      'SELECT * FROM app_user',
      `SELECT source, title_id, locale, episode_id, checksum, storage_bucket, storage_prefix, available_at
       FROM fixture_media_asset`,
    ];
    const before = [];
    for (const query of queries) before.push((await db.query(query)).rows);
    assert.deepEqual(await migrateCatalog(db), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const [index, query] of queries.entries()) {
      assert.deepEqual((await db.query(query)).rows, before[index]);
    }
  } finally {
    await db.close();
  }
});

test('rolls back schema and ledger together on migration failure', async () => {
  const db = new PGlite();
  const client = {
    query: db.query.bind(db),
    async exec(sql) {
      await db.exec(sql);
      if (sql.includes('CREATE TABLE IF NOT EXISTS email_verification')) throw new Error('Injected migration failure');
    },
  };
  try {
    await assert.rejects(migrateCatalog(client), /Injected migration failure/);
    const { rows } = await db.query("SELECT to_regclass('catalog_title') AS catalog, to_regclass('catalog_schema_migration') AS ledger");
    assert.deepEqual(rows, [{ catalog: null, ledger: null }]);
    assert.deepEqual(await migrateCatalog(db), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  } finally {
    await db.close();
  }
});

test('stores episode rights by source and locale and enforces the effective window', async () => {
  const db = new PGlite();
  try {
    assert.deepEqual(await migrateCatalog(db), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    await db.exec(`
      INSERT INTO catalog_title (source, upstream_id, locale, name, synopsis) VALUES
        ('provider-a', 'series-1', 'en', 'Series EN', ''),
        ('provider-a', 'series-1', 'ar', 'Series AR', ''),
        ('provider-b', 'series-1', 'en', 'Other provider series', '');
      INSERT INTO catalog_episode (source, title_id, locale, upstream_id, episode_number, name) VALUES
        ('provider-a', 'series-1', 'en', 'episode-1', 1, 'Episode EN'),
        ('provider-a', 'series-1', 'ar', 'episode-1', 1, 'Episode AR'),
        ('provider-b', 'series-1', 'en', 'episode-1', 1, 'Other provider episode');
      INSERT INTO episode_distribution_rights
        (source, title_id, locale, episode_id, territory, revision,
         playback_allowed, rehost_allowed, download_allowed,
         effective_from, effective_until, evidence_ref)
      VALUES
        ('provider-a', 'series-1', 'en', 'episode-1', 'AE', 'rights-en-v1',
         true, true, false, '2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z', 'approval-101'),
        ('provider-a', 'series-1', 'ar', 'episode-1', 'AE', 'rights-ar-v1',
         false, false, true, '2026-12-01T00:00:00Z', '2026-12-03T00:00:00Z', 'approval-102'),
        ('provider-b', 'series-1', 'en', 'episode-1', 'SA', 'rights-b-v1',
         true, false, false, '2026-12-01T00:00:00Z', '2026-12-03T00:00:00Z', 'approval-201');
    `);

    const active = await db.query(`
      SELECT source, locale, territory, playback_allowed, rehost_allowed, download_allowed
      FROM episode_distribution_rights
      WHERE effective_from <= $1::timestamptz AND $1::timestamptz < effective_until
      ORDER BY source, locale
    `, ['2026-12-01T12:00:00Z']);
    assert.deepEqual(active.rows.map(({ source, locale, territory }) => [source, locale, territory]), [
      ['provider-a', 'ar', 'AE'], ['provider-a', 'en', 'AE'], ['provider-b', 'en', 'SA'],
    ]);

    const atExpiry = await db.query(`
      SELECT count(*)::int AS active FROM episode_distribution_rights
      WHERE source = 'provider-a' AND locale = 'en'
        AND effective_from <= $1::timestamptz AND $1::timestamptz < effective_until
    `, ['2026-12-02T00:00:00Z']);
    assert.equal(atExpiry.rows[0].active, 0, 'rights are expired at the exclusive end boundary');

    await assert.rejects(db.query(`
      INSERT INTO episode_distribution_rights
        (source, title_id, locale, episode_id, territory, revision,
         effective_from, effective_until, evidence_ref)
      VALUES ('provider-a', 'series-1', 'en', 'episode-1', 'AE', 'rights-en-v1',
        '2026-12-01T00:00:00Z', '2026-12-03T00:00:00Z', 'duplicate-revision')
    `), /duplicate key/i);
    await assert.rejects(db.query(`
      INSERT INTO episode_distribution_rights
        (source, title_id, locale, episode_id, territory, revision,
         effective_from, effective_until, evidence_ref)
      VALUES ('provider-a', 'series-1', 'en', 'missing-episode', 'AE', 'rights-v2',
        '2026-12-01T00:00:00Z', '2026-12-03T00:00:00Z', 'approval-103')
    `), /foreign key/i);
    await assert.rejects(db.query(`
      INSERT INTO episode_distribution_rights
        (source, title_id, locale, episode_id, territory, revision,
         effective_from, effective_until, evidence_ref)
      VALUES ('provider-a', 'series-1', 'en', 'episode-1', 'AE', 'rights-invalid-window',
        '2026-12-03T00:00:00Z', '2026-12-02T00:00:00Z', 'approval-104')
    `), /check constraint/i);
  } finally {
    await db.close();
  }
});
