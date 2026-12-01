-- Rights are episode-scoped and source/locale-specific. They are deliberately
-- separate from the pilot evidence registry: this table is only populated
-- from an approved, auditable rights record.
CREATE TABLE IF NOT EXISTS episode_distribution_rights (
  source text NOT NULL,
  title_id text NOT NULL,
  locale text NOT NULL,
  episode_id text NOT NULL,
  territory text NOT NULL CHECK (territory = '*' OR territory ~ '^[A-Z]{2}$'),
  revision text NOT NULL CHECK (length(revision) > 0),
  playback_allowed boolean NOT NULL DEFAULT false,
  rehost_allowed boolean NOT NULL DEFAULT false,
  download_allowed boolean NOT NULL DEFAULT false,
  effective_from timestamptz NOT NULL,
  effective_until timestamptz NOT NULL,
  evidence_ref text NOT NULL CHECK (length(evidence_ref) > 0),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source, title_id, locale, episode_id, territory, revision),
  FOREIGN KEY (source, title_id, locale, episode_id)
    REFERENCES catalog_episode (source, title_id, locale, upstream_id)
    ON DELETE CASCADE,
  CHECK (effective_until > effective_from)
);

CREATE INDEX IF NOT EXISTS episode_distribution_rights_window
  ON episode_distribution_rights
    (source, title_id, locale, episode_id, territory, effective_from, effective_until);
