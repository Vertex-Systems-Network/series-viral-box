const columns = 'source, upstream_id AS id, locale, name, synopsis';
const invalidPagination = () => Response.json({ error: 'invalid_pagination' }, { status: 400 });

function oneParam(params, name, { optional = true, maxLength = 512 } = {}) {
  const values = params.getAll(name);
  if (values.length > 1 || (!optional && values.length !== 1)) throw new Error('invalid_query');
  const value = values[0] ?? null;
  if (value !== null && (!value.trim() || value !== value.trim() || value.length > maxLength)) {
    throw new Error('invalid_query');
  }
  return value;
}

function searchParam(params) {
  const values = params.getAll('q');
  if (values.length > 1) throw new Error('invalid_query');
  const value = (values[0] ?? '').trim();
  if (value.length > 200) throw new Error('invalid_query');
  return value || null;
}

function parseCursor(value, source, locale, query) {
  if (value === null) return null;
  if (!value || value.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('invalid_cursor');
  const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  if (!decoded || decoded.version !== 2 || !Array.isArray(decoded.after) || decoded.after.length !== 3 ||
      decoded.after.some(item => typeof item !== 'string' || !item || item.length > 512) ||
      decoded.filter?.source !== source || decoded.filter?.locale !== locale || decoded.filter?.query !== query ||
      Object.keys(decoded).sort().join(',') !== 'after,filter,version' ||
      !decoded.filter || Object.keys(decoded.filter).sort().join(',') !== 'locale,query,source') {
    throw new Error('invalid_cursor');
  }
  return decoded.after;
}

function encodeCursor(after, source, locale, query) {
  return Buffer.from(JSON.stringify({ version: 2, filter: { source, locale, query }, after })).toString('base64url');
}

export async function catalogResponse(db, url, method) {
  const { pathname, searchParams: params } = url;
  const titlePath = pathname.match(/^\/v1\/titles\/([^/]+)$/);
  if (!['/v1/titles', '/v1/title', '/v1/providers'].includes(pathname) && !titlePath) return null;
  if (method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
  if (pathname === '/v1/providers') {
    const { rows } = await db.query('SELECT DISTINCT source FROM catalog_title WHERE is_available ORDER BY source');
    return Response.json({ providers: rows.map(row => row.source) });
  }
  let source;
  let locale;
  let query;
  try {
    source = oneParam(params, 'source');
    locale = oneParam(params, 'locale', { maxLength: 35 });
    query = searchParam(params);
  } catch {
    return Response.json({ error: 'invalid_query' }, { status: 400 });
  }
  if (pathname === '/v1/title' || titlePath) {
    let id;
    try {
      id = titlePath ? decodeURIComponent(titlePath[1]) : oneParam(params, 'id', { optional: false });
      if (!id.trim() || id !== id.trim() || id.length > 512) throw new Error('invalid_identity');
    } catch {
      return Response.json({ error: 'invalid_identity' }, { status: 400 });
    }
    if (!source || !locale || !id) return Response.json({ error: 'invalid_identity' }, { status: 400 });
    const { rows: [title] } = await db.query(
      `SELECT ${columns}, (SELECT coalesce(json_agg(
         json_build_object('id', e.upstream_id, 'number', e.episode_number, 'name', e.name)
         ORDER BY e.episode_number, e.upstream_id), '[]'::json)
         FROM catalog_episode e WHERE e.is_available
           AND (e.source, e.title_id, e.locale) = (t.source, t.upstream_id, t.locale)
       ) AS episodes FROM catalog_title t
       WHERE t.is_available AND (source, upstream_id, locale) = ($1, $2, $3)`,
      [source, id, locale],
    );
    return title ? Response.json(title) : Response.json({ error: 'title_not_found' }, { status: 404 });
  }

  let limit;
  let cursor;
  try {
    const rawLimit = oneParam(params, 'limit');
    if (rawLimit !== null && !/^[1-9][0-9]*$/.test(rawLimit)) throw new Error();
    limit = Number(rawLimit ?? 20);
    if (!Number.isSafeInteger(limit) || limit > 100) throw new Error();
    cursor = parseCursor(oneParam(params, 'cursor'), source, locale, query);
  } catch {
    return invalidPagination();
  }

  const { rows } = await db.query(
    `SELECT ${columns} FROM catalog_title
     WHERE is_available AND ($1::text IS NULL OR source = $1) AND ($2::text IS NULL OR locale = $2)
       AND ($3::text IS NULL OR name ILIKE '%' || $3 || '%' OR synopsis ILIKE '%' || $3 || '%')
       AND ($4::text IS NULL OR (source, upstream_id, locale) > ($4, $5::text, $6::text))
     ORDER BY source, upstream_id, locale LIMIT $7`,
    [source, locale, query, ...(cursor ?? [null, null, null]), limit + 1],
  );
  const titles = rows.slice(0, limit);
  const last = titles.at(-1);
  const nextCursor = rows.length > limit
    ? encodeCursor([last.source, last.id, last.locale], source, locale, query) : null;
  return Response.json({ titles, nextCursor });
}
