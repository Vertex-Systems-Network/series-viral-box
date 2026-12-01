import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchPageWithRetry, isTransientSyncError, syncFailureCode } from './retry-policy.mjs';

test('honors and bounds Retry-After for rate limits', async () => {
  const delays = [];
  let calls = 0;
  const page = await fetchPageWithRetry(async () => {
    calls += 1;
    if (calls === 1) throw Object.assign(new Error('do not persist this detail'), {
      status: 429,
      headers: new Headers({ 'Retry-After': '2' }),
    });
    return { titles: [], nextCursor: null };
  }, null, {}, { maxAttempts: 3, maxDelayMs: 250, sleep: async ms => delays.push(ms) });
  assert.deepEqual(page, { titles: [], nextCursor: null });
  assert.equal(calls, 2);
  assert.deepEqual(delays, [250]);
  assert.equal(syncFailureCode({ status: 429 }), 'upstream_rate_limited');
});

test('retries transient server/network errors with bounded exponential delays', async () => {
  const delays = [];
  let calls = 0;
  const result = await fetchPageWithRetry(async () => {
    calls += 1;
    if (calls < 3) throw Object.assign(new Error('temporary'), { statusCode: 503 });
    return 'ok';
  }, null, {}, { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 15, sleep: async ms => delays.push(ms) });
  assert.equal(result, 'ok');
  assert.deepEqual(delays, [10, 15]);
  assert.equal(isTransientSyncError({ code: 'ECONNRESET' }), true);
  assert.equal(isTransientSyncError({ cause: { code: 'EAI_AGAIN' } }), true);
  assert.equal(syncFailureCode({ cause: { code: 'ECONNRESET' } }), 'upstream_network_error');
  assert.equal(syncFailureCode({ status: 503 }), 'upstream_server_error');
});

test('does not retry permanent client or contract errors', async () => {
  let calls = 0;
  const error = Object.assign(new Error('invalid response'), { status: 400 });
  await assert.rejects(fetchPageWithRetry(async () => {
    calls += 1;
    throw error;
  }, null, {}, { sleep: async () => assert.fail('permanent errors must not sleep') }), error);
  assert.equal(calls, 1);
  assert.equal(isTransientSyncError(error), false);
  assert.equal(syncFailureCode(error), 'upstream_http_400');
  assert.equal(syncFailureCode(new Error('unsafe raw detail')), 'sync_failed');
});
