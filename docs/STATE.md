# Current project handoff

Baseline is `main` at [`67b5422`](https://github.com/Vertex-Systems-Network/series-viral-box/commit/67b542254f2619babe1d0ab08e471384ac926f3d), which merged P2-01. Use [BACKLOG.md](BACKLOG.md) for task status, [AUDIT.md](AUDIT.md) for acceptance gaps, and [PLAN.md](PLAN.md) for architecture. Figma/design and AI scheduling remain outside this implementation loop.

## Active task: P2-02

Claimed in draft [PR #25](https://github.com/Vertex-Systems-Network/series-viral-box/pull/25), branch `codex/p2-02-sync-health-resilience`.

**Goal:** Extend the verified snapshot/tombstone worker with source health visibility, safe admin resync, bounded transient retries, incomplete-run protection and adapter contract drift checks.

**Acceptance:** Verify source health fields and partial runs; resync records and resumes from committed checkpoints; 429/5xx retries honor `Retry-After` with a bound; permanent and schema errors do not advance checkpoints; incomplete scans never imply removals; deterministic drift fixtures and local/CI checks pass.

**Implemented:** Migration `008-sync-health-resilience.sql` adds normalized run failure codes and an expanded health view, plus audited admin resync events. The loopback admin API now exposes authenticated source health and configured-source resync; retries are bounded and respect `Retry-After`; `pnpm adapters:check` validates the fixture adapters against the documented contract in CI. Resync reuses the per-source lock and committed checkpoint.

**Verification:** Frozen install, all 40 worker tests, `pnpm api:check`, `pnpm adapters:check`, web build, and Next/Nest platform parity passed locally. Fresh Catalog sync and Media playback CI are pending for the implementation commit.

**Next:** Push implementation, confirm Catalog sync and Media playback CI, then mark PR #25 ready. P3-01 is independently ready after P2-01 merged and is the next task in this run. Fixture data only; live source qualification remains blocked.

## Verified gates

- P1-02 merged in [PR #23](https://github.com/Vertex-Systems-Network/series-viral-box/pull/23): OpenAPI 3.1, generated browser/native clients, filter-bound cursors, canonical title detail route and contract drift CI.
- P2-01 merged in [PR #24](https://github.com/Vertex-Systems-Network/series-viral-box/pull/24): versioned snapshot/tombstone sync, resumable checkpoint reconciliation and availability filtering. The integrated branch passed 33 tests, contract check, web build, parity, Catalog sync CI and Media playback CI.

## External acceptance still blocked

P0-02 needs authoritative inventory, provider limits, approved media and rights evidence. Android/iOS playback and download acceptance still needs an emulator or device. Do not infer live rights from fixture data.
