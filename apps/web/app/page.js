import { readCatalog, titleLink } from './catalog-client.mjs';

export const dynamic = 'force-dynamic';

export default async function CatalogPage({ searchParams }) {
  const params = await searchParams;
  const filters = {
    source: typeof params.source === 'string' ? params.source : '',
    locale: typeof params.locale === 'string' ? params.locale : '',
    q: typeof params.q === 'string' ? params.q : '',
  };
  const [providerResult, result] = await Promise.all([
    readCatalog('providers'), readCatalog('titles', { ...filters, cursor: params.cursor }),
  ]).catch(() => [null, null]);
  const sourceOptions = providerResult?.data.providers ?? [];
  const next = result?.data.nextCursor;
  const query = new URLSearchParams(filters);
  return (
    <>
      <section className="intro">
        <p className="eyebrow">SERIES VIRAL BOX</p>
        <h1>Find your next series</h1>
        <p>Browse short series by title, provider, or language.</p>
      </section>
      <form action="/" className="catalog-filters" role="search">
        <label className="search-field">Search titles
          <input name="q" type="search" defaultValue={filters.q} maxLength={200} placeholder="Search titles and descriptions" />
        </label>
        <label>Provider
          <select name="source" defaultValue={filters.source}>
            <option value="">All providers</option>
            {sourceOptions.map(provider => <option key={provider} value={provider}>{provider}</option>)}
          </select>
        </label>
        <label>Language
          <input name="locale" defaultValue={filters.locale} maxLength={35} placeholder="All languages" />
        </label>
        <button type="submit">Search series</button>
      </form>
      {!result || result.status >= 500 ? <p className="notice" role="status">The catalog is temporarily unavailable. Please try again.</p>
        : result.status === 400 ? <p className="notice" role="status">This page link is no longer valid. <a href={'/?' + query}>Start again</a>.</p>
        : result.data.titles.length ? <ul className="titles" aria-label="Series results">
          {result.data.titles.map(title => <li key={JSON.stringify([title.source, title.id, title.locale])}>
            <a className="title-link" href={titleLink(title)}>{title.name}</a>
            <p>{title.source} <span aria-hidden="true">·</span> {title.locale}</p>
          </li>)}
        </ul> : <p className="notice" role="status">No series match these filters. Try a different search.</p>}
      {next && <nav className="pagination" aria-label="Catalog pages">
        <a href={'/?' + new URLSearchParams({ ...filters, cursor: next })}>Next page <span aria-hidden="true">→</span></a>
      </nav>}
    </>
  );
}
