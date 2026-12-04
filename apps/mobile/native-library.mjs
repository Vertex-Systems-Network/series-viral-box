const hasText = value => typeof value === 'string' && value.trim().length > 0;

export function bookmarkIdentity(title) {
  if (!title || !hasText(title.source) || !hasText(title.id) || !hasText(title.locale)) {
    throw new TypeError('Expected a complete source-specific title identity');
  }
  return { source: title.source, id: title.id, locale: title.locale };
}

export function bookmarkKey(identity) {
  const item = bookmarkIdentity(identity);
  return JSON.stringify([item.source, item.id, item.locale]);
}

export function bookmarkRecordKey(record) {
  if (!record || !hasText(record.source) || !hasText(record.title_id) || !hasText(record.locale)) {
    throw new TypeError('Expected a complete bookmark record');
  }
  return JSON.stringify([record.source, record.title_id, record.locale]);
}
