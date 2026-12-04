# Current project handoff

## Completed: P0-03

Merged in [PR #47](https://github.com/Vertex-Systems-Network/series-viral-box/pull/47), squash commit `aa6ed84`. Added `scripts/continuation.test.mjs` acceptance coverage for pause/resume, blocked dependency isolation, separate-process claim exclusion, and expired lease reconciliation. Added the `test:continuation` package script and Catalog sync CI step. Targeted Node 24.22 local run passed; Catalog sync CI #187 and Media playback CI #147 passed on the final PR head. No scheduler was introduced; the runner remains manually launched with an operator-reviewed manifest. The next executable track is P4-01 static work only; visual acceptance remains blocked on the unavailable Figma bridge.

Code baseline is `main` at [`f247541`](https://github.com/Vertex-Systems-Network/series-viral-box/commit/f24754120cf00afe2f9bf648b9b1a4c52336bdf8). It includes the P0-02 registry audit ([PR #43](https://github.com/Vertex-Systems-Network/series-viral-box/pull/43)), Anamana evidence review ([PR #45](https://github.com/Vertex-Systems-Network/series-viral-box/pull/45)), P4-01 static audit (#29), schema validator (#30), contrast diagnostic (#32), AUD-07 drafts through v0.5 (#34, #35, #38, #40), and P3-02 (#27), P3-01 (#26), P2-02 (#25), P2-01 (#24), and P1-02 (#23). Use [BACKLOG.md](BACKLOG.md) for status and [AUDIT.md](AUDIT.md) for acceptance gaps. AI scheduling remains outside this implementation loop. The paired Figma bridge is unavailable, so only static design-schema checks can run.

## Completed: P3-02

Merged in [PR #27](https://github.com/Vertex-Systems-Network/series-viral-box/pull/27), squash commit `eee9954`.

**Scope:** Fixture playback/download grants now require an active asset and episode-scoped distribution rights for the requested territory and current window. Playback requires playback plus rehosting permission; download requires download permission. Expiry is bounded by the rights end and the five-minute maximum. Rights denial, inactive/removed media, failed replacement fallback, authenticated delivery, and playback/download delivery are covered.

**Verification:** 41 worker tests, 4 media-delivery tests, platform parity, API generation, adapter contract, and diff checks passed. Catalog sync and Media playback CI both passed on PR #27.

## In progress: P4-01

Static coverage audit merged in [PR #29](https://github.com/Vertex-Systems-Network/series-viral-box/pull/29). Structural schema validator merged in [PR #30](https://github.com/Vertex-Systems-Network/series-viral-box/pull/30), branch `codex/p4-01-schema-audit`, from main `ca49034`. Advisory inferred contrast diagnostics merged in [PR #32](https://github.com/Vertex-Systems-Network/series-viral-box/pull/32), squash commit `92b5aba`. A separate AUD-07 v0.2 draft adds 19 static state variants, merged in [PR #34](https://github.com/Vertex-Systems-Network/series-viral-box/pull/34), squash commit `22001fb`. The v0.3 draft adds 16 more, merged in [PR #35](https://github.com/Vertex-Systems-Network/series-viral-box/pull/35), squash commit `7ceb9bd`. PR #38 merged the v0.4 draft with 320 px reflow and Arabic RTL discovery frames (squash commit `deaff90`). PR #40 merged v0.5 with a named-control geometry audit (squash commit `6f2950f`); the v0.1 export and canonical Figma file remain unchanged.

**Scope:** Audit the checked-in AUD-07 schemas and static drafts against P4-01 screen/state, responsive, localization and accessibility acceptance. The live Figma plugin bridge currently returns HTTP 404, so this pass records static coverage only; no visual review or design acceptance is claimed.

**Verification:** `node scripts/audit-design-schema.mjs docs/design/aud-07-v0.5-draft.json` reports 861 canvas nodes, 7 default screens, 5 hit-area frames, 37 variants and 0 structural errors. It checks 60 explicitly named hit-area/action/input candidates; all 60 meet the 44 × 44 px geometry minimum. Its advisory diagnostic assessed 540 inferred schema-fill contrast pairs; all met configured thresholds. These are schema-level checks only. Catalog sync CI #174 and Media playback CI #134 passed on PR #40. Rendered touch regions, RTL and visual/accessibility acceptance remain open.

**Next:** Figma comparison, rendered RTL, responsive, accessibility and device visual acceptance are deferred until functional UI development is complete. Static schema evidence is available for current implementation work. P0-02 remains blocked on authoritative inventory, documented limits, approved media and rights.

## Completed: P4-03 core

Merged in [PR #50](https://github.com/Vertex-Systems-Network/series-viral-box/pull/50), merge commit `a143c98`.

**Scope:** Added rights-gated Watch/Download actions to fixture episode details, an authenticated operations page at `/admin/catalog`, a loopback-only Next.js admin proxy for source health/resync and asset inventory, and an asset status response that omits storage bucket/prefix/checksum values.

**Verification:** PR #50 Media playback CI [#182](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/47188785917) and Catalog sync CI [#222](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/47188786452) passed, including full browser smoke for admin, playback and download.

## Completed: P4-03 sign-in follow-up

Merged in [PR #51](https://github.com/Vertex-Systems-Network/series-viral-box/pull/51), merge commit `347a6aa`. Adds an explicit `/catalog` sign-in link when unauthenticated users try Watch/Download, plus a Playwright assertion.

**Verification:** `node --test apps/web/app/admin-proxy.test.mjs`, `pnpm --filter @series-viral-box/web build`, `node scripts/fixture-watch-smoke.mjs --next --http-only`, and `git diff --check` passed locally. GitHub Actions Media playback [#183](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/47190758995) and Catalog sync CI [#223](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/47190759143) passed on code commit `a43abfc`; Media playback completed the full Chromium browser smoke. The local executor lacks a usable Chromium binary.

## Completed: P5-01

Implemented on branch `codex/p5-01-native-catalog`, PR #53. Functional UI development proceeds before Figma matching; P4-01 screenshot/RTL/responsive/accessibility and device visual signoff stay at the end. The app reuses the generated catalog client and remains separate from the existing playback fixture harness. Playback/download are tracked in P5-02.

**Acceptance:** Android and iOS JS bundle exports; accessible catalog loading, empty, error/retry, search/filter, detail and episode-list states; tests for API requests, navigation and title identity. No live provider or rights changes, production auth, or migrations.

**Implementation:** Added the standalone Expo app shell, shared catalog API integration, provider loading/error/retry states, provider filters, search, paginated results with retry on pagination failure, title details and episode lists. The previous playback fixture app remains separate.

**Verification:** `npm ci`, `npm test` (5/5), and `npm run bundle` in `apps/mobile` passed; Android and iOS bundles exported. `pnpm install --frozen-lockfile --lockfile-only` passed after adding the mobile workspace importer. Expo fixture `npm ci` and bundle passed. On the exact code head `3ed37fb`, GitHub Actions Expo fixture #12 passed for both app exports, Catalog sync #235 passed, and Media playback #195 passed (including Chromium smoke). `node scripts/generate-catalog-client.mjs --check`, Expo config (cleartext disabled by default), and `git diff --check` passed. No emulator/device visual acceptance was run; that remains deferred to the final UI pass.

**Next:** P5-01 and P5-02 functional implementations are merged. Figma comparison and rendered visual signoff remain deferred until no further functional task is ready.

P4-01 visual acceptance remains deferred until functional UI development is complete. P0-02 remains blocked on authoritative inventory, limits, approved media and rights.
## Verified checkpoints

| Area | Evidence |
| --- | --- |
| Workspace and integration | Local Postgres, Redis and private S3 round trips plus frozen pnpm install; see prior infrastructure/pnpm CI in repository history. |
| Viewer and delivery | Chromium fixture playback, progress, recovery, native signed HLS/MP4 decode and private-origin CDN path are covered by Media playback CI. |
| Expo | Android/iOS JS exports pass; real device playback/interruption/download still needs emulator or device acceptance. |
| Providers | Fixture sync only. Live candidate `reelfren/anamana` remains blocked on authoritative inventory, documented provider limits, approved media and distribution rights. |
| Catalog contract | OpenAPI 3.1, generated browser/native clients, stable filter-bound cursors and contract drift CI merged in PR #23. |

## P0-02 fixture-side audit

The registry audit command merged in [PR #43](https://github.com/Vertex-Systems-Network/series-viral-box/pull/43). It checks all registered identities against the required baseline, summarizes source origins and statuses, and surfaces repeated labels while preserving source-specific identities. The current audit baseline is 139 registered of 139 required, with no missing or unexpected identities; all 139 statuses remain `discovered`. These counts establish registry coverage only, not provider verification or live-source qualification. The separate authoritative inventory, documented rate limits, approved media and distribution-rights evidence are still absent, so P0-02 remains blocked.

## P0-02 live candidate evidence

The official [Anamana app listing](https://play.google.com/store/apps/details?id=com.dreamtech.toontoon) identifies ANAMANA PTE LTD. Its [Terms of Service](https://anamana.com/terms) prohibit automated scraping/harvesting/indexing of Anamana's Services and only grant personal, non-commercial viewing. The existing repository collector reads ReelFren, a separate third-party website. This official evidence is not authorization for ReelFren data reuse or for rehosting Anamana content. The rights gate is recorded as partial evidence; no scraping of Anamana's own Services is authorized by this plan. Inventory completeness, documented limits, approved media, and written metadata/media rights remain outstanding. No provider contact has been sent.

## External blockers

P0-02 needs authoritative inventory, documented rate limits, approved media and distribution-rights evidence. Actual Android/iOS device acceptance needs a runtime device or simulator. Fixture evidence cannot establish live rights.


## Completed: P5-02

Claimed on branch `codex/p5-02-native-playback`, stacked on merged P5-01 (`main`, PR #53, merge commit `2074ea6`). Functional UI work stays ahead of Figma. The native catalog app gains fixture-only signed-in playback and resume behavior, separate from the device fixture harness; loopback fixture sessions and P3-02 episode/territory grants remain the boundary.

**Acceptance:** Signed-out playback prompts for sign-in; only fixture episodes on loopback can get fixture grants; playback resumes and saves progress on interruption/exit; unavailable, expired-session and rights-denied states recover clearly. Preserve Android/iOS bundles and existing harness. Persistent/offline downloads remain disabled pending native offline policy.

**Implementation:** Fixture-only Watch actions, sign-in recovery, loopback-only grants, HLS controls, server-side resume, periodic progress saves, save-on-pause/background/exit, grant retry and expired-session recovery. Added client session cleanup and a regression test so a rejected native session clears the stale bearer token. Stabilized the player save callback so progress-state renders do not run the player-unmount cleanup and pause playback. Offline downloads remain disabled.

**Verification:** On code head `5dcbcc0`, `npm ci --prefix apps/mobile`, `npm test --prefix apps/mobile` (10/10), `npm run bundle --prefix apps/mobile` (Android and iOS), the frozen root pnpm lockfile check, and `git diff --check` passed. Exact-head Expo fixture CI [#23](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/47216269394), Catalog sync CI [#247](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/47216269369), and Media playback CI [#207](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/47216269898) passed, including Chromium fixture smoke. PR #54 merged to `main` as `c37f072`. No emulator/device playback or interruption test has run; JS export and fixture CI do not establish native device acceptance.

**Next:** P5-03 extends the native app with the already-supported account bookmark API, without relying on live-provider rights or offline downloads. P6-01 remains blocked until a live source and its metadata/media rights are validated. Keep Figma visual matching as the final UI pass.

## In progress: P5-03

Claimed on branch `codex/p5-03-native-bookmarks`, based on merged `main` (`6ee0e46`). Add the native viewer-library slice: signed-in users can bookmark any catalog title, remove saved titles, and browse their account-scoped My List. Reuse the loopback native fixture session and existing `/v1/native/me/bookmarks` routes; no API schema change, provider rights expansion or offline storage.

**Acceptance:** Add/list/delete requests preserve source, title ID and locale; saved state and watch progress are scoped to the authenticated account; signed-out users receive a clear sign-in path; list loading, empty, error/retry, save/remove, continue/resume and sign-out states recover cleanly. Preserve Android/iOS bundle exports.

**Implementation:** Added native viewer-library list/save/remove methods, progress-list access, complete source/title/locale identity helpers, account-scoped My List with recent progress and resume-to-episode flow, detail save/remove controls, sign-in gating, retry and empty states, session-expiry handling, and sign-out clearing. No API or offline-storage changes.

**Verification:** `npm ci --prefix apps/mobile` passed; `npm test --prefix apps/mobile` passed (14/14); `npm run bundle --prefix apps/mobile` exported Android and iOS; `git diff --check` passed. On implementation head `4d235ad`, Expo fixture [#28](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/47262197669), Catalog sync [#254](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/47262197717), and Media playback [#214](https://github.com/Vertex-Systems-Network/series-viral-box/actions/runs/47262197621) passed, including Chromium fixture smoke. Device visual acceptance has not run and remains part of the final UI pass.

**PR:** #56 is open as a draft with implementation and exact-head CI complete. Keep Figma visual matching last; the local Figma bridge currently returns HTTP 404. P6-01 remains blocked on source, inventory and rights evidence.
