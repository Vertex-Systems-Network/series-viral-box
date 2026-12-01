import { copyFile, mkdir, rename, rm, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { verifyFixturePackage } from './register-fixture-media.mjs';

function validIdentity(titleId, locale, episodeId) {
  if (![titleId, locale, episodeId].every(value => typeof value === 'string' && value.trim() && value.length <= 512)) {
    throw new Error('Invalid fixture episode identity');
  }
}

export function localFixtureStorage(directory) {
  const root = resolve(directory);
  function pathFor(key) {
    if (!/^fixtures\/[a-f0-9]{64}\/[a-f0-9-]{36}\/(?:episode\.mp4|index\.m3u8|segment-\d+\.ts)$/.test(key)) {
      throw new Error('Invalid fixture storage key');
    }
    return join(root, key);
  }
  return {
    bucket: 'local:' + root,
    async put(key, input) {
      const output = pathFor(key);
      await mkdir(dirname(output), { recursive: true });
      const temporary = output + '.upload-' + randomUUID();
      try {
        await copyFile(input, temporary);
        await rm(output, { force: true });
        await rename(temporary, output);
      } finally {
        await rm(temporary, { force: true });
      }
    },
    async verify(key, expectedBytes) {
      const info = await stat(pathFor(key));
      if (!info.isFile() || info.size !== expectedBytes) throw new Error('Stored fixture object size mismatch');
    },
    async remove(key) { await rm(pathFor(key), { force: true }); },
  };
}

function failureClass(error) {
  const code = String(error?.code ?? error?.cause?.code ?? '');
  if (['ENOENT', 'ENOTDIR'].includes(code)) return 'source_file_missing';
  if (['ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN', 'ECONNREFUSED'].includes(code)) return 'storage_unavailable';
  return 'ingest_failed';
}

/** Publish an already packaged fixture version. Repeating a job reuses its staged prefix. */
export async function publishFixtureMedia(db, storage, directory, titleId, locale, episodeId) {
  validIdentity(titleId, locale, episodeId);
  if (!storage?.bucket || typeof storage.put !== 'function' || typeof storage.verify !== 'function') {
    throw new Error('Fixture storage must provide bucket, put, and verify');
  }
  const { checksum, files } = await verifyFixturePackage(directory);
  const identity = [titleId, locale, episodeId];
  const existing = await db.query(
    `SELECT storage_prefix FROM fixture_media_asset
     WHERE source = 'fixture' AND title_id = $1 AND locale = $2 AND episode_id = $3
       AND checksum = $4 AND storage_bucket = $5 AND available_at IS NOT NULL AND is_active`,
    [...identity, checksum, storage.bucket],
  );
  if (existing.rows.length) return existing.rows[0].storage_prefix;

  const proposedPrefix = `fixtures/${checksum}/${randomUUID()}`;
  // Persist the retry key before upload. Concurrent duplicates converge on the same
  // attempt row and prefix; partially uploaded objects are never grantable.
  await db.query('BEGIN');
  let prefix;
  try {
    await db.query(
      `INSERT INTO fixture_media_asset
         (source, title_id, locale, episode_id, checksum, storage_bucket, storage_prefix, is_active)
       VALUES ('fixture', $1, $2, $3, $4, $5, $6, false)
       ON CONFLICT (source, title_id, locale, episode_id, checksum) DO NOTHING`,
      [...identity, checksum, storage.bucket, proposedPrefix],
    );
    await db.query(
      `INSERT INTO fixture_media_ingest_attempt
         (source, title_id, locale, episode_id, checksum, storage_bucket, storage_prefix, status, attempts)
       VALUES ('fixture', $1, $2, $3, $4, $5, $6, 'uploading', 1)
       ON CONFLICT (source, title_id, locale, episode_id, checksum)
       DO UPDATE SET status = 'uploading', attempts = fixture_media_ingest_attempt.attempts + 1,
         failure_code = NULL, updated_at = now()`,
      [...identity, checksum, storage.bucket, proposedPrefix],
    );
    const attempt = await db.query(
      `SELECT storage_bucket, storage_prefix FROM fixture_media_ingest_attempt
       WHERE source = 'fixture' AND title_id = $1 AND locale = $2 AND episode_id = $3 AND checksum = $4
       FOR UPDATE`, [...identity, checksum],
    );
    if (attempt.rows[0]?.storage_bucket !== storage.bucket) throw new Error('Fixture attempt bucket changed');
    prefix = attempt.rows[0].storage_prefix;
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }

  try {
    // Serialize retries for one checksum while objects are written. The prior
    // episode version stays active until every uploaded object is verified.
    let activationCommitAttempted = false;
    await db.query('BEGIN');
    try {
      const lockedAttempt = await db.query(
        `SELECT status, storage_bucket, storage_prefix FROM fixture_media_ingest_attempt
         WHERE source = 'fixture' AND title_id = $1 AND locale = $2 AND episode_id = $3 AND checksum = $4
         FOR UPDATE`, [...identity, checksum],
      );
      if (lockedAttempt.rows[0]?.storage_bucket !== storage.bucket ||
          lockedAttempt.rows[0]?.storage_prefix !== prefix) throw new Error('Fixture attempt changed during ingest');
      const alreadyActive = await db.query(
        `SELECT storage_prefix FROM fixture_media_asset
         WHERE source = 'fixture' AND title_id = $1 AND locale = $2 AND episode_id = $3
           AND checksum = $4 AND storage_bucket = $5 AND available_at IS NOT NULL AND is_active`,
        [...identity, checksum, storage.bucket],
      );
      if (alreadyActive.rows.length) {
        await db.query(
          `UPDATE fixture_media_ingest_attempt SET status = 'published', failure_code = NULL, updated_at = now()
           WHERE source = 'fixture' AND title_id = $1 AND locale = $2 AND episode_id = $3 AND checksum = $4`,
          [...identity, checksum],
        );
        await db.query('COMMIT');
        return alreadyActive.rows[0].storage_prefix;
      }
      for (const file of files) {
        const key = prefix + '/' + file;
        const sourcePath = join(directory, file);
        const info = await stat(sourcePath);
        await storage.put(key, sourcePath);
        await storage.verify(key, info.size);
      }

      // Serialize version switches for the episode, preserving its old active version
      // if any object upload or verification above failed.
      await db.query(
        `SELECT 1 FROM catalog_episode
         WHERE (source, title_id, locale, upstream_id) = ('fixture', $1, $2, $3) FOR UPDATE`, identity,
      );
      await db.query(
        `UPDATE fixture_media_asset SET is_active = false
         WHERE source = 'fixture' AND title_id = $1 AND locale = $2 AND episode_id = $3 AND is_active`, identity,
      );
      const activated = await db.query(
        `UPDATE fixture_media_asset SET storage_bucket = $5, storage_prefix = $6,
           available_at = now(), is_active = true
         WHERE source = 'fixture' AND title_id = $1 AND locale = $2 AND episode_id = $3 AND checksum = $4
         RETURNING storage_prefix`, [...identity, checksum, storage.bucket, prefix],
      );
      if (!activated.rows.length) throw new Error('Fixture asset row disappeared before activation');
      await db.query(
        `UPDATE fixture_media_ingest_attempt SET status = 'published', failure_code = NULL, updated_at = now()
         WHERE source = 'fixture' AND title_id = $1 AND locale = $2 AND episode_id = $3 AND checksum = $4`,
        [...identity, checksum],
      );
      activationCommitAttempted = true;
      await db.query('COMMIT');
      return prefix;
    } catch (error) {
      if (!activationCommitAttempted) await db.query('ROLLBACK').catch(() => {});
      else {
        // A lost COMMIT response is ambiguous. If the pointer moved, report success;
        // if the database cannot be read, leave the attempt resumable for reconciliation.
        try {
          const outcome = await db.query(
            `SELECT 1 FROM fixture_media_asset
             WHERE source = 'fixture' AND title_id = $1 AND locale = $2 AND episode_id = $3
               AND checksum = $4 AND storage_bucket = $5 AND storage_prefix = $6
               AND available_at IS NOT NULL AND is_active`,
            [...identity, checksum, storage.bucket, prefix],
          );
          if (outcome.rows.length) return prefix;
        } catch { /* retain uploading state; a retry can reconcile the commit */ }
      }
      throw error;
    }
  } catch (error) {
    // Keep the deterministic staged prefix for recovery. Only a normalized class
    // is stored; the raw provider/storage error stays in the process.
    try {
      const published = await db.query(
        `SELECT 1 FROM fixture_media_asset
         WHERE source = 'fixture' AND title_id = $1 AND locale = $2 AND episode_id = $3
           AND checksum = $4 AND storage_bucket = $5 AND storage_prefix = $6
           AND available_at IS NOT NULL AND is_active`,
        [...identity, checksum, storage.bucket, prefix],
      );
      if (published.rows.length) return prefix;
      await db.query(
        `UPDATE fixture_media_ingest_attempt SET status = 'failed', failure_code = $5, updated_at = now()
         WHERE source = 'fixture' AND title_id = $1 AND locale = $2 AND episode_id = $3 AND checksum = $4`,
        [...identity, checksum, failureClass(error)],
      );
    } catch { /* a later retry resumes from the persisted attempt key */ }
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [directory, titleId, locale, episodeId] = process.argv.slice(2);
  const { DATABASE_URL, FIXTURE_MEDIA_BUCKET: bucket, FIXTURE_S3_ENDPOINT: endpoint, FIXTURE_MEDIA_DIR = './var/media' } = process.env;
  if (!directory || !titleId || !locale || !episodeId || !DATABASE_URL ||
      (bucket && !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket))) {
    throw new Error('Set DATABASE_URL and pass DIRECTORY TITLE_ID LOCALE EPISODE_ID');
  }
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const run = promisify(execFile);
  const flags = endpoint ? ['--endpoint-url', endpoint] : [];
  const storage = bucket ? {
    bucket,
    put(key, path) {
      const mime = key.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' :
        key.endsWith('.ts') ? 'video/mp2t' : 'video/mp4';
      return run('aws', [...flags, 's3', 'cp', path, 's3://' + bucket + '/' + key,
        '--content-type', mime, '--only-show-errors'], { timeout: 300_000 });
    },
    async verify(key, expectedBytes) {
      const { stdout } = await run('aws', [...flags, 's3api', 'head-object', '--bucket', bucket,
        '--key', key, '--query', 'ContentLength', '--output', 'text'], { timeout: 30_000 });
      if (Number(stdout.trim()) !== expectedBytes) throw new Error('Stored fixture object size mismatch');
    },
    remove(key) { return run('aws', [...flags, 's3', 'rm', 's3://' + bucket + '/' + key,
      '--only-show-errors'], { timeout: 30_000 }); },
  } : localFixtureStorage(FIXTURE_MEDIA_DIR);
  const client = new pg.Client({ connectionString: DATABASE_URL });
  try {
    await client.connect();
    console.log(await publishFixtureMedia(client, storage, directory, titleId, locale, episodeId));
  } finally {
    await client.end();
  }
}
