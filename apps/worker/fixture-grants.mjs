import { getCdnBase } from './media-settings.mjs';

const scopes = {
  playback: { entry: 'index.m3u8', scope: 'prefix' },
  download: { entry: 'episode.mp4', scope: 'object' },
};

export async function resolveFixtureGrant(db, signer, { titleId, locale, episodeId, kind }) {
  if (!Object.hasOwn(scopes, kind)) throw new Error('Invalid fixture grant kind');
  if (![titleId, locale, episodeId].every(value => typeof value === 'string' && value.trim())) {
    throw new Error('Invalid fixture episode identity');
  }
  const { rows: [asset] } = await db.query(
    `SELECT asset.storage_bucket, asset.storage_prefix FROM fixture_media_asset asset
     JOIN catalog_title title ON (title.source, title.upstream_id, title.locale) =
       (asset.source, asset.title_id, asset.locale) AND title.is_available
     JOIN catalog_episode episode ON (episode.source, episode.title_id, episode.locale, episode.upstream_id) =
       (asset.source, asset.title_id, asset.locale, asset.episode_id) AND episode.is_available
     WHERE asset.source = 'fixture' AND asset.title_id = $1 AND asset.locale = $2 AND asset.episode_id = $3
       AND asset.available_at IS NOT NULL AND asset.storage_bucket IS NOT NULL AND asset.storage_prefix IS NOT NULL
     ORDER BY asset.available_at DESC, asset.checksum DESC LIMIT 1`,
    [titleId, locale, episodeId],
  );
  if (!asset) return null;

  const { entry, scope } = scopes[kind];
  const expiresAt = new Date(Date.now() + 5 * 60_000);
  const prefix = asset.storage_prefix + '/';
  const url = await signer.sign({
    cdnBaseUrl: await getCdnBase(db),
    bucket: asset.storage_bucket,
    key: prefix + entry,
    resource: scope === 'prefix' ? prefix : prefix + entry,
    scope,
    expiresAt,
  });
  return { kind, url, expiresAt: expiresAt.toISOString() };
}
