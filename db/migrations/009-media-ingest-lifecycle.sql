-- Keep one atomically selected asset per episode while retaining older versions
-- for rollback, auditing, and signed grants that have already been issued.
ALTER TABLE fixture_media_asset
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT false;

WITH ranked AS (
  SELECT source, title_id, locale, episode_id, checksum,
         row_number() OVER (
           PARTITION BY source, title_id, locale, episode_id
           ORDER BY available_at DESC NULLS LAST, checksum DESC
         ) AS rank
  FROM fixture_media_asset
  WHERE available_at IS NOT NULL AND storage_bucket IS NOT NULL AND storage_prefix IS NOT NULL
)
UPDATE fixture_media_asset asset SET is_active = (ranked.rank = 1)
FROM ranked
WHERE (asset.source, asset.title_id, asset.locale, asset.episode_id, asset.checksum) =
      (ranked.source, ranked.title_id, ranked.locale, ranked.episode_id, ranked.checksum);

CREATE UNIQUE INDEX IF NOT EXISTS fixture_media_asset_one_active_episode
  ON fixture_media_asset (source, title_id, locale, episode_id) WHERE is_active;

CREATE TABLE IF NOT EXISTS fixture_media_ingest_attempt (
  source text NOT NULL CHECK (source = 'fixture'),
  title_id text NOT NULL,
  locale text NOT NULL,
  episode_id text NOT NULL,
  checksum text NOT NULL CHECK (checksum ~ '^[a-f0-9]{64}$'),
  storage_bucket text NOT NULL,
  storage_prefix text NOT NULL,
  status text NOT NULL CHECK (status IN ('uploading', 'published', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  failure_code text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source, title_id, locale, episode_id, checksum),
  FOREIGN KEY (source, title_id, locale, episode_id, checksum)
    REFERENCES fixture_media_asset (source, title_id, locale, episode_id, checksum)
    ON DELETE CASCADE
);
