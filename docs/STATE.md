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

**Verification:** `pnpm install --frozen-lockfile`, `pnpm api:check`, `pnpm test` (28 passed), `pnpm --filter @series-viral-box/web build`, and `node --test scripts/platform-parity.test.mjs` passed locally. Expo fixture, Catalog sync and Media playback CI all passed on `69caf1a`. A final same-origin detail proxy assertion was added to the parity test and passes locally; its CI run is pending.

**Next action:** Confirm CI on the final parity assertion, then mark PR #23 ready for review. P2-01 is independently ready after P1-01; take it after P1-02 is reviewed and merged.

## Blocked external acceptance

P0-02 live-source qualification needs authoritative inventory, documented provider limits, approved media and distribution-rights evidence. Actual Android/iOS device acceptance needs a runtime device or simulator. Do not infer live rights or publish from fixture evidence.
