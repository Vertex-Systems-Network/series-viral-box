import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFixtureAdapter, createFixtureIncrementalAdapter } from '../apps/worker/adapter.mjs';
import { validateAdapterPage } from '../apps/worker/run-sync.mjs';

const fixture = JSON.parse(await readFile(new URL('../apps/worker/fixture.json', import.meta.url), 'utf8'));
const docs = await readFile(new URL('../docs/ADAPTERS.md', import.meta.url), 'utf8');
const checkpoint = { cursor: null, watermark: null, snapshot_id: null };
const requiredDocFields = ['fetchPage(cursor, checkpoint)', 'snapshotId', 'snapshotComplete', 'nextCursor', 'watermark', 'removedTitles', 'removedEpisodes'];
for (const field of requiredDocFields) assert.ok(docs.includes(field), `Adapter docs are missing ${field}`);

const snapshotAdapter = createFixtureAdapter(fixture, { pageSize: 1 });
const snapshotPage = await snapshotAdapter.fetchPage(null, checkpoint);
assert.equal(snapshotAdapter.source, fixture.source);
assert.deepEqual(validateAdapterPage(snapshotPage, checkpoint), {
  removedTitles: [], removedEpisodes: [], hasSnapshot: true,
});

const deltaAdapter = createFixtureIncrementalAdapter(fixture.source, {
  watermark: 'contract-check-v1',
  pages: [{ removedTitles: [{ titleId: fixture.titles[0].id, locale: fixture.titles[0].locale }] }],
});
const deltaPage = await deltaAdapter.fetchPage(null, checkpoint);
assert.deepEqual(validateAdapterPage(deltaPage, checkpoint), {
  removedTitles: [{ titleId: fixture.titles[0].id, locale: fixture.titles[0].locale }],
  removedEpisodes: [],
  hasSnapshot: false,
});
assert.equal(deltaPage.watermark, 'contract-check-v1');
console.log('Snapshot and incremental adapters match the documented worker contract.');
