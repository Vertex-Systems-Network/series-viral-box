import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

export function createFixtureAdapter(catalog, { pageSize = 100 } = {}) {
  if (typeof catalog?.source !== 'string' || !catalog.source.trim() || !Array.isArray(catalog.titles) ||
      !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 1000) {
    throw new Error('Invalid fixture adapter configuration');
  }
  const snapshotId = createHash('sha256').update(JSON.stringify(catalog)).digest('hex');
  return {
    source: catalog.source,
    async fetchPage(cursor, checkpoint = {}) {
      if (checkpoint.snapshotId && checkpoint.snapshotId !== snapshotId) {
        throw new Error('Fixture changed during an authoritative scan');
      }
      let offset = 0;
      if (cursor !== null) {
        const match = /^([a-f0-9]{64}):([1-9][0-9]*)$/.exec(cursor);
        offset = Number(match?.[2]);
        if (match?.[1] !== snapshotId || !Number.isSafeInteger(offset) ||
            offset % pageSize !== 0 || offset >= catalog.titles.length) {
          throw new Error('Fixture cursor does not match this snapshot');
        }
      }
      const end = Math.min(offset + pageSize, catalog.titles.length);
      const complete = end === catalog.titles.length;
      return {
        titles: catalog.titles.slice(offset, end),
        nextCursor: complete ? null : snapshotId + ':' + end,
        snapshotId,
        snapshotComplete: complete,
      };
    },
  };
}

export function createFixtureIncrementalAdapter(source, { pages, baseWatermark = null, watermark } = {}) {
  if (typeof source !== 'string' || !source.trim() || !Array.isArray(pages) || !pages.length ||
      !(baseWatermark === null || (typeof baseWatermark === 'string' && baseWatermark.trim())) ||
      typeof watermark !== 'string' || !watermark.trim() || baseWatermark === watermark) {
    throw new Error('Invalid incremental fixture adapter configuration');
  }
  const digest = createHash('sha256').update(JSON.stringify({ source, pages, baseWatermark, watermark })).digest('hex');
  return {
    source,
    async fetchPage(cursor, checkpoint = {}) {
      if (checkpoint.watermark === watermark) return { titles: [], nextCursor: null, watermark };
      if ((checkpoint.watermark ?? null) !== baseWatermark) throw new Error('Incremental fixture watermark does not match');
      let offset = 0;
      if (cursor !== null) {
        const match = /^([a-f0-9]{64}):([1-9][0-9]*)$/.exec(cursor);
        offset = Number(match?.[2]);
        if (match?.[1] !== digest || !Number.isSafeInteger(offset) || offset >= pages.length) {
          throw new Error('Incremental fixture cursor does not match this change set');
        }
      }
      const page = pages[offset];
      const terminal = offset === pages.length - 1;
      return {
        titles: page.titles ?? [],
        removedTitles: page.removedTitles ?? [],
        removedEpisodes: page.removedEpisodes ?? [],
        nextCursor: terminal ? null : digest + ':' + (offset + 1),
        ...(terminal ? { watermark } : {}),
      };
    },
  };
}

export async function loadFixtureAdapter() {
  const catalog = JSON.parse(await readFile(new URL('./fixture.json', import.meta.url), 'utf8'));
  return createFixtureAdapter(catalog);
}
