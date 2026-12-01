const transientCodes = new Set(['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EAI_AGAIN', 'EPIPE']);

function networkCode(error) {
  return error?.code ?? error?.cause?.code ?? null;
}

function statusOf(error) {
  const status = error?.status ?? error?.statusCode ?? error?.response?.status;
  return Number.isInteger(status) ? status : null;
}

function retryAfterHeader(error) {
  const headers = error?.headers ?? error?.response?.headers;
  if (typeof headers?.get === 'function') return headers.get('retry-after');
  return headers?.['retry-after'] ?? headers?.['Retry-After'] ?? error?.retryAfter ?? null;
}

function retryAfterMs(error, now) {
  const value = retryAfterHeader(error);
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now()) : null;
}

export function isTransientSyncError(error) {
  const status = statusOf(error);
  return status === 429 || (status !== null && status >= 500 && status <= 599) || transientCodes.has(networkCode(error));
}

export function syncFailureCode(error) {
  const status = statusOf(error);
  if (status === 429) return 'upstream_rate_limited';
  if (status !== null && status >= 500 && status <= 599) return 'upstream_server_error';
  if (status !== null && status >= 400 && status <= 499) return 'upstream_http_' + status;
  if (transientCodes.has(networkCode(error))) return 'upstream_network_error';
  return 'sync_failed';
}

export async function fetchPageWithRetry(fetchPage, cursor, checkpoint, options = {}) {
  const {
    maxAttempts = 4,
    baseDelayMs = 100,
    maxDelayMs = 5_000,
    sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
    now = Date.now,
  } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10 ||
      !Number.isFinite(baseDelayMs) || baseDelayMs < 0 ||
      !Number.isFinite(maxDelayMs) || maxDelayMs < 0 || typeof sleep !== 'function' || typeof now !== 'function') {
    throw new Error('Invalid sync retry policy');
  }

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetchPage(cursor, checkpoint);
    } catch (error) {
      if (!isTransientSyncError(error) || attempt >= maxAttempts) throw error;
      const exponential = Math.min(baseDelayMs * (2 ** (attempt - 1)), maxDelayMs);
      const requested = retryAfterMs(error, now);
      await sleep(Math.min(requested ?? exponential, maxDelayMs));
    }
  }
}
