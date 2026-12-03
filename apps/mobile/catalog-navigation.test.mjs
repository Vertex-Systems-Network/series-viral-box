import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogRouteReducer, initialCatalogRoute, titleIdentity, titleIdentityKey } from './catalog-navigation.mjs';

test('native catalog navigation preserves the complete source-specific title identity', () => {
  const first = { source: 'provider-a', id: 'same-title', locale: 'en' };
  const route = catalogRouteReducer(initialCatalogRoute, { type: 'open-title', title: first });
  assert.deepEqual(route, { screen: 'detail', identity: first });
  assert.equal(titleIdentityKey(route.identity), '["provider-a","same-title","en"]');
  assert.notEqual(titleIdentityKey(route.identity), titleIdentityKey({ ...first, source: 'provider-b' }));
  assert.deepEqual(catalogRouteReducer(route, { type: 'back-to-catalog' }), initialCatalogRoute);
});

test('native catalog rejects incomplete title identities before routing', () => {
  assert.throws(() => titleIdentity({ source: 'fixture', id: '', locale: 'en' }), /complete source/);
  assert.throws(() => catalogRouteReducer(initialCatalogRoute, { type: 'open-title', title: null }), /complete source/);
});

test('unknown navigation actions preserve the current route', () => {
  const state = { screen: 'detail', identity: { source: 'fixture', id: 'one', locale: 'en' } };
  assert.equal(catalogRouteReducer(state, { type: 'unknown' }), state);
});
