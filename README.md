# Series Viral Box

Repository for a multi-provider streaming catalog and native app.

- [AI agent instructions](AGENTS.md)
- [Catalog REST contract](apps/api/openapi/catalog-v1.json)
- [Catalog adapter contract](docs/ADAPTERS.md)
- [Fixture media ingest and storage](docs/MEDIA.md)
- [Current state and handoff](docs/STATE.md)
- [Baseline audit](docs/AUDIT.md)
- [Detailed implementation plan](docs/IMPLEMENTATION-PLAN.md)
- [Architecture and data flow](docs/PLAN.md)
- [Phases and delivery backlog](docs/BACKLOG.md)
- [Source inventory](docs/SOURCES.md)
- [AI design workflow](docs/DESIGN.md)

## Run the catalog fixture

With Node.js 22.13 or later, pnpm 11.25.0, and an empty local PostgreSQL database, run:

```sh
pnpm install --frozen-lockfile
pnpm test
DATABASE_URL=postgres://USER:PASSWORD@localhost:5432/catalog pnpm run sync:fixture
```

The fixture command applies pending SQL migrations in `db/migrations` and syncs a fictional authoritative snapshot of a series and its episodes. A transaction and database advisory lock protect the migration ledger. Existing databases created by the legacy `db/catalog.sql` bootstrap are adopted in place. Keep applied migration files immutable and add new numbered SQL files for schema changes. Run it twice to verify replay. The local test suite uses embedded PostgreSQL. The Catalog sync workflow exercises the CLI against PostgreSQL 17.

The adapter contract is `{ source, fetchPage(cursor, checkpoint) }`; page fields and deletion semantics are documented in [ADAPTERS.md](docs/ADAPTERS.md). Failed runs resume from their last committed cursor and watermark. Transient 429/5xx responses use bounded retries; permanent and contract errors fail without advancing the checkpoint.

After syncing the fixture catalog, ingest a locally approved media file with `pnpm media:ingest:fixture /path/to/file.mp4 demo-series en demo-1`. The command validates, packages, verifies storage objects and atomically activates a fixture version. On failure it prints the staged package path; retry with `node apps/worker/publish-fixture-media.mjs PACKAGE_DIRECTORY demo-series en demo-1`. Details are in [MEDIA.md](docs/MEDIA.md).

The loopback media-admin service provides authenticated `GET /admin/catalog/health` and `POST /admin/catalog/resync?source=fixture` endpoints. Resync is restricted to configured adapters and records an audit event. The health view reports last success, latest run/failure and committed checkpoint details.

Adapters receive `fetchPage(cursor, { watermark })`. A provider that supports incremental changes may return an opaque watermark on its final page. The checkpoint retains the previous watermark through partial runs. Use a dedicated database connection for `runSync`. A session lock prevents concurrent workers on separate connections for the same source. On its next run, the worker marks abandoned runs failed and resumes the committed checkpoint.

Inspect source health with `SELECT * FROM catalog_source_health ORDER BY source;`. The view reports the most recent run, last successful completion and pending resume cursor for each attempted source.

## Read the local catalog

Start `node apps/worker/media-admin.mjs` with DATABASE_URL and MEDIA_ADMIN_TOKEN after initializing the schema. The catalog/viewer service provides read-only catalog endpoints. The separate loopback media-admin service provides authenticated operations endpoints:

- `GET /v1/providers` lists source keys present in the database.
- `GET /v1/titles?source=fixture&locale=en&limit=20` lists titles. Pass the returned nextCursor with the same filters to continue.
- `GET /v1/titles/demo-series?source=fixture&locale=en` returns a title and its episodes. The older `GET /v1/title?source=fixture&locale=en&id=demo-series` route remains available for fixture clients.
- `GET /admin/catalog/health` reports recent sync health, `GET /admin/catalog/assets` lists safe asset status metadata, and `POST /admin/catalog/resync?source=fixture` requests a configured source sync.

The catalog API contract is OpenAPI 3.1 at `apps/api/openapi/catalog-v1.json`. Browser and native clients are generated from its operations and schemas. After changing the contract, run `pnpm api:generate`; `pnpm api:check` verifies generated files are current. List cursors are opaque and must be sent with the same `source` and `locale` filters that produced them.

Open `/catalog` on the loopback service to browse providers, filter by locale, page through titles, and view episode lists.

For the loopback fixture demo, set `ENABLE_FIXTURE_DEMO=1` alongside `MEDIA_SIGNING_KEY` and publish the fixture media first. `/catalog` then provides Watch and Download actions for published fixture episodes. Leave the flag unset outside a local demo.


## Run the Next.js and NestJS catalog slice

After fixture sync, start the NestJS viewer API with `DATABASE_URL=... pnpm --filter @series-viral-box/api start`. It defaults to loopback port 3103. In another terminal run `pnpm --filter @series-viral-box/web dev` and open http://127.0.0.1:3000. Use `CATALOG_API_PORT` and the Next server's `CATALOG_API_URL` to select another local upstream. The web slice lists and filters titles, pages through results, shows episode metadata, and exposes rights-gated fixture Watch/Download actions on fixture titles.

Run `pnpm --filter @series-viral-box/web build` and `node --test scripts/platform-parity.test.mjs` to exercise the built web app, NestJS transport and seeded catalog. The NestJS service also exposes the existing fixture viewer at `/catalog`. It uses the same account, OAuth, library and fixture-media handlers as the loopback worker. To test viewer playback, configure `ENABLE_FIXTURE_DEMO=1`, `FIXTURE_MEDIA_DIR`, and `MEDIA_SIGNING_KEY` as in [MEDIA.md](docs/MEDIA.md), and open the catalog on the NestJS origin. The Chromium fixture smoke now exercises this transport. Admin operations remain on the separate loopback media-admin service.

