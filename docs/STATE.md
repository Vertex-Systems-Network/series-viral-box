# Current project handoff

Baseline is `main` at [`7307e79`](https://github.com/Vertex-Systems-Network/series-viral-box/commit/7307e79cf3faf2b7df6b9c963971a2329d1e83c2), which merged P1-01. Use [BACKLOG.md](BACKLOG.md) for task status, [AUDIT.md](AUDIT.md) for acceptance gaps, and [PLAN.md](PLAN.md) for architecture. Figma/design remains outside this implementation loop.

| Area | Verified checkpoint |
| --- | --- |
| Workspace | Local PostgreSQL, Redis and private S3 round trips, plus frozen pnpm install. [Infrastructure CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43671942781) · [pnpm CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43672246272) |
| Viewer and media | NestJS viewer and Next.js same-origin transport; Chromium recovery, progress and fixture playback; native loopback login and signed HLS/MP4 decode. [Viewer CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43667278081) · [Native media CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43669682055) |
| Expo | Android and iOS JavaScript exports pass. Device playback, interruption and download verification still need an emulator or device. [Expo CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43671664477) |
| Providers | Fixture sync is verified. Live candidate `reelfren/anamana` remains blocked on authoritative inventory, documented limits, approved media and distribution rights. [Registry CI](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/43672424811) |

## Active task: P1-02

Claimed in draft [PR #23](https://github.com/Vertex-Systems-Network/series-viral-box/pull/23), branch `codex/p1-02-catalog-api-contract`. The PR adds the OpenAPI 3.1 catalog contract, a reproducible browser/native client generator, canonical `GET /v1/titles/{id}` detail route with the old fixture route preserved, and filter-bound cursors. It adds contract drift checking to Catalog sync CI.

**Local verification:** `pnpm install --frozen-lockfile`, `pnpm api:check`, `pnpm test` (28 passed), `pnpm --filter @series-viral-box/web build`, and `node --test scripts/platform-parity.test.mjs` (1 passed). Catalog sync and Media playback CI are running; the first Expo export exposed Metro resolution for the shared workspace client. Added an Expo watch-folder configuration. The local Expo dependencies are unavailable in this workspace, so the Expo rerun will verify that correction.

**Next action:** Push the implementation to PR #23, check its Catalog sync and Media playback runs, and record the CI result. P2-01 is independently ready after P1-01; take it after P1-02 is reviewed and merged.

## Blocked external acceptance

P0-02 live-source qualification needs authoritative inventory, documented provider limits, approved media and distribution-rights evidence. Actual Android/iOS device acceptance needs a runtime device or simulator. Do not infer live rights or publish from fixture evidence.
