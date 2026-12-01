import { randomUUID } from 'node:crypto';
import { sourceTransaction, writeCatalog } from './sync.mjs';
import { fetchPageWithRetry, syncFailureCode } from './retry-policy.mjs';

async function getCheckpoint(db, source) {
  const { rows } = await db.query(
    'SELECT cursor, revision::text, watermark, snapshot_id FROM catalog_checkpoint WHERE source = $1', [source],
  );
  return rows[0] ?? { cursor: null, revision: '0', watermark: null, snapshot_id: null };
}

const requiredIdentityPart = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 512;

export function validateAdapterPage(page, checkpoint) {
  if (!page || !Array.isArray(page.titles) ||
      !(page.nextCursor === null || (typeof page.nextCursor === 'string' && page.nextCursor.trim() && page.nextCursor.length <= 4096))) {
    throw new Error('Invalid adapter page');
  }
  const removedTitles = page.removedTitles ?? [];
  const removedEpisodes = page.removedEpisodes ?? [];
  if (!Array.isArray(removedTitles) || !Array.isArray(removedEpisodes)) throw new Error('Invalid adapter tombstones');

  const titleUpdates = new Set(page.titles.map(title => JSON.stringify([title?.id, title?.locale])));
  const episodeUpdates = new Set(page.titles.flatMap(title => (Array.isArray(title?.episodes) ? title.episodes : [])
    .map(episode => JSON.stringify([title?.id, title?.locale, episode?.id]))));
  const titleRemovals = new Set();
  const episodeRemovals = new Set();
  for (const title of removedTitles) {
    if (!requiredIdentityPart(title?.titleId) || !requiredIdentityPart(title?.locale)) {
      throw new Error('Invalid removed title identity');
    }
    const identity = JSON.stringify([title.titleId, title.locale]);
    if (titleRemovals.has(identity) || titleUpdates.has(identity)) throw new Error('Conflicting title change and tombstone');
    titleRemovals.add(identity);
  }
  for (const episode of removedEpisodes) {
    if (!requiredIdentityPart(episode?.titleId) || !requiredIdentityPart(episode?.locale) ||
        !requiredIdentityPart(episode?.episodeId)) throw new Error('Invalid removed episode identity');
    const identity = JSON.stringify([episode.titleId, episode.locale, episode.episodeId]);
    if (episodeRemovals.has(identity) || episodeUpdates.has(identity)) throw new Error('Conflicting episode change and tombstone');
    episodeRemovals.add(identity);
  }

  const hasSnapshot = page.snapshotId !== undefined && page.snapshotId !== null;
  if (hasSnapshot && (!requiredIdentityPart(page.snapshotId) || page.snapshotId.length > 512)) {
    throw new Error('Invalid snapshot identity');
  }
  if (hasSnapshot && (removedTitles.length || removedEpisodes.length)) {
    throw new Error('Authoritative snapshots express removals by omission, not tombstones');
  }
  if (page.snapshotComplete !== undefined && typeof page.snapshotComplete !== 'boolean') {
    throw new Error('Invalid snapshot completion flag');
  }
  if (checkpoint.snapshot_id !== null && (!hasSnapshot || page.snapshotId !== checkpoint.snapshot_id)) {
    throw new Error('Authoritative snapshot identity changed while resuming');
  }
  if (hasSnapshot && checkpoint.snapshot_id === null && checkpoint.cursor !== null) {
    throw new Error('Cannot begin a snapshot in the middle of another sync');
  }
  if (page.snapshotComplete === true && (!hasSnapshot || page.nextCursor !== null)) {
    throw new Error('A completed snapshot must be on its terminal page');
  }
  if (hasSnapshot && page.nextCursor === null && page.snapshotComplete !== true) {
    throw new Error('The terminal snapshot page must declare completion');
  }
  if (page.snapshotComplete === false && !hasSnapshot) throw new Error('Snapshot completion requires a snapshot identity');
  if (page.watermark !== undefined &&
      (page.nextCursor !== null || typeof page.watermark !== 'string' || !page.watermark.trim() || page.watermark.length > 4096)) {
    throw new Error('Expected a nonempty watermark on the final page only');
  }
  return { removedTitles, removedEpisodes, hasSnapshot };
}

async function applyTombstones(db, source, removedTitles, removedEpisodes) {
  for (const { titleId, locale } of removedTitles) {
    await db.query(
      `UPDATE catalog_title SET is_available = false WHERE (source, upstream_id, locale) = ($1, $2, $3)`,
      [source, titleId, locale],
    );
    await db.query(
      'UPDATE catalog_episode SET is_available = false WHERE (source, title_id, locale) = ($1, $2, $3)',
      [source, titleId, locale],
    );
  }
  for (const { titleId, locale, episodeId } of removedEpisodes) {
    await db.query(
      `UPDATE catalog_episode SET is_available = false
       WHERE (source, title_id, locale, upstream_id) = ($1, $2, $3, $4)`,
      [source, titleId, locale, episodeId],
    );
  }
}

async function recordSnapshotItems(db, source, snapshotId, titles) {
  for (const title of titles) {
    await db.query(
      `INSERT INTO catalog_sync_snapshot_seen (source, snapshot_id, item_kind, title_id, locale)
       VALUES ($1, $2, 'title', $3, $4) ON CONFLICT DO NOTHING`,
      [source, snapshotId, title.id, title.locale],
    );
    for (const episode of title.episodes) {
      await db.query(
        `INSERT INTO catalog_sync_snapshot_seen
          (source, snapshot_id, item_kind, title_id, locale, episode_id)
         VALUES ($1, $2, 'episode', $3, $4, $5) ON CONFLICT DO NOTHING`,
        [source, snapshotId, title.id, title.locale, episode.id],
      );
    }
  }
}

