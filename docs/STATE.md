# Current project handoff

Baseline is `main` at [`7307e79`](https://github.com/Vertex-Systems-Network/series-viral-box/commit/7307e79cf3faf2b7df6b9c963971a2329d1e83c2), which merged P1-01. Use [BACKLOG.md](BACKLOG.md) for task status, [AUDIT.md](AUDIT.md) for acceptance gaps, and [PLAN.md](PLAN.md) for architecture. Figma/design remains outside this implementation loop.

## Review: P1-02

[PR #23](https://github.com/Vertex-Systems-Network/series-viral-box/pull/23) is ready for review. It adds the OpenAPI catalog contract, generated web/native clients, stable filter-bound cursors, and canonical title detail routing with a compatibility alias. Local install, generated-contract check, all 28 worker tests, web build and Next/Nest parity pass. Catalog sync, Media playback and Expo fixture CI all pass.

## Active task: P2-01

Claimed in draft [PR #24](https://github.com/Vertex-Systems-Network/series-viral-box/pull/24), branch `codex/p2-01-fixture-sync-semantics`. The existing adapter and checkpoint worker cover basic fixture sync and failure recovery. Complete the P2-01 acceptance by specifying/reinforcing backfill and incremental adapter semantics, safe deletion handling, transaction boundaries and checkpoint recovery using fixture-only data.

**Next action:** Inspect adapter and sync contracts against the acceptance criteria, then implement the missing semantics and tests. Keep source data synthetic; live-source qualification remains blocked.

## Blocked external acceptance

P0-02 live-source qualification needs authoritative inventory, documented provider limits, approved media and distribution-rights evidence. Actual Android/iOS device acceptance still needs an emulator or device. Do not infer live rights or publish from fixture evidence.
