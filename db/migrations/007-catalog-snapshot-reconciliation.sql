ALTER TABLE catalog_title
  ADD COLUMN is_available boolean NOT NULL DEFAULT true;

ALTER TABLE catalog_episode
  ADD COLUMN is_available boolean NOT NULL DEFAULT true;

ALTER TABLE catalog_checkpoint
  ADD COLUMN snapshot_id text;

CREATE TABLE catalog_sync_snapshot_seen (
  source text NOT NULL,
  snapshot_id text NOT NULL,
  item_kind text NOT NULL CHECK (item_kind IN ('title', 'episode')),
  title_id text NOT NULL,
  locale text NOT NULL,
  episode_id text NOT NULL DEFAULT '',
  PRIMARY KEY (source, snapshot_id, item_kind, title_id, locale, episode_id),
  CHECK ((item_kind = 'title' AND episode_id = '') OR
         (item_kind = 'episode' AND length(episode_id) > 0))
);

CREATE INDEX catalog_title_available_source
  ON catalog_title (source, locale, upstream_id) WHERE is_available;

CREATE INDEX catalog_episode_available_source
  ON catalog_episode (source, title_id, locale, upstream_id) WHERE is_available;

CREATE INDEX catalog_sync_snapshot_seen_identity
  ON catalog_sync_snapshot_seen (source, snapshot_id, item_kind);
