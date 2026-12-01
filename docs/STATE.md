# Current project handoff

Baseline is `main` at [`5e39a65`](https://github.com/Vertex-Systems-Network/series-viral-box/commit/5e39a65ad2dbb30d861a5c705c038a99045cdb87), which merged P1-02. Use [BACKLOG.md](BACKLOG.md) for task status, [AUDIT.md](AUDIT.md) for acceptance gaps, and [PLAN.md](PLAN.md) for architecture. Figma/design remains outside this implementation loop.

| Area | Verified checkpoint |
| --- | --- |
| Workspace | Local PostgreSQL, Redis and private S3 round trips, plus frozen pnpm install. [Infrastructure CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43671942781) · [pnpm CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43672246272) |
| Viewer and media | NestJS viewer and Next.js same-origin transport; Chromium recovery, progress and fixture playback; native loopback login and signed HLS/MP4 decode. [Viewer CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43667278081) · [Native media CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43669682055) |
| Expo | Android and iOS JavaScript exports pass. Device playback, interruption and download verification still need an emulator or device. [Expo CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43671664477) |
| Providers | Fixture sync is verified. Live candidate `reelfren/anamana` remains blocked on authoritative inventory, documented limits, approved media and distribution rights. [Registry CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43672424811) |
| Catalog contract | P1-02 is merged in [PR #23](https://github.com/Vertex-Systems-Network/series-viral-box/pull/23): OpenAPI 3.1, generated browser/native clients, stable filter-bound cursors, canonical title detail route and contract drift CI. |

## Review: P2-01

[PR #24](https://github.com/Vertex-Systems-Network/series-viral-box/pull/24) is ready for review on branch `codex/p2-01-fixture-sync-semantics`. It adds migration `007-catalog-snapshot-reconciliation.sql`, an immutable content-digest fixture adapter, a documented snapshot/incremental page contract, snapshot staging and terminal reconciliation, explicit title/episode tombstones, and soft availability filtering for catalog, coverage and new fixture grants. Partial scans never remove absent entries; snapshot removal happens only with its terminal checkpoint transaction. The branch now includes P1-02 from main, with both API contract and adapter links retained in README.

**Verification:** Before integrating P1-02, `pnpm install --frozen-lockfile`, `pnpm test` (33 passed), `pnpm --filter @series-viral-box/web build`, and `node --test scripts/platform-parity.test.mjs` passed. [Catalog sync CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/46645337071) and [Media playback CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/46645337078) passed on implementation commit `fe93053`. Re-run the local checks on the merged branch before review.

**Next action:** Verify the integrated branch and confirm PR #24 no longer has merge conflicts. P2-02 and P3-01 remain gated on P2-01 merging. Source data stays synthetic; live-source qualification remains blocked.

## Blocked external acceptance

P0-02 live-source qualification needs authoritative inventory, documented provider limits, approved media and distribution-rights evidence. Actual Android/iOS device acceptance needs a runtime device or simulator. Do not infer live rights or publish from fixture evidence.
