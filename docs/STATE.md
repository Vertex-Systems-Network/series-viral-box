# Current project handoff

Baseline is `main` at [`7307e79`](https://github.com/Vertex-Systems-Network/series-viral-box/commit/7307e79cf3faf2b7df6b9c963971a2329d1e83c2), which merged P1-01. Use [BACKLOG.md](BACKLOG.md) for task status, [AUDIT.md](AUDIT.md) for acceptance gaps, and [PLAN.md](PLAN.md) for architecture. Figma/design remains outside this implementation loop.

## Review: P1-02

[PR #23](https://github.com/Vertex-Systems-Network/series-viral-box/pull/23) is ready for review. It adds the OpenAPI catalog contract, generated web/native clients, stable filter-bound cursors, and canonical title detail routing with a compatibility alias. Local install, generated-contract check, all 28 worker tests, web build and Next/Nest parity pass. Catalog sync, Media playback and Expo fixture CI all pass.

## Review: P2-01

[PR #24](https://github.com/Vertex-Systems-Network/series-viral-box/pull/24) is ready for review on branch `codex/p2-01-fixture-sync-semantics`. Added migration `007-catalog-snapshot-reconciliation.sql`, an immutable content-digest fixture adapter, a documented snapshot/incremental page contract, snapshot staging and terminal reconciliation, explicit title/episode tombstones, and soft availability filtering for catalog, coverage and new fixture grants. Partial scans never remove absent entries; snapshot removal happens only with its terminal checkpoint transaction.

**Verification:** `pnpm install --frozen-lockfile`, `pnpm test` (33 passed), `pnpm --filter @series-viral-box/web build`, and `node --test scripts/platform-parity.test.mjs` passed locally. [Catalog sync CI passed](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/46645337071) and [Media playback CI passed](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/46645337078).

**Next action:** Await maintainer review and merge. P2-02 and P3-01 depend on this merge. Source data stays synthetic; live-source qualification remains blocked.

## Blocked external acceptance

P0-02 live-source qualification needs authoritative inventory, documented provider limits, approved media and distribution-rights evidence. Actual Android/iOS device acceptance still needs an emulator or device. Do not infer live rights or publish from fixture evidence.
