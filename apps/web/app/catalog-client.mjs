import { CatalogRequestError, createCatalogClient } from '../../catalog-client/catalog-client.generated.mjs';

export async function readCatalog(path, query = {}) {
  const base = process.env.CATALOG_API_URL ?? 'http://127.0.0.1:3103';
  const signal = AbortSignal.timeout(5000);
  try {
    const client = createCatalogClient(base);
    if (path === 'title' && ![query.source, query.id, query.locale].every(value => typeof value === 'string' && value.trim())) {
      return { status: 400, data: { error: 'invalid_identity' } };
    }
    const data = path === 'providers' ? await client.providers(signal)
      : path === 'titles' ? await client.list(query, signal)
        : path === 'title' ? await client.title(query, signal) : null;
    if (!data) return { status: 404, data: { error: 'not_found' } };
    return { status: 200, data };
  } catch (error) {
    return {
      status: error instanceof CatalogRequestError ? error.status : 502,
      data: { error: error.code ?? 'catalog_unavailable' },
    };
  }
}

export const titleLink = ({ source, id, locale }) =>
  '/title?' + new URLSearchParams({ source, id, locale });
