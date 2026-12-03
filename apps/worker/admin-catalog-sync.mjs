import { randomUUID } from 'node:crypto';
import { runSync } from './run-sync.mjs';
import { syncFailureCode } from './retry-policy.mjs';
import { handleMediaSettings } from './media-settings.mjs';

const reply = (data, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});

export async function adminCatalogSyncResponse(db, request, token, adapters, actor = 'media-admin', options = {}) {
  const url = new URL(request.url);
  const probe = new Request(url, { method: 'OPTIONS', headers: request.headers });
  if ((await handleMediaSettings(probe, db, token)).status === 401) return reply({ error: 'unauthorized' }, 401);

  if (url.pathname === '/admin/catalog/health') {
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    const { rows } = await db.query('SELECT * FROM catalog_source_health ORDER BY source LIMIT 500');
    return reply({ sources: rows });
  }

  if (url.pathname === '/admin/catalog/assets') {
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    const { rows } = await db.query(
      `SELECT asset.source, asset.title_id AS "titleId", asset.locale,
              asset.episode_id AS "episodeId", title.name AS "titleName",
              episode.episode_number AS "episodeNumber", asset.is_active AS "active",
              asset.available_at AS "availableAt",
              CASE WHEN asset.is_active AND asset.available_at IS NOT NULL
                         AND asset.storage_bucket IS NOT NULL AND asset.storage_prefix IS NOT NULL
                   THEN 'ready' ELSE 'unavailable' END AS status
       FROM fixture_media_asset asset
       LEFT JOIN catalog_title title
         ON (title.source, title.upstream_id, title.locale) = (asset.source, asset.title_id, asset.locale)
       LEFT JOIN catalog_episode episode
         ON (episode.source, episode.title_id, episode.locale, episode.upstream_id) =
            (asset.source, asset.title_id, asset.locale, asset.episode_id)
       ORDER BY asset.available_at DESC NULLS LAST, asset.source, asset.title_id,
                asset.locale, episode.episode_number LIMIT 200`,
    );
    return reply({ assets: rows });
  }

  if (url.pathname !== '/admin/catalog/resync') return reply({ error: 'not_found' }, 404);
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const source = url.searchParams.get('source');
  if (typeof source !== 'string' || !source || source.trim() !== source || source.length > 512) {
    return reply({ error: 'invalid_source' }, 400);
  }
  const adapter = adapters.get(source);
  if (!adapter) return reply({ error: 'source_not_configured' }, 404);

  const eventId = randomUUID();
  await db.query(
    `INSERT INTO catalog_admin_sync_event (id, source, actor, outcome)
     VALUES ($1, $2, $3, 'requested')`, [eventId, source, actor],
  );
  let client = db;
  let release;
  try {
    if (typeof db.connect === 'function') {
      client = await db.connect();
      release = () => client.release();
    }
    const run = await runSync(client, adapter, options.retry ? { retry: options.retry } : {});
    await db.query(
      `UPDATE catalog_admin_sync_event SET outcome = 'completed', sync_run_id = $2, finished_at = now()
       WHERE id = $1`, [eventId, run.id],
    );
    return reply({ eventId, source, outcome: 'completed', run });
  } catch (error) {
    await db.query(
      `UPDATE catalog_admin_sync_event SET outcome = 'failed', failure_code = $2, finished_at = now()
       WHERE id = $1`, [eventId, syncFailureCode(error)],
    );
    if (/already running/i.test(error?.message ?? '')) return reply({ error: 'sync_already_running', eventId }, 409);
    return reply({ error: 'sync_failed', failureCode: syncFailureCode(error), eventId }, 502);
  } finally {
    release?.();
  }
}
