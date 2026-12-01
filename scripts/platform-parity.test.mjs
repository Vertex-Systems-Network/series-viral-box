import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import test from 'node:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { createRequire } from 'node:module';
import { createCatalogApp } from '../apps/api/catalog-app.mjs';
import { migrateCatalog } from '../apps/worker/migrate-catalog.mjs';
import { catalogResponse } from '../apps/worker/catalog-api.mjs';
import { syncCatalog } from '../apps/worker/sync.mjs';

const requireWeb = createRequire(new URL('../apps/web/package.json', import.meta.url));
const next = requireWeb('next');

test('Nest preserves fixture API responses and Next renders the catalog journey', { timeout: 60000 }, async () => {
  const db = new PGlite();
  const root = await mkdtemp(join(tmpdir(), 'svb-next-media-'));
  let api;
  let web;
  let server;
  try {
    await migrateCatalog(db);
    const fixture = JSON.parse(await readFile(new URL('../apps/worker/fixture.json', import.meta.url), 'utf8'));
    await syncCatalog(db, fixture);
    await syncCatalog(db, { ...fixture, titles: fixture.titles.map(title => ({ ...title, id: 'second', name: 'Second Series' })) });

    const env = { ENABLE_FIXTURE_DEMO: '1', MEDIA_SIGNING_KEY: 'fixture-signing-key-'.repeat(3), FIXTURE_MEDIA_DIR: root };
    api = await createCatalogApp(db, { env });
    await api.listen(0, '127.0.0.1');
    const origin = await api.getUrl();
    const first = await (await fetch(origin + '/v1/titles?limit=1')).json();
    assert.ok(first.nextCursor);
    const title = '/v1/titles/demo-series?source=fixture&locale=en';
    const cases = [
      ['GET', '/v1/providers'], ['GET', '/v1/titles?source=fixture&locale=en&limit=1'],
      ['GET', '/v1/titles?limit=1&cursor=' + first.nextCursor], ['GET', '/v1/titles?cursor=invalid'],
      ['GET', title], ['GET', '/v1/title?id=demo-series'],
      ['GET', '/v1/title?source=fixture&locale=en&id=missing'], ['POST', '/9âÚ$z{-®éÜj×\‹™^[\K\İ	ÊJKœİ]\ËÊNÂˆÛÛœİ™YÚ\İ\™YH]ØZ]Üİ
	ËİŒKØXØÛİ[Ü™YÚ\İ\‰ËÚ]JNÂˆ\ÜÙ\™\]X[
™YÚ\İ\™Yœİ]\ËŒ
NÂˆÛÛœİÛÛÚÚYHH™YÚ\İ\™YšXY\œË™Ù]
	ÜÙ]XÛÛÚÚYIÊKœÜ]
	ÎÉÊVÌNÂˆÛÛœİÙ\ÜÚ[ÛˆH]ØZ]™]Ú
