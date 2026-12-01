import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer, request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { createCatalogApp } from '../apps/api/catalog-app.mjs';
import { createNativeFixtureClient } from '../apps/mobile/native-fixture-client.mjs';
import { migrateCatalog } from '../apps/worker/migrate-catalog.mjs';
import { syncCatalog } from '../apps/worker/sync.mjs';
import { localFixtureStorage, publishFixtureMedia } from '../apps/worker/publish-fixture-media.mjs';
import { fixtureDemoResponse } from '../apps/worker/fixture-demo.mjs';
import { createFixtureCdnProxy, createPrivateFixtureOrigin } from '../apps/worker/fixture-cdn.mjs';
import { createLocalMedia } from '../apps/worker/local-media.mjs';

const run = promisify(execFile);

const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const urlOf = server => 'http://127.0.0.1:' + server.address().port;
const close = server => server && new Promise(resolve => server.close(resolve));

async function verifyDelivery(useCdn, useNative = false) {
  const root = await mkdtemp(join(tmpdir(), 'svb-media-http-'));
  const signingKey = 'fixture-key-'.repeat(4);
  const media = createLocalMedia(root, signingKey);
  const token = 'private-fixture-origin-'.repeat(2);
  const privateOrigin = useCdn ? createServer(createPrivateFixtureOrigin(media, token)) : null;
  const seen = [];
  const edge = useCdn ? createServer((request, response) => {
    assert.ok(request.url.startsWith('/delivery/fixture-media/'));
    assert.equal(request.headers.cookie, undefined);
    assert.equal(request.headers.authorization, undefined);
    seen.push(request.url);
    const upstream = httpRequest(urlOf(privateOrigin) + request.url.slice('/delivery'.length), {
      method: request.method,
      headers: { ...request.headers, 'x-fixture-origin-token': token },
    }, result => {
      response.writeHead(result.statusCode, result.headers);
      result.pipe(response);
    });
    upstream.on('error', () => response.destroy());
    upstream.end();
  }) : null;
  const proxy = useCdn ? createFixtureCdnProxy('https://fixture-cdn.example.test/delivery/', (url, options)5ÓŸ-¢G§²ÚîÆ­yÜ°€ÈÀÀ¤ì(€€€€€É•ÑÕÉ¸½É¥¥¸€¬€¡…Ý…¥ÐÉ•ÍÕ±Ð¹©Í½¸ ¤¤¹ÕÉ°ì(€€€ôì(€€€½¹ÍÐÁ±…å±¥ÍÐ€ô…Ý…¥ÐÉ…¹Ð Á±…å‰…¬œ¤ì(€€€½¹ÍÐµÀÐ€ô…Ý…¥ÐÉ…¹Ð ‘½Ý¹±½…œ¤ì(€€€™½È€¡½¹ÍÐm­¥¹°ÕÉ±t½˜ml!1Lœ°Á±…å±¥ÍÑt°l5@Ðœ°µÀÑut¤ì(€€€€€ÑÉäì(€€€€€€€…Ý…¥ÐÉÕ¸ ™™µÁ•œœ°lœµ¹½ÍÑ‘¥¸œ°€œµØœ°€•ÉÉ½Èœ°€œµá•ÉÉ½Èœ°€œµ¤œ°ÕÉ°°€œµ˜œ°€¹Õ±°œ°€œ´t°(€€€€€€€€€ìÑ¥µ•½ÕÐè€ÄÔÀÀÀô¤ì(€€€€€ô…Ñ ì(€€€€€€€…ÍÍ•ÉÐ¹™…¥°¡­¥¹€¬€œ™¥áÑÕÉ”½Õ±¹½Ð‰”‘•½‘•½Ù•È!QQ@œ¤ì(€€€€€ô(€€€ô(€€€¥˜€¡±¥•¹Ð¤ì(€€€€€…ÍÍ•ÉÐ¹‘••ÁÅÕ…°¡…Ý…¥Ð±¥•¹Ð¹Í•ÑAÉ½É•ÍÌ¡¥‘•¹Ñ¥Ñä°€È¤°ìÁ½Í¥Ñ¥½¹M•½¹‘Ìè€Èô¤ì(€€€€€…ÍÍ•ÉÐ¹‘••ÁÅÕ…°¡…Ý…¥Ð±¥•¹Ð¹ÁÉ½É•ÍÌ¡¥‘•¹Ñ¥Ñä¤°ìÁ½Í¥Ñ¥½¹M•½¹‘Ìè€Èô¤ì(€€€€€…Ý…¥Ð±¥•¹Ð¹±½½ÕÐ ¤ì(€€€€€…Ý…¥Ð…ÍÍ•ÉÐ¹É•©•ÑÌ¡±¥•¹Ð¹™¥áÑÕÉ•É…¹Ð¡¥‘•¹Ñ¥Ñä°€‘½Ý¹±½…œ¤°•ÉÉ½È€ôø•ÉÉ½È¹ÍÑ…ÑÕÌ€ôôô€ÐÀÄ¤ì(€€€ô(€€€½¹ÍÐÉ•ÍÁ½¹Í”€ô…Ý…¥Ð™•Ñ ¡µÀÐ°ì¡•…‘•ÉÌèìI…¹”è€‰åÑ•ÌôÀ´ÌÄœ°½½­¥”è€™¥áÑÕÉ”õÑ•ÍÐœ°(€€€€€ÕÑ¡½É¥é…Ñ¥½¸è€	•…É•È™¥áÑÕÉ”µÑ•ÍÐœôô¤ì(€€€…ÍÍ•ÉÐ¹•ÅÕ…°¡É•ÍÁ½¹Í”¹ÍÑ…ÑÕÌ°€ÈÀØ¤ì(€€€…ÍÍ•ÉÐ¹•ÅÕ…° ¡…Ý…¥ÐÉ•ÍÁ½¹Í”¹…ÉÉ…å	Õ™™•È ¤¤¹‰åÑ•1•¹Ñ °€ÌÈ¤ì(€€€…ÍÍ•ÉÐ¹•ÅÕ…° ¡…Ý…¥Ð™•Ñ ¡¹•ÜUI0 •Á¥Í½‘”¹µÀÐœ°Á±…å±¥ÍÐ¤¤¤¹ÍÑ…ÑÕÌ°€ÐÀÌ¤ì(€€€½¹ÍÐ¡•…€ô…Ý…¥Ð™•Ñ ¡µÀÐ°ìµ•Ñ¡½è€!œô¤ì(€€€…ÍÍ•ÉÐ¹•ÅÕ…°¡¡•…¹ÍÑ…ÑÕÌ°€ÈÀÀ¤ì(€€€…ÍÍ•ÉÐ¹½¬¡¡•…¹¡•…‘•ÉÌ¹•Ð ½¹Ñ•¹Ðµ‘¥ÍÁ½Í¥Ñ¥½¸œ¤ü¹¥¹±Õ‘•Ì …ÑÑ…¡µ•¹Ðœ¤¤ì(€€€…ÍÍ•ÉÐ¹•ÅÕ…° ¡…Ý…¥Ð¡•…¹…ÉÉ…å	Õ™™•È ¤¤¹‰åÑ•1•¹Ñ °€À¤ì(€€€½¹ÍÐ‘•¹¥•€ô…Ý…¥Ð™•Ñ ¡µÀÐ°ì¡•…‘•ÉÌèìI…¹”è€‰åÑ•Ìôäääääääää´œôô¤ì(€€€…ÍÍ•ÉÐ¹•ÅÕ…°¡‘•¹¥•¹ÍÑ…ÑÕÌ°€ÐÄØ¤ì(€€€…ÍÍ•ÉÐ¹µ…Ñ ¡‘•¹¥•¹¡•…‘•ÉÌ¹•Ð ½¹Ñ•¹ÐµÉ…¹”œ¤°€½y‰åÑ•Ìp©p½q¬¼¤ì(€€€…Ý…¥Ð‘•¹¥•¹…ÉÉ…å	Õ™™•È ¤ì(€€€¥˜€¡ÕÍ•‘¸¤ì(€€€€€…ÍÍ•ÉÐ¹•ÅÕ…° ¡…Ý…¥Ð™•Ñ ¡ÕÉ±=˜¡ÁÉ¥Ù…Ñ•=É¥¥¸¤€¬¹•ÜUI0¡Á±…å±¥ÍÐ¤¹Á…Ñ¡¹…µ”¤¤¹ÍÑ…ÑÕÌ°€ÐÀÌ¤ì(€€€€€…ÍÍ•ÉÐ¹½¬¡Í••¸¹Í½µ”¡ÕÉ°€ôøÕÉ°¹•¹‘Í]¥Ñ  œ½¥¹‘•à¹´ÍÔàœ¤¤¤ì(€€€€€…ÍÍ•ÉÐ¹½¬¡Í••¸¹Í½µ”¡ÕÉ°€ôøÕÉ°¹•¹‘Í]¥Ñ  œ½Í•µ•¹Ð´ÀÀÀÀÀ¹ÑÌœ¤¤¤ì(€€€€€…ÍÍ•ÉÐ¹½¬¡Í••¸¹Í½µ”¡ÕÉ°€ôøÕÉ°¹•¹‘Í]¥Ñ  œ½•Á¥Í½‘”¹µÀÐœ¤¤¤ì(€€€€€½¹ÍÐ¥¹Ù…±¥€ô¹•ÜUI0¡µÀÐ¤ì(€€€€€¥¹Ù…±¥¹Á…Ñ¡¹…µ”€ô¥¹Ù…±¥¹Á…Ñ¡¹…µ”¹É•Á±…” ½p¼¡m„µ˜À´åuìØÑô¥p¼¼°€¡|°µ…Œ¤€ôø(€€€€€€€€œ¼œ€¬€¡µ…lÁt€ôôô€œÀœ€ü€œÄœ€è€œÀœ¤€¬µ…Œ¹Í±¥” Ä¤€¬€œ¼œ¤ì(€€€€€…ÍÍ•ÉÐ¹•ÅÕ…° ¡…Ý…¥Ð™•Ñ ¡¥¹Ù…±¥¤¤¹ÍÑ…ÑÕÌ°€ÐÀÌ¤ì(€€€ô(€ô™¥¹…±±äì(€€€…Ý…¥Ð…ÁÀü¹±½Í” ¤ì(€€€…Ý…¥Ð±½Í”¡Í•ÉÙ•È¤ì(€€€…Ý…¥Ð±½Í”¡•‘”¤ì(€€€…Ý…¥Ð±½Í”¡ÁÉ¥Ù…Ñ•=É¥¥¸¤ì(€€€…Ý…¥Ð‘ˆ¹±½Í” ¤ì(€€€…Ý…¥ÐÉ´¡É½½Ð°ìÉ•ÕÉÍ¥Ù”èÑÉÕ”°™½É”èÑÉÕ”ô¤ì(€ô)ô()Ñ•ÍÐ Í¥¹•±½…°‘•±¥Ù•ÉäÍ•ÉÙ•Ì‘•½‘…‰±”!1L…¹5@Ðœ°ìÑ¥µ•½ÕÐè€ØÀÀÀÀô°€ ¤€ôøÙ•É¥™å•±¥Ù•Éä¡™…±Í”¤¤ì)Ñ•ÍÐ Í…µ”µ½É¥¥¸8ÁÉ½áäÍ•ÉÙ•Ì!1L…¹5@Ð™É½´„ÁÉ¥Ù…Ñ”™¥áÑÕÉ”½É¥¥¸œ°ìÑ¥µ•½ÕÐè€ØÀÀÀÀô°(€€ ¤€ôøÙ•É¥™å•±¥Ù•Éä¡ÑÉÕ”¤¤ì()Ñ•ÍÐ ¹…Ñ¥Ù”Ù¥•Ý•ÈÉ…¹ÑÌÍ•ÉÙ”‘•½‘…‰±”!1L…¹5@Ð½Ù•È9•ÍÑ)Lœ°ìÑ¥µ•½ÕÐè€ØÀÀÀÀô°(€€ ¤€ôøÙ•É¥™å•±¥Ù•Éä¡™…±Í”°ÑÉÕ”¤¤ì