CREATE TABLE IF NOT EXISTS catalog_title (
  source text NOT NULL,
  upstream_id text NOT NULL,
  locale text NOT NULL,
  name text NOT NULL,
  synopsis text NOT NULL,
  PRIMARY KEY (source, upstream_id, locale)
);

CREATE TABLE IF NOT EXISTS catalog_episode (
  source text NOT NULL,
  title_id text NOT NULL,
  locale text NOT NULL,
  upstream_id text NOT NULL,
  episode_number integer NOT NULL CHECK (episode_number > 0),
  name text NOT NULL,
  PRIMARY KEY (source, title_id, locale, upstream_id),
  FOREIGN KEY (source, title_id, locale)
    REFERENCES catalog_title (source, upstream_id, locale)
);

CREATE TABLE IF NOT EXISTS catalog_checkpoint (
  source text PRIMARY KEY,
  cursor text,
  revision bigint NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS catalog_sync_run (
  id uuid PRIMARY KEY,
  source text NOT NULL,
  status text NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
  pages integer NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

ALTER TABLE catalog_checkpoint ADD COLUMN IF NOT EXISTS watermark text;

CREATE INDEX IF NOT EXISTS catalog_sync_run_source_started
  ON catalog_sync_run (source, started_at DESC);

CREATE OR REPLACE VIEW catalog_source_health AS
SELECT latest.source, latest.status, latest.pages, latest.started_at,
       latest.finished_at, success.last_success_at, checkpoint.cursor AS resume_cursor
FROM (
  SELECT DISTINCT ON (source) source, status, pages, started_at, finished_at
  FROM catalog_sync_run
  ORDER BY source, started_at DESC, id DESC
) latest
LEFT JOIN (
  SELECT source, max(finished_at) AS last_success_at
  FROM catalog_sync_run WHERE status = 'succeeded' GROUP BY source
) success USING (source)
LEFT JOIN catalog_checkpoint checkpoint USING (source);

CREATE TABLE IF NOT EXISTS fixture_media_asset (
  source text NOT NULL,
  title_id text NOT NULL,
  locale text NOT NULL,
  episode_id text NOT NULL,
  checksum text NOT NULL CHECK (checksum ~ '^[a-f0-9]{64}$'),
  PRIMARY KEY (source, title_id, locale, episode_id, checksum),
  CHECK (source = 'fixture'),
  FOREIGN KEY (source, title_id, locale, episode_id)
    REFERENCES catalog_episode (source, title_id, locale, upstream_id)
);

ALTER TABLE fixture_media_asset ADD COLUMN IF NOT EXISTS storage_bucket text;
ALTER TABLE fixture_media_asset ADD COLUMN IF NOT EXISTS storage_prefix text;
ALTER TABLE fixture_media_asset ADD COLUMN IF NOT EXISTS available_at timestamptz;

CREATE TABLE IF NOT EXISTS media_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  cdn_base_url text
);

CREATE TABLE IF NOT EXISTS app_user (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  disabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS app_session (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS app_session_expiry ON app_session(expires_at);

CREATE TABLE IF NOT EXISTS oauth_provider_settings (
  provider text PRIMARY KEY CHECK (provider IN ('google', 'apple')),
  enabled boolean NOT NULL DEFAULT false,
  client_id text,
  team_id text,
  key_id text
);

ALTER TABLE app_user ALTER COLUMN password_hash DROP NOT NULL;
CREATE TABLE IF NOT EXISTS oauth_identity (
  provider text NOT NULL,
  subject text NOT NULL,
  user_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  PRIMARY KEY (provider, subject)
);
CREATE TABLE IF NOT EXISTS oauth_attempt (
  state text PRIMARY KEY,
  provider text NOT NULL,
  browser_hash text NOT NULL,
  nonce text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);

CREATE TABLE IF NOT EXISTS viewer_bookmark (
 user_id uuid REFERENCES app_user(id) ON DELETE CASCADE,
 source text, title_id text, locale text,
 saved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, source, title_id, locale),
 FOREIGN KEY (source, title_id, locale) REFERENCES catalog_title
   (source, upstream_id, locale) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS viewer_progress (
 user_id uuid REFERENCES app_user(id) ON DELETE CASCADE,
 source text, title_id text, locale text, episode_id text,
 position_seconds integer NOT NULL CHECK (position_seconds >= 0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, source, title_id, locale, episode_id),
 FOREIGN KEY (source, title_id, locale, episode_id) REFERENCES catalog_episode
   (source, title_id, locale, upstream_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS password_reset (
  user_id uuid PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);

ALTER TABLE app_user ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
CREATE TABLE IF NOT EXISTS email_verification (
  user_id uuid PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);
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
