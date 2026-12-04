import { CatalogRequestError, createCatalogClient as createGeneratedCatalogClient } from '../catalog-client/catalog-client.generated.mjs';

export { CatalogRequestError };

/**
 * @typedef {{source: string, id: string, locale: string}} TitleIdentity
 * @typedef {TitleIdentity & {episodeId: string}} EpisodeIdentity
 */

/** Use a transport that owns session handling for authenticated fixture calls. */
export function createCatalogClient(base, transport = fetch, { nativeFixture = false } = {}) {
  const origin = new URL(base);
  if (!['http:', 'https:'].includes(origin.protocol) || origin.href !== origin.origin + '/') {
    throw new TypeError('Expected a catalog API origin');
  }

  async function getJson(path, query, method = 'GET', signal) {
    const url = new URL(path, origin);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
    const response = await transport(url.href, { method, signal });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new CatalogRequestError(response.status, body?.error ?? 'http_error');
    if (!body || typeof body !== 'object') throw new CatalogRequestError(response.status, 'invalid_response');
    return body;
  }

  const viewerBase = nativeFixture ? '/v1/native' : '/v1';
  const episodeQuery = ({ source, id, locale, episodeId }) => ({ source, titleId: id, locale, episodeId });
  const titleQuery = ({ source, id, locale }) => ({ source, titleId: id, locale });
  const catalog = createGeneratedCatalogClient(origin.href, transport);

  return {
    providers: catalog.providers,
    list: catalog.list,
    /** @param {TitleIdentity} identity */
    title: catalog.title,
    bookmarks: signal => getJson(viewerBase + '/me/bookmarks', {}, 'GET', signal),
    saveBookmark: identity => getJson(viewerBase + '/me/bookmarks', titleQuery(identity), 'PUT'),
    removeBookmark: identity => getJson(viewerBase + '/me/bookmarks', titleQuery(identity), 'DELETE'),
    progressList: signal => getJson(viewerBase + '/me/progress', {}, 'GET', signal),
    /** @param {EpisodeIdentity} identity */
    progress: (identity, signal) => getJson(viewerBase + '/me/progress', episodeQuery(identity), 'GET', signal),
    /** @param {EpisodeIdentity} identity */
    setProgress: (identity, position, signal) =>
      getJson(viewerBase + '/me/progress', { ...episodeQuery(identity), position }, 'PUT', signal),
    /**
     * @param {EpisodeIdentity} identity
     * @param {'playback' | 'download'} kind
     */
    async fixtureGrant(identity, kind, signal) {
      if (identity.source !== 'fixture' || !['playback', 'download'].includes(kind)) {
        throw new TypeError('Expected a fixture episode and a valid grant kind');
      }
      const data = await getJson(viewerBase + '/fixture-playback', { ...episodeQuery(identity), kind }, 'POST', signal);
      let url;
      try {
        if (typeof data.url !== 'string') throw new TypeError();
        url = new URL(data.url, origin);
      } catch {
        throw new CatalogRequestError(200, 'invalid_media_grant');
      }
      const scope = kind === 'playback' ? 'prefix' : 'object';
      const entry = kind === 'playback' ? 'index.m3u8' : 'episode.mp4';
      if (data.kind !== kind || url.origin !== origin.origin || url.username || url.password || url.hash ||
          !url.pathname.startsWith('/fixture-media/') || url.pathname.split('/')[3] !== scope ||
          !url.pathname.endsWith('/' + entry) || !Number.isFinite(Date.parse(data.expiresAt))) {
        throw new CatalogRequestError(200, 'invalid_media_grant');
      }
      return { kind, url: url.href, expiresAt: data.expiresAt };
    },
  };
}
