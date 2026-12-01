# Current project handoff

Baseline is `main` at [`67b5422`](https://github.com/Vertex-Systems-Network/series-viral-box/commit/67b542254f2619babe1d0ab08e471384ac926f3d), which merged P2-01. P1-02 is merged in PR #23 and P2-01 in PR #24. Use [BACKLOG.md](BACKLOG.md) for status and [AUDIT.md](AUDIT.md) for acceptance gaps. Figma/design and AI scheduling remain outside this implementation loop.

## Review: P3-01

Claimed in draft [PR #26](https://github.com/Vertex-Systems-Network/series-viral-box/pull/26), branch `codex/p3-01-ingest-storage-pipeline`, from main `67b5422`. P2-02 is independently in review in [PR #25](https://github.com/Vertex-Systems-Network/series-viral-box/pull/25).

**Scope:** Recoverable fixture ingest and object storage publication only. Added migration `009-media-ingest-lifecycle.sql` with durable per-version attempt state and a single active asset pointer. Package validation checks MP4 checksum, duration and video stream plus HLS playlist and segment files. Uploads are staged at a persisted prefix, verified by byte length, then activated in one transaction. A failed replacement leaves the prior version active; retries resume the same prefix; ambiguous commit replies reconcile against the active pointer. Added `pnpm media:ingest:fixture` and documented local/S3-compatible setup. No external provider content or production rights assumptions.

**Verification:** `pnpm install --frozen-lockfile`, `pnpm test` (41 passed), `pnpm api:check`, `pnpm adapters:check`, `pnpm --filter @series-viral-box/web build`, `node --test scripts/platform-parity.test.mjs` (run after the build), and `git diff --check` passed. The new PGlite/FFmpeg integration test covers partial upload/retry, old-version grants, atomic replacement, duplicate job, and lost COMMIT response reconciliation. P3 CI is pending on PR #26.

**Next:** Maintainer review and merge of PR #26, stacked on P2-02 PR #25. Catalog sync CI #140 passed on current head; Media playback CI #99 passed on the same implementation tree before the CI-only FFmpeg setup change. After P3-01 merges, P3-02 becomes dependency-ready. P2-02 is also ready for review in PR #25; its Catalog sync and Media playback CI passed.

## Verified checkpoints

| Area | Evidence |
| --- | --- |
| Workspace and integration | Local Postgres, Redis and private S3 round trips plus frozen pnpm install; see prior infrastructure/pnpm CI in repository history. |
| Viewer and delivery | Chromium fixture playback, progress, recovery, native signed HLS/MP4 decode and private-origin CDN path are covered by Media playback CI. |
| Expo | Android/iOS JS exports pass; real device playback/interruption/download still needs emulator or device acceptance. |
| Providers | Fixture sync only. Live candidate `reelfren/anamana` remains blocked on authoritative inventory, documented provider limits, approved media and distribution rights. |
| Catalog contract | OpenAPI 3.1, generated browser/native clients, stable filter-bound cursors and contract drift CI merged in PR #23. |

## External blockers

P0-02 needs authoritative inventory, documented rate limits, approved media and distribution-rights evidence. Actual Android/iOS device acceptance needs a runtime device or simulator. Fixture evidence cannot establish live rights.
