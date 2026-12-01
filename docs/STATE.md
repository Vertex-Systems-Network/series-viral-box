# Current project handoff

Baseline is `main` at [`ca49034`](https://github.com/Vertex-Systems-Network/series-viral-box/commit/ca49034ed8804dbcf3b030924803dd032ec79047), including merged P3-02 (#27), P3-01 (#26), P2-02 (#25), P2-01 (#24), and P1-02 (#23). Use [BACKLOG.md](BACKLOG.md) for status and [AUDIT.md](AUDIT.md) for acceptance gaps. AI scheduling remains outside this implementation loop. P4-01 design coverage is being audited from committed artifacts while the paired Figma bridge is unavailable.

## Completed: P3-02

Merged in [PR #27](https://github.com/Vertex-Systems-Network/series-viral-box/pull/27), squash commit `eee9954`.

**Scope:** Fixture playback/download grants now require an active asset and episode-scoped distribution rights for the requested territory and current window. Playback requires playback plus rehosting permission; download requires download permission. Expiry is bounded by the rights end and the five-minute maximum. Rights denial, inactive/removed media, failed replacement fallback, authenticated delivery, and playback/download delivery are covered.

**Verification:** 41 worker tests, 4 media-delivery tests, platform parity, API generation, adapter contract, and diff checks passed. Catalog sync and Media playback CI both passed on PR #27.

## In progress: P4-01

Static coverage audit merged in [PR #29](https://github.com/Vertex-Systems-Network/series-viral-box/pull/29). Structural schema checks claimed in draft [PR #30](https://github.com/Vertex-Systems-Network/series-viral-box/pull/30), branch `codex/p4-01-schema-audit`, from main `ca49034`.

**Scope:** Add reproducible offline checks for the checked-in AUD-07 v0.1 schema: unique IDs, supported node types, required properties, finite geometry, child bounds and frame inventory. These checks cannot evaluate visual hierarchy, actual Figma layout behavior or accessibility.

**Next:** Run the schema audit against v0.1 and record structural findings. Visual acceptance still requires the paired Figma bridge, screenshot review and responsive/accessibility checks. P0-02 remains blocked on authoritative inventory, documented limits, approved media and distribution rights.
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