Ú]H
È	ËİŒKØXØÛİ[ÜÙ\ÜÚ[Û‰ËÈXY\œÎˆÈÛÛÚÚYNˆÛÛÚÚYHHJNÂˆ\ÜÙ\™\]X[

]ØZ]Ù\ÜÚ[Û‹šœÛÛŠ
JK\Ù\‹™[XZ[™YÚ\İ˜][Û‹™[XZ[
NÂ‚ˆÛÛœİÚXÚÜİ[HH	ØIËœ™\X]

NÂˆÛÛœİ™Yš^H	Ùš^\™\ËÉÈ
ÈÚXÚÜİ[H
È	ËÌLMNLIÎÂˆ]ØZ]ZÙ\Š›Ú[Š›Ûİ™Yš^
KÈ™Xİ\œÚ]™NˆYHJNÂˆ]ØZ]Üš]Qš[J›Ú[Š›Ûİ™Yš^	Ù\\ÛÙK›\	ÊK	Ùš^\™KX]\ÉÊNÂˆ]ØZ]‹œ]Y\JS”ÑT•S•Èš^\™WÛYYXWØ\ÜÙ]ˆ
Ûİ\˜ÙK]WÚYØØ[K\\ÛÙWÚYÚXÚÜİ[KİÜ˜YÙWØXÚÙ]İÜ˜YÙWÜ™Yš^]˜Z[X›WØ]\×ØXİ]™JBˆSQTÈ
	Ùš^\™IË	Ù[[Ë\Ù\šY\ÉË	Ù[‰Ë	Ù[[ËLIË	K	‹	Ë›İÊ
KYJXØÚXÚÜİ[K	ÛØØ[‰È
È›Ûİ™Yš^JNÂˆ]ØZ]‹œ]Y\JS”ÑT•S•È\\ÛÙWÙ\İšX][Û—ÜšYÚÂˆ
Ûİ\˜ÙK]WÚYØØ[K\\ÛÙWÚY\œš]ÜK™]š\Ú[Û‹^X˜XÚ×Ø[İÙYˆ™ZÜİØ[İÙYİÛ›ØYØ[İÙYY™™Xİ]™WÙœ›ÛKY™™Xİ]™Wİ[[]šY[˜ÙWÜ™YŠBˆSQTÈ
	Ùš^\™IË	Ù[[Ë\Ù\šY\ÉË	Ù[‰Ë	Ù[[ËLIË	ÔÉË	ÜšYÚË]ŒIË˜[ÙKˆ˜[ÙKYK›İÊ
HH[\˜[	ÌH^IË›İÊ
H
È[\˜[	ÌH^IË	Ü]›Ü›K\\š]K]\İ	ÊX
NÂˆÛÛœİ[İÙYH]ØZ]Üİ
	ËİŒKÙš^\™K\^X˜XÚÏİ]RYY[[Ë\Ù\šY\É›ØØ[OY[‰™\\ÛÙRYY[[ËLIšÚ[™YİÛ›ØY	ËÚ]KÛÛÚÚYJNÂˆ\ÜÙ\™\]X[
[İÙYœİ]\ËŒ
NÂˆÛÛœİÜ˜[H]ØZ][İÙYšœÛÛŠ
NÂˆÛÛœİYYXHH]ØZ]™]Ú
Ú]H
ÈÜ˜[\›ÈXY\œÎˆÈ˜[™ÙNˆ	Ø]\ÏLM‰ÈHJNÂˆ\ÜÙ\™\]X[
YYXKœİ]\ËŒŠNÂˆ\ÜÙ\™\]X[
YYXKšXY\œË™Ù]
	ØÛÛ[\˜[™ÙIÊK	Ø]\ÈM‹ÌLÉÊNÂˆ\ÜÙ\™\]X[
]ØZ]YYXK^

K	Ùš^\™IÊNÂˆÛÛœİXYH]ØZ]™]Ú
Ú]H
ÈÜ˜[\›ÈY]Ùˆ	ÒPQ	ÈJNÂˆ\ÜÙ\™\]X[
XYœİ]\ËŒ
NÂˆ\ÜÙ\™\]X[

]ØZ]XY˜\œ˜^PY™™\Š
JK˜]S[™İ
NÂ‚ˆHš[˜[HÂˆ[]H›ØÙ\ÜË™[‹ĞUSÑ×ĞTWÕT“Âˆ[]H›ØÙ\ÜË™[‹•’QUÑT—ÔP“P×ÓÔ’QÒSÂˆYˆ
Ù\™\ŠH]ØZ]™]È›ÛZ\ÙJ™\ÛÛ™HOˆÙ\™\‹˜ÛÜÙJ™\ÛÛ™JJNÂˆ]ØZ]ÙXË˜ÛÜÙJ
NÂˆ]ØZ]\OË˜ÛÜÙJ
NÂˆ]ØZ]‹˜ÛÜÙJ
NÂˆ]ØZ]›J›ÛİÈ™Xİ\œÚ]™NˆYK›Ü˜ÙNˆYHJNÂˆBŸJNÂ