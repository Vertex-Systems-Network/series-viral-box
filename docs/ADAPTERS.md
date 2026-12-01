# Catalog adapter contract

Each adapter exposes a stable `source` key and `fetchPage(cursor, checkpoint)`. `checkpoint` contains the last committed opaque `watermark` and, for an interrupted authoritative scan, its `snapshotId`. A page contains a complete `titles` array for that page and a `nextCursor` string or `null`.

Adapters use one of two removal-safe modes:

- **Authoritative snapshot:** Every page carries the same nonempty `snapshotId`. The terminal page has `nextCursor: null` and `snapshotComplete: true`. The combined pages must represent the complete title, locale, and episode inventory for that source; snapshot pages do not carry tombstones. The worker records page identities as it commits and hides items missing from the completed scan only on the terminal transaction. An interrupted scan resumes with its original `snapshotId`; a changed snapshot is rejected.
- **Incremental feed:** Pages omit `snapshotId`. Removals must be explicit in `removedTitles: [{ titleId, locale }]` and `removedEpisodes: [{ titleId, locale, episodeId }]`. A feed may return a nonempty `watermark` on its terminal page. The worker advances the watermark only in the same transaction that commits the terminal page.

Every page write, tombstone, snapshot staging row and checkpoint update commits together. Repeated cursors, conflicting updates and tombstones, malformed identities, or changed snapshot identities fail the run. A missing record in an incomplete scan is never treated as a deletion. Removed catalog rows are marked unavailable instead of physically deleted, preserving bookmarks, progress, rights references and audit history. Reimporting a record makes it available again. Public catalog listing, details, coverage export and new fixture grants ignore unavailable records.

`apps/worker/adapter.mjs` contains the deterministic fixture snapshot adapter. Its cursor includes a content digest, so it refuses to continue if the fixture changes mid-scan. Do not use fixture data to qualify a live source or infer distribution rights.
