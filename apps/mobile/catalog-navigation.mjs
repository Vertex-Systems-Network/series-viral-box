export const initialCatalogRoute = Object.freeze({ screen: 'catalog' });

export function titleIdentity(title) {
  if (!title || !['source', 'id', 'locale'].every(key => typeof title[key] === 'string' && title[key].trim())) {
    throw new TypeError('Expected a complete source, title, and locale identity');
  }
  return { source: title.source, id: title.id, locale: title.locale };
}

export function titleIdentityKey(identity) {
  const { source, id, locale } = titleIdentity(identity);
  return JSON.stringify([source, id, locale]);
}

export function catalogRouteReducer(state, action) {
  if (action?.type === 'open-title') {
    return { screen: 'detail', identity: titleIdentity(action.title) };
  }
  if (action?.type === 'back-to-catalog') return initialCatalogRoute;
  return state;
}
