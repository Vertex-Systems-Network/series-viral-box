import { notFound } from 'next/navigation';
import { readCatalog } from '../catalog-client.mjs';
import EpisodeActions from './episode-actions.js';

export const dynamic = 'force-dynamic';

export default async function TitlePage({ searchParams }) {
  const { source, id, locale } = await searchParams;
  const result = await readCatalog('title', { source, id, locale });
  if (result?.status === 404 || result?.status === 400) notFound();
  if (result?.status !== 200) return <p className="notice" role="status">This series is temporarily unavailable. Please try again.</p>;
  const title = result.data;
  return (
    <article className="series-detail">
      <a className="back-link" href={'/?' + new URLSearchParams({ source, locale })}>← Back to series</a>
      <p className="eyebrow">{source} <span aria-hidden="true">·</span> {locale}</p>
      <h1>{title.name}</h1>
      {title.synopsis && <p className="synopsis">{title.synopsis}</p>}
      <section aria-labelledby="episodes-heading">
        <h2 id="episodes-heading">Episodes <span className="count">({title.episodes.length})</span></h2>
        {title.episodes.length ? <ol className="episode-list">
          {title.episodes.map(episode => <li key={episode.id} value={episode.number}>
            <div>
              <span className="episode-number">Episode {episode.number}</span>
              <span className="episode-name">{episode.name || 'Untitled episode'}</span>
            </div>
            {source === 'fixture' && <EpisodeActions title={title} episode={episode} />}
          </li>)}
        </ol> : <p className="notice" role="status">No episode metadata is available yet.</p>}
      </section>
    </article>
  );
}
