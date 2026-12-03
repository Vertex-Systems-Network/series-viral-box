'use client';

import { useState } from 'react';

async function adminFetch(path, token, method = 'GET') {
  const response = await fetch(path, { method, headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? 'request_failed');
  return data;
}

export default function AdminCatalogPanel() {
  const [token, setToken] = useState('');
  const [sources, setSources] = useState([]);
  const [assets, setAssets] = useState([]);
  const [status, setStatus] = useState('Enter the media admin token and load the operations data.');
  const [busy, setBusy] = useState(false);

  async function refresh() {
    if (!token.trim()) {
      setStatus('Enter the media admin token.');
      return;
    }
    setBusy(true);
    setStatus('Loading source and asset status…');
    try {
      const [health, media] = await Promise.all([
        adminFetch('/api/admin/catalog/health', token),
        adminFetch('/api/admin/catalog/assets', token),
      ]);
      setSources(health.sources ?? []);
      setAssets(media.assets ?? []);
      setStatus('Operations data updated.');
    } catch (error) {
      setStatus(error.message === 'unauthorized'
        ? 'Access denied. Check the media admin token.'
        : 'Could not load operations data. Check the token and local media admin service.');
      setSources([]);
      setAssets([]);
    } finally {
      setBusy(false);
    }
  }

  async function resync(source) {
    if (busy) return;
    setBusy(true);
    setStatus(`Resyncing ${source}…`);
    try {
      await adminFetch('/api/admin/catalog/resync?' + new URLSearchParams({ source }), token, 'POST');
      setStatus(`${source} sync completed.`);
      await refresh();
    } catch {
      setStatus(`Could not resync ${source}. The sync may already be running or the source may be unavailable.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="admin-token-form" onSubmit={event => { event.preventDefault(); void refresh(); }}>
        <label>Media admin token
          <input type="password" value={token} onChange={event => setToken(event.target.value)} autoComplete="off" maxLength={1024} />
        </label>
        <button type="submit" disabled={busy}>Load status</button>
      </form>
      <p role="status" aria-live="polite" className="notice">{status}</p>
      <section aria-labelledby="sources-heading">
        <h2 id="sources-heading">Sources</h2>
        {sources.length ? <div className="admin-table-wrap"><table>
          <thead><tr><th scope="col">Source</th><th scope="col">Last run</th><th scope="col">Pages</th><th scope="col">Last success</th><th scope="col">Action</th></tr></thead>
          <tbody>{sources.map(source => <tr key={source.source}>
            <th scope="row">{source.source}</th>
            <td>{source.status ?? 'No runs'}</td>
            <td>{source.pages ?? '—'}</td>
            <td>{source.last_success_at ? new Date(source.last_success_at).toLocaleString() : 'Never'}</td>
            <td><button type="button" className="secondary-action" disabled={busy} onClick={() => void resync(source.source)}>Resync</button></td>
          </tr>)}</tbody>
        </table></div> : <p className="notice">No source status is loaded.</p>}
      </section>
      <section aria-labelledby="assets-heading">
        <h2 id="assets-heading">Fixture media assets</h2>
        {assets.length ? <div className="admin-table-wrap"><table>
          <thead><tr><th scope="col">Series</th><th scope="col">Episode</th><th scope="col">Language</th><th scope="col">Status</th><th scope="col">Available since</th></tr></thead>
          <tbody>{assets.map(asset => <tr key={`${asset.source}/${asset.titleId}/${asset.locale}/${asset.episodeId}`}>
            <th scope="row">{asset.titleName ?? asset.titleId}</th>
            <td>{asset.episodeNumber ? `Episode ${asset.episodeNumber}` : asset.episodeId}</td>
            <td>{asset.locale}</td>
            <td>{asset.status}</td>
            <td>{asset.availableAt ? new Date(asset.availableAt).toLocaleString() : 'Not available'}</td>
          </tr>)}</tbody>
        </table></div> : <p className="notice">No fixture media assets are loaded.</p>}
      </section>
    </>
  );
}
