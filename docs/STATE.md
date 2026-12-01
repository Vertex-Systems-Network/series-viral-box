# Current project handoff

Baseline is `main` at [`eee9954`](https://github.com/Vertex-Systems-Network/series-viral-box/commit/eee9954d72b947793fb8a67dd34a51aeac165a03), including merged P3-02 (#27), P3-01 (#26), P2-02 (#25), P2-01 (#24), and P1-02 (#23). Use [BACKLOG.md](BACKLOG.md) for status and [AUDIT.md](AUDIT.md) for acceptance gaps. Figma/design and AI scheduling remain outside this implementation loop.

## Completed: P3-02

Merged in [PR #27](https://github.com/Vertex-Systems-Network/series-viral-box/pull/27), squash commit `eee9954`.

**Scope:** Fixture playback/download grants now require an active asset and episode-scoped distribution rights for the requested territory and current window. Playback requires playback plus rehosting permission; download requires download permission. Expiry is bounded by the rights end and the five-minute maximum. Rights denial, inactive/removed media, failed replacement fallback, authenticated delivery, and playback/download delivery are covered.

**Verification:** 41 worker tests, 4 media-delivery tests, platform parity, API generation, adapter contract, and diff checks passed. Catalog sync and Media playback CI both passed on PR #27.

**Next:** No further implementation task is dependency-ready in the current code-only loop. P4-02 and P5-01 wait for P4-01's responsive web/mobile/admin design spec. P0-02 and the live pilot remain blocked on authoritative source inventory, rate limits, approved media, and distribution-rights evidence. Resume implementation once P4-01 or P0-02 prerequisites are delivered.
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
