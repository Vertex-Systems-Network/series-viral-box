import assert from 'node:assert/strict';
import test from 'node:test';
import { bookmarkIdentity, bookmarkKey, bookmarkRecordKey } from './native-library.mjs';

test('bookmark identity preserves source, title ID and locale', () => {
  assert.deepEqual(bookmarkIdentity({ source: 'provider-a', id: 'series/one', locale: 'ar' }), {
    source: 'provider-a', id: 'series/one', locale: 'ar',
  });
  assert.equal(bookmarkKey({ source: 'provider-a', id: 'series/one', locale: 'ar' }), bookmarkRecordKey({
    source: 'provider-a', title_id: 'series/one', locale: 'ar',
  }));
});

test('bookmark keys keep provider and locale variants distinct', () => {
  assert.notEqual(bookmarkKey({ source: 'provider-a', id: 'series-1', locale: 'en' }), bookmarkKey({ source: 'provider-b', id: 'series-1', locale: 'en' }));
  assert.notEqual(bookmarkKey({ source: 'provider-a', id: 'series-1', locale: 'en' }), bookmarkKey({ source: 'provider-a', id: 'series-1', locale: 'ar' }));
});

test('bookmark identity helpers reject incomplete records', () => {
  assert.throws(() => bookmarkIdentity({ source: 'provider-a', id: '', locale: 'en' }), /complete source-specific/);
  assert.throws(() => bookmarkRecordKey({ source: 'provider-a', title_id: 'series-1' }), /complete bookmark record/);
});
