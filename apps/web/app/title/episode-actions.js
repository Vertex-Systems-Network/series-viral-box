'use client';

import { useState } from 'react';

export default function EpisodeActions({ title, episode }) {
  const [status, setStatus] = useState('');
  const [loginRequired, setLoginRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  async function open(kind) {
    setBusy(true);
    setLoginRequired(false);
    setStatus('Checking episode availability…');
    try {
      const params = new URLSearchParams({ titleId: title.id, locale: title.locale, episodeId: episode.id, kind });
      const response = await fetch('/v1/fixture-playback?' + params, { method: 'POST', cache: 'no-store' });
      if (response.status === 401) {
        setLoginRequired(true);
        setStatus('Sign in to watch or download this episode.');
        return;
      }
      if (!response.ok) {
        setStatus(response.status === 404
          ? 'This episode is unavailable or its distribution rights do not allow this action.'
          : 'Could not prepare this episode. Please try again.');
        return;
      }
      const grant = await response.json();
      if (typeof grant.url !== 'string' || !grant.url.startsWith('/fixture-media/')) {
        setStatus('The media service returned an invalid grant.');
        return;
      }
      if (kind === 'download') {
        window.location.assign(grant.url);
      } else {
        const hash = new URLSearchParams({ grant: grant.url, titleId: title.id, locale: title.locale, episodeId: episode.id });
        window.location.assign('/fixture-watch#' + hash);
      }
    } catch {
      setStatus('Could not reach the media service. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="episode-actions">
      <button type="button" disabled={busy} onClick={() => open('playback')}>Watch</button>
      <button type="button" className="secondary-action" disabled={busy} onClick={() => open('download')}>Download</button>
      {status && <p role="status" aria-live="polite">{loginRequired
        ? <>{status} <a href="/catalog">Sign in</a></>
        : status}</p>}
    </div>
  );
}
