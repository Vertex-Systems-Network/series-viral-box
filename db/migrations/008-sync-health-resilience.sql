ALTER TABLE catalog_sync_run
  ADD COLUMN failure_code text;

CREATE TABLE catalog_admin_sync_event (
  id uuid PRIMARY KEY,
  source text NOT NULL,
  actor text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('requested', 'completed', 'failed')),
  sync_run_id uuid REFERENCES catalog_sync_run(id),
  failure_code text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE INDEX catalog_admin_sync_event_source_requested
  ON catalog_admin_sync_event (source, requested_at DESC);

CREATE OR REPLACE VIEW catalog_source_health AS
WITH latest AS (
  SELECT DISTINCT ON (source) source, status, pages, started_at, finished_at, failure_code
  FROM catalog_sync_run
  ORDER BY source, started_at DESC, id DESC
), success AS (
  SELECT source, max(finished_at) AS last_success_at
  FROM catalog_sync_run WHERE status = 'succeeded' GROUP BY source
)
SELECT coalesce(latest.source, checkpoint.source) AS source,
       latest.status, latest.pages, latest.started_at, latest.finished_at,
       success.last_success_at, checkpoint.cursor AS resume_cursor,
       checkpoint.watermark, checkpoint.snapshot_id,
       checkpoint.updated_at AS checkpoint_updated_at, latest.failure_code
FROM latest
FULL OUTER JOIN catalog_checkpoint checkpoint ON checkpoint.source = latest.source
LEFT JOIN success ON success.source = coalesce(latest.source, checkpoint.source);