async function reconcileSnapshot(db, source, snapshotId) {
  await db.query(
    `UPDATE catalog_episode e SET is_available = false
     WHERE e.source = $1 AND e.is_available AND NOT EXISTS (
       SELECT 1 FROM catalog_sync_snapshot_seen seen
       WHERE seen.source = e.source AND seen.snapshot_id = $2 AND seen.item_kind = 'episode'
         AND (seen.title_id, seen.locale, seen.episode_id) = (e.title_id, e.locale, e.upstream_id)
     )`, [source, snapshotId],
  );
  await db.query(
    `UPDATE catalog_title t SET is_available = false
     WHERE t.source = $1 AND t.is_available AND NOT EXISTS (
       SELECT 1 FROM catalog_sync_snapshot_seen seen
       WHERE seen.source = t.source AND seen.snapshot_id = $2 AND seen.item_kind = 'title'
         AND (seen.title_id, seen.locale) = (t.upstream_id, t.locale)
     )`, [source, snapshotId],
  );
  await db.query('DELETE FROM catalog_sync_snapshot_seen WHERE source = $1 AND snapshot_id = $2', [source, snapshotId]);
}

// Fetch outside the transaction. The revision check prevents stale concurrent
// responses from overwriting a newer committed page.
export async function runSync(db, adapter, options = {}) {
  const { source } = adapter;
  if (typeof source !== 'string' || source.trim() !== source || !source || source.length > 512) {
    throw new Error('Invalid adapter source');
  }

  // Use a dedicated database connection for the duration of the run.
  // The two-argument session lock is separate from the page transaction lock.
  const { rows: [lock] } = await db.query(
    'SELECT pg_try_advisory_lock(84132, hashtext($1)) AS acquired', [source],
  );
  if (!lock.acquired) throw new Error('A sync is already running for this source');
  try {
    // A previous worker can leave a running row if its connection drops.
    await db.query(
      "UPDATE catalog_sync_run SET status = 'failed', finished_at = now(), failure_code = 'worker_interrupted' WHERE source = $1 AND status = 'running'",
      [source],
    );
    return await runPages(db, adapter, source, options.retry);
  } finally {
    await db.query('SELECT pg_advisory_unlock(84132, hashtext($1))', [source]);
  }
}

async function runPages(db, adapter, source, retryOptions) {
  const id = randomUUID();
  await db.query('INSERT INTO catalog_sync_run (id, source, status) VALUES ($1, $2, $3)',
    [id, source, 'running']);
  try {
    let checkpoint = await getCheckpoint(db, source);
    const seen = new Set([checkpoint.cursor]);
    let pages = 0;
    while (pages < 1000) {
      const page = await fetchPageWithRetry(adapter.fetchPage.bind(adapter), checkpoint.cursor,
        { watermark: checkpoint.watermark, snapshotId: checkpoint.snapshot_id }, retryOptions);
      const { titles, nextCursor, watermark, snapshotId, snapshotComplete } = page ?? {};
      const { removedTitles, removedEpisodes, hasSnapshot } = validateAdapterPage(page, checkpoint);
      if (nextCursor !== null &&
          (typeof nextCursor !== 'string' || !nextCursor || seen.has(nextCursor))) {
        throw new Error('Invalid or repeated pagination cursor');
      }

      checkpoint = await sourceTransaction(db, source, async () => {
        const current = await getCheckpoint(db, source);
        if (current.revision !== checkpoint.revision) throw new Error('Checkpoint advanced by another run');
        await writeCatalog(db, { source, titles });
        if (hasSnapshot && current.snapshot_id === null && current.cursor === null) {
          await db.query('DELETE FROM catalog_sync_snapshot_seen WHERE source = $1 AND snapshot_id <> $2', [source, snapshotId]);
        }
        if (hasSnapshot) await recordSnapshotItems(db, source, snapshotId, titles);
        await applyTombstones(db, source, removedTitles, removedEpisodes);
        if (snapshotComplete === true) await reconcileSnapshot(db, source, snapshotId);
        const { rows } = await db.query(
          `INSERT INTO catalog_checkpoint (source, cursor, revision, watermark, snapshot_id)
           VALUES ($1, $2, 1, $3, $4)
           ON CONFLICT (source) DO UPDATE SET cursor = EXCLUDED.cursor,
             revision = catalog_checkpoint.revision + 1, watermark = EXCLUDED.watermark,
             snapshot_id = EXCLUDED.snapshot_id, updated_at = now()
           RETURNING cursor, revision::text, watermark, snapshot_id`,
          [source, nextCursor, watermark ?? checkpoint.watermark, snapshotComplete === true ? null : snapshotId ?? checkpoint.snapshot_id],
        );
        await db.query(
          `UPDATE catalog_sync_run SET pages = pages + 1,
             status = CASE WHEN $2 THEN 'succeeded' ELSE status END,
             finished_at = CASE WHEN $2 THEN now() ELSE finished_at END,
             failure_code = CASE WHEN $2 THEN NULL ELSE failure_code END
           WHERE id = $1`, [id, nextCursor === null],
        );
        return rows[0];
      });
      pages += 1;
      if (nextCursor === null) return { id, pages };
      seen.add(nextCursor);
    }
    throw new Error('Catalog exceeded the page limit');
  } catch (error) {
    await db.query(
      "UPDATE catalog_sync_run SET status = 'failed', finished_at = now(), failure_code = $2 WHERE id = $1",
      [id, syncFailureCode(error)],
    );
    throw error;
  }
}
