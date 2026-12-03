const hasText = value => typeof value === 'string' && value.trim().length > 0;

export function episodeIdentity(title, episode) {
  if (!title || title.source !== 'fixture' || !hasText(title.id) || !hasText(title.locale) || !hasText(episode?.id)) {
    throw new TypeError('Expected a fixture title and a complete episode identity');
  }
  return { source: title.source, id: title.id, locale: title.locale, episodeId: episode.id };
}

export function safePlaybackPosition(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return null;
  return Math.floor(Math.min(86_400, Math.max(0, seconds)));
}

export function playbackErrorMessage(error) {
  if (error?.code === 'invalid_media_grant') return 'The media service returned an invalid playback grant. Try again.';
  if (error?.status === 404 || error?.code === 'unavailable' || error?.code === 'rights_denied') {
    return 'This episode is unavailable or its playback rights are not active.';
  }
  return 'Could not start playback. Check your connection and try again.';
}
