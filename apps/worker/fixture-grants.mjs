import { getCdnBase } from './media-settings.mjs';

const maximumGrantLifetimeMs = 5 * 60_000;
const scopes = {
  playback: { entry: 'index.m3u8', scope: 'prefix' },
  download: { entry: 'episode.mp4', scope: 'object' },
};

export async function resolveFixtureGrant(db, signer, { titleId, locale, episodeId, kind, territory = 'PK' }) {
  if (!Object.hasOwn(scopes, kind)) throw new Error('Invalid fixture grant kind');
  if (![titleId, locale, episodeId].every(value => typeof value === 'string' && value.trim())) {
    throw new Error('Invalid fixture episode identity');
  }
  if (typeof territory !== 'string' || !/^[A-Z]{2}$/.test(territory)) {
    throw new Error('Invalid fixture grant territory');
  }
  const { rows: [asset] } = await db.query(
    `SELECT asset.storage_bucket, asset.storage_prefix, rights.revision,
       rights.effective_until
     FROM fixture_media_asset asset
     JOIN catalog_title title ON (title.source, title.upstream_id, title.locale) =
       (asset.source, asset.title_id, asset.locale) AND title.is_available
     JOIN catalog_episode episode ON (episode.source, episode.title_id, episode.locale, episode.upstream_id) =
       (asset.source, asset.title_id, asset.locale, asset.episode_id) AND episode.is_available
     JOIN LATERAL (
       SELECT revision, effective_until FROM episode_distribution_rights
       WHERE source = asset.source AND title_id = asset.title_id AND locale = asset.locale
         AND episode_id = asset.episode_id AND territory IN ($4, '*')
         AND effective_from <= now() AND effective_until > now()
         AND (playback_allowed OR $5 = 'download')
         AND (rehost_allowed OR $5 = 'download')
         AND ($5 <> 'download' OR download_allowed)
       ORDER BY (territory = $4) DESC, effective_from DESC, recorded_at DESC
       LIMIT 1
     ) rights ON true
     WHERE asset.source = 'fixture' AND asset.title_id = $1 AND asset.locale = $2 AND asset.episode_id = $3
       AND asset.available_at IS NOT NULL AND asset.storage_bucket IS NOT NULL AND asset.storage_prefix IS NOT NULL
       AND asset.is_active
     LIMIT 1`,
    [titleId, locale, episodeId, territory, kind],
  );
  if (!asset) return null;

  const { entry, scope } = scopes[kind];
  const expiresAt = new Date(Math.min(Date.now() + maximumGrantLifetimeMs, new Date(asset.effective_until).getTime()));
  if (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) return null;
  const prefix = asset.storage_prefix + '/';
  const url = await signer.sign({
    cdnBaseUrl: await getCdnBase(db),
    bucket: asset.storage_bucket,
    key: prefix + entry,
    resource: scope === 'prefix' ? prefix : prefix + entry,
    scope,
    expiresAt,
  });
  return { kind, url, expiresAt: expiresAt.toISOString(), rightsRevision: asset.revision };
}
