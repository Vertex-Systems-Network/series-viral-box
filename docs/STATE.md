# Current project handoff

Baseline is `main` at [`8a2e5bb`](https://github.com/Vertex-Systems-Network/series-viral-box/commit/8a2e5bb6b79adc3f0c6aa068b9ae70c4344bc201), including merged P4-01 static audit (#29), P3-02 (#27), P3-01 (#26), P2-02 (#25), P2-01 (#24), and P1-02 (#23). Use [BACKLOG.md](BACKLOG.md) for status and [AUDIT.md](AUDIT.md) for acceptance gaps. AI scheduling remains outside this implementation loop. The paired Figma bridge is unavailable, so only static design-schema checks can run.

## Completed: P3-02

Merged in [PR #27](https://github.com/Vertex-Systems-Network/series-viral-box/pull/27), squash commit `eee9954`.

**Scope:** Fixture playback/download grants now require an active asset and episode-scoped distribution rights for the requested territory and current window. Playback requires playback plus rehosting permission; download requires download permission. Expiry is bounded by the rights end and the five-minute maximum. Rights denial, inactive/removed media, failed replacement fallback, authenticated delivery, and playback/download delivery are covered.

**Verification:** 41 worker tests, 4 media-delivery tests, platform parity, API generation, adapter contract, and diff checks passed. Catalog sync and Media playback CI both passed on PR #27.

## In progress: P4-01

Static coverage audit merged in [PR #29](https://github.com/Vertex-Systems-Network/series-viral-box/pull/29). Structural schema validator merged in [PR #30](https://github.com/Vertex-Systems-Network/series-viral-box/pull/30), branch `codex/p4-01-schema-audit`, from main `ca49034`. Advisory inferred contrast diagnostics merged in [PR #32](https://github.com/Vertex-Systems-Network/series-viral-box/pull/32), squash commit `92b5aba`. A separate AUD-07 v0.2 draft adds 19 static state variants in [PR #34](https://github.com/Vertex-Systems-Network/series-viral-box/pull/34); the v0.1 export and canonical Figma file remain unchanged.

**Scope:** Audit the checked-in AUD-07 v0.1 schema against P4-01 screen/state, responsive, localization and accessibility acceptance. The live Figma plugin bridge currently returns HTTP 404, so this pass records static coverage only; no visual review or design acceptance is claimed.

**Verification:** `pnpm design:audit docs/design/aud-07-v0.2-draft.json` reports 523 canvas nodes, 7 default screens, 5 hit-area frames, 19 state variants and 0 structural errors. Its advisory diagnostic assessed 326 inferred schema-fill contrast pairs; all met their configured thresholds. The background mapping is inferred from schema colors and geometry, not screenshot-verified. The v0.2 draft passed `node --check` and the local design audit; PR #34 CI is pending. This is not visual or accessibility acceptance.

**Next:** Compare the 19 static state variants in PR #34 with the canonical Figma source after CI. Fill remaining desktop title/watch and My List/account/admin states, then complete screenshot, responsive, RTL, accessibility and device checks. Reconnect the paired Figma bridge; no visual acceptance is claimed. P4-02/P5-01 remain gated on this final P4-01 design acceptance. P0-02 remains blocked on authoritative inventory, documented limits, approved media and distribution rights.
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