For a same-origin fixture, set `VIEWER_PUBLIC_ORIGIN=http://127.0.0.1:3000` on Next.js and `AUTH_PUBLIC_ORIGIN=http://127.0.0.1:3000` on NestJS. Keep `CATALOG_API_URL` set to the private NestJS origin. Set `MEDIA_ADMIN_ORIGIN=http://127.0.0.1:3101` on Next.js to enable `/admin/catalog`; operators enter the media admin token for authenticated source health, resync, and asset status requests. Admin proxying accepts only the loopback HTTP media-admin origin and only the catalog health/assets/resync routes. The token stays in page memory and is sent only to the same-origin admin API proxy. Open `/catalog` on the Next.js origin. Next.js forwards the viewer APIs, fixture watch page and signed media while preserving origin, cookies and range semantics. Configure an HTTPS public origin and real credentials for live OAuth. After building Next.js, run `node scripts/fixture-watch-smoke.mjs --next` to verify playback, progress and account recovery through the combined transport.


## Native fixture API contract

`apps/catalog-client` provides the generated catalog browsing client used by web and native code. `apps/mobile/catalog-client.mjs` adds episode progress and separately scoped fixture media grants. The HTTP parity tests inject a session-aware transport to exercise protected calls. A native production session transport and actual device playback/download are separate milestones. Keep signed media URLs out of logs and persist viewing progress by source, title, locale and episode.


The NestJS fixture can issue a native session directly on loopback when both `ENABLE_NATIVE_FIXTURE=1` and `ENABLE_FIXTURE_DEMO=1` are set. Use `createNativeFixtureClient` in `apps/mobile/native-fixture-client.mjs`. Its token stays in memory, expires after one hour, and is revoked on logout. The server stores a domain-separated token hash so browser and native session credentials are isolated. The Next.js public viewer proxy excludes these paths.

## Native catalog app (P5-01)

The first Expo catalog app lives in `apps/mobile`, separately from the playback device fixture. From that directory run `npm ci`, `npm test`, and `npm run bundle` to export Android and iOS JavaScript bundles. It uses the shared generated catalog client and supports provider filtering, title search, source-specific title details, and episode lists. Playback and download are tracked separately under P5-02. Set `EXPO_PUBLIC_CATALOG_API_ORIGIN` to the NestJS API origin when it differs from the defaults (`http://localhost:3103` for iOS and `http://10.0.2.2:3103` for an Android emulator). Android cleartext is disabled by default; set `EXPO_DEV_ALLOW_CLEARTEXT=1` only for a local HTTP development build. Final Figma matching and visual signoff are deferred until functional UI work is complete.

P5-02 adds fixture-only native playback and resume. Start the local API with `ENABLE_NATIVE_FIXTURE=1`, `ENABLE_FIXTURE_DEMO=1`, a media signing key and published fixture media; use a registered local viewer account. On Android emulator, run `adb reverse tcp:3103 tcp:3103`; the fixture session origin defaults to `http://localhost:3103` and can be overridden with `EXPO_PUBLIC_FIXTURE_ORIGIN`. Build the local HTTP app with `EXPO_DEV_ALLOW_CLEARTEXT=1`. Only fixture episodes on the loopback fixture API can play. Progress is saved to the server; persistent/offline downloads remain disabled until the native offline policy is decided.


## Expo device fixture

This standalone harness uses its own dependency lock. From `tools/expo-fixture` run `npm ci`, then `npm run bundle` to export the Android and iOS JavaScript bundles.

1. Sync the fixture catalog and publish an HLS/MP4 fixture using [MEDIA.md](docs/MEDIA.md). Start the NestJS API on port 3103 with `ENABLE_FIXTURE_DEMO=1`, `ENABLE_NATIVE_FIXTURE=1`, the fixture storage path and its signing key. Register a local test viewer at the NestJS catalog before using the device harness.
2. On an Android emulator or USB-connected development device, run `adb reverse tcp:3103 tcp:3103`, then run `npx expo run:android` from `tools/expo-fixture`. On an iOS simulator hosted on the API machine, run `npx expo run:ios`. The default API URL is `http://localhost:3103`. Set `EXPO_PUBLIC_FIXTURE_ORIGIN` to a different loopback origin if needed. The development app expects direct loopback access and cannot connect to the API from a standalone iOS device on another host.
3. Sign in, load the HLS player, seek or play, save the position, then reload and verify the seek position. Verify the MP4 download and confirm it completes. The harness removes the temporary cache file. Sign out and check that the player closes. Also retry with media unavailable and after suspending the fixture account.

Device success requires a native build and emulator or hardware. The JavaScript export is a separate verification step. The fixture download does not enable production offline retention.

## Local dependency stack

Copy `.env.example` to `.env` and run `docker compose up -d --wait` from the repo root. Compose starts PostgreSQL, Redis and an S3-compatible local object store with loopback-only ports and persistent volumes. Load the example values into your shell with `set -a; source .env; set +a` before running `pnpm install --frozen-lockfile` and `pnpm run sync:fixture`. Keep connection URLs aligned if you change ports or credentials.

Local disk stays the default media store. For the S3 fixture path, use the AWS CLI with `FIXTURE_S3_ENDPOINT` to create the private bucket named by `FIXTURE_MEDIA_BUCKET`, then follow [MEDIA.md](docs/MEDIA.md). Unset `FIXTURE_MEDIA_BUCKET` for local disk publication. Redis is available for queue development. The current sync worker still uses PostgreSQL for checkpoints. Run `docker compose down` to stop the stack and retain fixture data.
