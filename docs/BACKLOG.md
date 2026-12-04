# Delivery backlog

This table is the source of truth for task status. GitHub issues can mirror tasks by ID. Select ready tasks in phase order subject to dependencies. Parallel work is allowed when dependencies and touched contracts are independent. Statuses: Ready, Planned, In progress, Blocked, In review, Done. Planned becomes Ready once dependencies are met. Done requires merged evidence. Phase gates are satisfied when their required tasks are Done. Splitting tasks retains the parent ID and gate.

| ID | Status | Depends on | Deliverable and acceptance evidence |
| --- | --- | --- | --- |
| P0-01 | Done | Planning PR merged | Bootstrap pnpm workspace, service shells, local Postgres/Redis/object storage, env example and CI. New checkout starts from documented commands. |
| P0-02 | Blocked | Planning PR merged | Register all supplied ReelFren and DramaFren variants with audit status. The registry audit merged in [PR #43](https://github.com/Vertex-Systems-Network/series-viral-box/pull/43) confirms the 139-identity required baseline, reports provenance/status counts and repeated labels without cross-source merging. The pilot candidate is `reelfren/anamana`; official Anamana terms prohibit automated scraping of Anamana's own services and allow personal, non-commercial viewing only. This is not an authorization for ReelFren data reuse or content rehosting. Inventory, rate limits, approved media and written rights remain unverified; fixture work proceeds independently. |
| P1-01 | Done | P0-01 | Add episode-scoped distribution rights migration and deterministic tests for provider identity, locale variants, territory and expiry. Merged in PR #21 with passing local and CI checks. |
| P1-02 | Done | P1-01 | Implement catalog REST API and generated clients. Verify cursor pagination, provider filters and contract generation. Merged in PR #23; local checks and Catalog sync, Media playback and Expo fixture CI passed. |
| P2-01 | Done | P1-01 | Build adapter interface and fixture backfill/incremental sync. Verify transaction, checkpoint recovery and deletion handling. Merged in PR #24. |
| P2-02 | Done | P2-01 | Add source health, admin resync, contract drift detection, rate-limit retries and incomplete-run protection. Merged in PR #25; 40 local tests and Catalog sync/Media playback CI passed. |
| P3-01 | Done | P2-01 | Build on verified fixture packaging command with a recoverable ingest worker and storage pipeline. Verify HLS + MP4 output, atomic publish and idempotent retries. Merged in PR #26; 41 local tests, Catalog sync CI #141 and Media playback CI #101 passed. |
| P3-02 | Done | P3-01, P1-02 | Implement playback and download grants. Verify permissions, expiration, removed titles and a failed replacement. Merged in PR #27; 41 worker tests, 4 media-delivery tests, platform parity, API and adapter checks passed; Catalog sync and Media playback CI passed. |
| P4-01 | In progress | Planning PR merged | Keep visual design and Figma acceptance as the final UI track. Existing static audit (#29), schema validator (#30), contrast diagnostic (#32), and draft variants through v0.5 (#40) are available as static evidence; Figma matching and visual signoff are explicitly deferred until functional UI work is complete. |
| P4-02 | Done | P1-02 | Complete the basic functional website UI against the shared catalog API: searchable/filterable catalog, title details and episode lists, usable empty/error states, responsive layout and keyboard navigation. Merged in PR #48 with catalog-search/browser acceptance CI. Figma visual polish is deferred. |
| P4-03 | Done | P4-02, P3-02 | Add rights-gated fixture Watch/Download actions and authenticated admin source health/resync and asset status views. Core merged in PR #50 (`a143c98`); sign-in follow-up merged in PR #51 (`347a6aa`). Media playback CI #182/#183 and Catalog sync CI #222/#223 passed; #183 includes full Chromium smoke. |
| P5-01 | Done | P1-02, P4-01 static schema checks | Implement native navigation, catalog and details in a dedicated Expo app, separate from the device fixture harness. Functional UI precedes Figma polish; verify Android/iOS bundles and accessible loading, empty, error, retry and detail states. Merged in PR #53 (`2074ea6`); exact-head Expo CI #14, Catalog #237 and Media #197 passed. |
| P5-02 | Done | P5-01, P3-02 | Add native fixture playback, sign-in gating and resume behavior. Merged in PR #54 (`c37f072`); mobile tests 10/10, Android/iOS bundles and exact-head Expo #23, Catalog #247 and Media #207 passed. Emulator/device interruption acceptance remains open; offline retention stays disabled pending policy. Figma remains last. |
| P5-03 | In progress | P5-01, P5-02, viewer library API | Draft PR #56 now includes account-scoped save/remove, My List, recent progress and resume-to-episode flow with loading, empty, error/retry, signed-out and sign-out states. Authenticated bookmark/progress request coverage added. Local tests pass 14/14 and Android/iOS exports pass. Earlier implementation head `88ce81d` passed Expo #25, Catalog #251, and Media #211; final exact-head CI for added progress/resume work is pending. No offline media retention. Device visual acceptance stays for the final UI pass. |
| P6-01 | Blocked | P2-02, P4-03, P5-02, validated live source | Run a complete live-source series pilot. Blocked until a live provider, authoritative inventory and metadata/media distribution rights are validated. Then demonstrate backfill, new episode auto-publish, source failure recovery, playback and permitted download. |
| P6-02 | Planned | P6-01 | Verify release, restore and rollback. Record operating budget, support owner and target launch coverage. |
| P7-01 | Planned | P6-02 | Roll out additional production connectors one at a time. Require per-source evidence and verify cross-source deduplication. |
| P7-02 | Planned | P0-02 | Inventory all known apps and comparable websites. Verify official publisher/site mappings, preserve cross-site provenance, and report duplicates and coverage gaps. |
| P7-03 | Planned | P7-02, P2-02 | Add recurring discovery and qualification queue. Verify a new provider listing creates one pending record, review can enable metadata-only sync, and playable/downloadable counts are reported separately. |
| P0-03 | Done | Local Node.js workspace | Manually launched continuation supervisor. Dedicated suite covers pause/resume, blocked dependency isolation, process claim exclusion and expired lease reconciliation. `pnpm test:continuation` passed on Node 22 in Catalog sync CI #186; Media playback CI #142 also passed. AI scheduling remains excluded. |

## Post-audit execution queue

Use the active task in STATE.md first. Then select the next ready, in-scope item across both tables. The phase table defines delivery gates. Fixture completion does not close a production phase. Open pull requests remain in review until merged.

| ID | Status | Dependency | Acceptance evidence |
| --- | --- | --- | --- |
| AUD-01 | Done | Local account APIs | Extend Chromium coverage to request and consume reset and verification links via a test mail transport. Verify revoked session and visible verified status. |
| AUD-02 | Done | Local media pipeline | Specify and test production playback/download entitlement, disabled viewer behavior, territory/window checks, and existing grant expiry/revocation. |
| AUD-03 | Done | Fixture schema | Introduce versioned migrations and test clean DB plus upgrade of existing catalog/account/asset records. |
| AUD-04 | Done | OAuth callback code, AUD-03 migrations | Test successful and rejected token exchange with fixtures, then implement explicit authenticated linking. Live provider test needs HTTPS and real credentials. |
| AUD-05 | Done | Registry and coverage tool | Separate discovery roots and actual provider inventories, track per-locale expected IDs and evidence, and compare catalog and media availability separately. Live completeness needs upstream exports. |
| AUD-06 | Done | Local storage and CDN settings | Add CDN delivery integration and test against a private fixture origin. Live verification needs configured CDN and bucket. |
| AUD-07 | In progress | Target architecture | Finalize design spec and move fixture UI/API toward Next.js and NestJS with contract parity. Start Expo after shared contracts are stable. Outside the current implementation loop. |
| AUD-08 | Done | Account recovery APIs, migration runner | Add durable mail delivery, signed-in profile/password/session controls, admin UI and audit events. Live delivery needs configured sender. |

Draft pull requests, integrated test evidence, and the next action are in [STATE.md](STATE.md).

AUD-07 fixture transport and Expo exports are merged through [PR #17](https://github.com/Vertex-Systems-Network/series-viral-box/pull/17). Actual device acceptance is pending. P1-01 was merged in [PR #21](https://github.com/Vertex-Systems-Network/series-viral-box/pull/21).

## Task card

ID and goal · dependencies · owner/role and PR · scope and affected contracts · acceptance checks · evidence · blocker and next action.
