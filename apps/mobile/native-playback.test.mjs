import assert from 'node:assert/strict';
import test from 'node:test';
import { episodeIdentity, playbackErrorMessage, safePlaybackPosition } from './native-playback.mjs';

test('episode playback identity retains source, title, locale and episode scope', () => {
  assert.deepEqual(episodeIdentity(
    { source: 'fixture', id: 'series-a', locale: 'ar' },
    { id: 'episode-2' },
  ), { source: 'fixture', id: 'series-a', locale: 'ar', episodeId: 'episode-2' });
});

test('episode playback refuses non-fixture or incomplete identities', () => {
  assert.throws(() => episodeIdentity({ source: 'provider-a', id: 'series-a', locale: 'en' }, { id: 'ep-1' }), /fixture title/);
  assert.throws(() => episodeIdentity({ source: 'fixture', id: 'series-a', locale: '' }, { id: 'ep-1' }), /complete episode/);
  assert.throws(() => episodeIdentity({ source: 'fixture', id: 'series-a', locale: 'en' }, null), /complete episode/);
});

test('saved playback positions are finite, integer and bounded', () => {
  assert.equal(safePlaybackPosition(-3.2), 0);
  assert.equal(safePlaybackPosition(18.9), 18);
  assert.equal(safePlaybackPosition(100_000), 86_400);
  assert.equal(safePlaybackPosition(Number.NaN), null);
  assert.equal(safePlaybackPosition(Infinity), null);
});

test('playback errors are converted to safe recovery messages', () => {
  assert.match(playbackErrorMessage({ status: 404 }), /rights are not active/);
  assert.match(playbackErrorMessage({ code: 'invalid_media_grant' }), /invalid playback grant/);
  assert.match(playbackErrorMessage({ message: 'private signed URL' }), /Check your connection/);
});
