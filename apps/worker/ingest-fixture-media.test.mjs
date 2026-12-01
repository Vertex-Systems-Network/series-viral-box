import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { resolveFixtureGrant } from './fixture-grants.mjs';
import { migrateCatalog } from './migrate-catalog.mjs';
import { publishFixtureMedia, localFixtureStorage } from './publish-fixture-media.mjs';
import { syncCatalog } from './sync.mjs';

const run = promisify(execFile);

async function packageColor(root, color) {
  const input = join(root, `source-${color.replace('#', '')}.mp4`);
  await run('ffmpeg', ['-nostdin', '-v', 'error', '-f', 'lavfi', '-i',
    `color=c=${color}:s=160x90:r=12`, '-t', '5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', input]);
  const { stdout } = await run(process.execPath, [
    new URL('../../scripts/package-media.mjs', import.meta.url).pathname, input, root,
  ]);
  return JSON.parse(stdout).directory;
}

test('fixture ingest retries partial uploads, swaps versions atomically and reconciles lost commit replies',
  { timeout: 120_000 }, async () => {
    const root = await mkdtemp(join(tmpdir(), 'svb-ingest-'));
    const db = new PGlite();
    try {
      await migrateCatalog(db);
      await syncCatalog(db, JSON.parse(await readFile(new URL('./fixture.json', import.meta.url), 'utf8')));
      await db.query(`INSERT INTO episode_distribution_rights
        (source, title_id, locale, episode_id, territory, revision, playback_allowed,
         rehost_allowed, download_allowed, effective_from, effective_until, evidence_ref)
        VALUES ('fixture', 'demo-series', 'en', 'demo-1', 'PK', 'rights-v1', true,
         true, true, now() - interval '1 day', now() + interval '1 day', 'ingest-test')`);
      const storage = localFixtureStorage(join(root, 'objects'));
      const firstPackage = await packageColor(root, 'red');
      const firstPrefix = await publishFixtureMedia(db, storage, firstPackage, 'demo-series', 'en', 'demo-1');
      const firstAsset = (await db.query(
        `SELECT checksum FROM fixture_media_asset WHERE is_active AND episode_id = 'demo-1'`,
      )).rows[0];
      assert.ok(firstAsset);

      let writes = 0;
      const failingStorage = {
        bucket: storage.bucket,
        async put(...args) {
          writes += 1;
          if (writes === 2) throw new Error('temporary storage failure');
          return storage.put(...args);
        },
        verify: storage.verify,
      };
      const replacement = await packageColor(root, 'blue');
      await assert.rejects(
        publishFixtureMedia(db, failingStorage, replacement, 'demo-series', 'en', 'demo-1'),
        /temporary storage failure/,
      );
      assert.deepEqual((await db.query(
        `SELECT checksum, storage_prefix FROM fixture_media_asset WHERE is_active AND episode_id = 'demo-1'`,
      )).rows, [{ checksum: firstAsset.checksum, storage_prefix: firstPrefix }]);
      const oldGrant = await resolveFixtureGrant(db,
        { async sign({ key }) { return key; } },
        { titleId: 'demo-series', locale: 'en', episodeId: 'demo-1', kind: 'playback' },
      );
      assert.equal(oldGrant.url, firstPrefix + '/index.m3u8');
      assert.deepEqual((await db.query(
        `SELECT status, failure_code, attempts FROM fixture_media_ingest_attempt WHERE status = 'failed'`,
      )).rows, [{ status: 'failed', failure_code: 'ingest_failed', attempts: 1 }]);

      let begins = 0;
      let lostCommitReply = true;
      const ambiguousDb = {
        query(sql, params) {
          if (sql === 'BEGIN') begins += 1;
          if (sql === 'COMMIT' && begins === 2 && lostCommitReply) {
            lostCommitReply = false;
            return db.query(sql, params).then(() => { throw new Error('connection dropped after commit'); });
          }
          return db.query(sql, params);
        },
      };
      const secondPrefix = await publishFixtureMedia(
        ambiguousDb, storage, replacement, 'demo-series', 'en', 'demo-1',
      );
      assert.notEqual(secondPrefix, firstPrefix);
      const active = (await db.query(
        `SELECT checksum, storage_prefix FROM fixture_media_asset WHERE is_active AND episode_id = 'demo-1'`,
      )).rows[0];
      assert.equal(active.storage_prefix, secondPrefix);
      assert.notEqual(active.checksum, firstAsset.checksum);
      assert.equal(await publishFixtureMedia(db, storage, replacement, 'demo-series', 'en', 'demo-1'), secondPrefix);
      assert.equal((await db.query(
        `SELECT count(*)::int AS count FROM fixture_media_asset WHERE is_active AND episode_id = 'demo-1'`,
      )).rows[0].count, 1);
      assert.deepEqual((await db.query(
        `SELECT status, failure_code, attempts FROM fixture_media_ingest_attempt WHERE checksum = $1`,
        [active.checksum],
      )).rows, [{ status: 'published', failure_code: null, attempts: 2 }]);
    } finally {
      await db.close();
      await rm(root, { recursive: true, force: true });
    }
  });
