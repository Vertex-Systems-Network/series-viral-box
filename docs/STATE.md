# Current project handoff

Baseline is `main` at [`2057d7f`](https://github.com/Vertex-Systems-Network/series-viral-box/commit/2057d7f27f082f455d217e3a25aa99208cb322a7), including merged P3-01 (#26), P2-02 (#25), P2-01 (#24), P1-02 (#23), and P2-01 rights foundation (#21). Use [BACKLOG.md](BACKLOG.md) for status and [AUDIT.md](AUDIT.md) for acceptance gaps. Figma/design and AI scheduling remain outside this implementation loop.

## In progress: P3-02

Claimed in draft [PR #27](https://github.com/Vertex-Systems-Network/series-viral-box/pull/27), branch `codex/p3-02-playback-download-grants`, from main `2057d7f`.

**Scope:** Enforce episode-specific active distribution rights for playback and download URL grants. Keep grants bounded by both five-minute maximum and rights expiry; deny unavailable titles/episodes, inactive or failed replacement assets, and missing/expired/territory-mismatched rights. Use authenticated session identity at route boundary and retain fixture-only transport.

**Verification:** Pending implementation and CI. Rights and asset version checks are contract-sensitive; review query scoping, SQL rights selection, signed URL lifetime, and replacement-failure behavior separately.

**Next:** Complete implementation and regression cases for allowed/denied permissions, territory/window expiry, removed titles, inactive assets and replacement fallback. Run full worker tests and relevant API/web/adapter checks; inspect PR CI before requesting review.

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
