import assert from 'node:assert/strict';
import test from 'node:test';
import { episodeIdentity, playbackErrorMessage, safePlaybackPosition } from './native-playback.mjs';
import { createNativeFixtureClient } from './native-fixture-client.mjs';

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

test('native fixture client keeps authenticated traffic on loopback and clears a failed session', async () => {
  const seen = [];
  let sessionStatus = 200;
  const client = createNativeFixtureClient('http://localhost:3103', async (url, options) => {
    seen.push({ url: new URL(url).href, authorization: options.headers.get('Authorization') });
    const path = new URL(url).pathname;
    if (path.endsWith('/login')) return Response.json({ token: 'a'.repeat(64), expiresAt: new Date(Date.now() + 60_000).toISOString(), user: { id: 'u1' } });
    if (path.endsWith('/session')) return sessionStatus === 200 ? Response.json({ user: { id: 'u1' } }) : Response.json({ error: 'login_required' }, { status: 401 });
    if (path.endsWith('/me/bookmarks')) return Response.json({ items: [], saved: options.method === 'PUT' });
    if (path.endsWith('/me/progress')) return Response.json({ items: [] });
    return Response.json({ providers: [] });
  });
  await client.login('person@example.test', 'password');
  assert.deepEqual(await client.session(), { user: { id: 'u1' } });
  const bookmark = { source: 'provider-a', id: 'series-a', locale: 'ar' };
  await client.bookmarks();
  await client.progressList();
  await client.saveBookmark(bookmark);
  await client.removeBookmark(bookmark);
  const bookmarkRequests = seen.filter(({ url }) => /\/me\/(bookmarks|progress)$/.test(new URL(url).pathname));
  assert.deepEqual(bookmarkRequests.map(({ url }) => [new URL(url).pathname, new URL(url).searchParams.get('source'), new URL(url).searchParams.get('titleId'), new URL(url).searchParams.get('locale')]), [
    ['/v1/native/me/bookmarks', null, null, null],
    ['/v1/native/me/progress', null, null, null],
    ['/v1/native/me/bookmarks', 'provider-a', 'series-a', 'ar'],
    ['/v1/native/me/bookmarks', 'provider-a', 'series-a', 'ar'],
  ]);
  assert.ok(bookmarkRequests.every(({ authorization }) => authorization === 'Bearer ' + 'a'.repeat(64)));
  sessionStatus = 401;
  await assert.rejects(client.session(), error => error.status === 401);
  await client.providers();
  assert.equal(seen.find(({ url }) => new URL(url).pathname.endsWith('/providers')).authorization, null);
  assert.throws(() => createNativeFixtureClient('https://media.example'), /loopback origin/);
});
