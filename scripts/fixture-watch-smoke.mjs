import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { PGlite } from '@electric-sql/pglite';
import { createCatalogApp } from '../apps/api/catalog-app.mjs';
import { migrateCatalog } from '../apps/worker/migrate-catalog.mjs';
import { syncCatalog } from '../apps/worker/sync.mjs';
import { localFixtureStorage, publishFixtureMedia } from '../apps/worker/publish-fixture-media.mjs';
import { createLocalMedia } from '../apps/worker/local-media.mjs';

const run = promisify(execFile);
const root = await mkdtemp(join(tmpdir(), 'svb-watch-'));
const key = 'fixture-key-'.repeat(4);
const media = createLocalMedia(root, key);
const db = new PGlite();
const inbox = new Map();
const deliverMail = (email, link, purpose = 'reset') => {
  inbox.set(purpose, { email, link });
};
let app;
let web;
let server;
let adminServer;
let browser;
try {
  const input = join(root, 'input.mp4');
  await run('ffmpeg', ['-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=12',
    '-t', '3', '-c:v', 'libx264', input]);
  const { stdout } = await run(process.execPath, ['scripts/package-media.mjs', input, root]);
  const { directory } = JSON.parse(stdout);
  await migrateCatalog(db);
  await syncCatalog(db, JSON.parse(await readFile(new URL('../apps/worker/fixture.json', import.meta.url))));
  await db.query(
    `INSERT INTO episode_distribution_rights
     (source, title_id, locale, episode_id, territory, revision, playback_allowed,
      rehost_allowed, download_allowed, effective_from, effective_until, evidence_ref)
     VALUES ('fixture', 'demo-series', 'en', 'demo-1', '*', 'smoke-v1', true, true, true,
             now() - interval '1 minute', now() + interval '1 day', 'local fixture smoke grant')`,
  );
  const storage = localFixtureStorage(root);
  const prefix = await publishFixtureMedia(db, storage, directory, 'demo-series', 'en', 'demo-1') + '/';
  const grant = await media.sign({ bucket: storage.bucket, key: prefix + 'index.m3u8',
    scope: 'prefix', expiresAt: new Date(Date.now() + 60000) });
  const env = { ENABLE_FIXTURE_DEMO: '1', MEDIA_SIGNING_KEY: key, FIXTURE_MEDIA_DIR: root };
  app = await createCatalogApp(db, { env, deliver: deliverMail });
  await app.listen(0, '127.0.0.1');
  let origin = await app.getUrl();
  if (process.argv.includes('--next')) {
    process.env.CATALOG_API_URL = origin;
    const requireWeb = createRequire(new URL('../apps/web/package.json', import.meta.url));
    const next = requireWeb('next');
    web = next({ dir: fileURLToPath(new URL('../apps/web', import.meta.url)), dev: false, quiet: true });
    await web.prepare();
    server = createServer(web.getRequestHandler());
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    origin = 'http://127.0.0.1:' + server.address().port;
    process.env.VIEWER_PUBLIC_ORIGIN = origin;
    adminServer = createServer((request, response) => {
      if (request.headers.authorization !== 'Bearer admin-smoke-token') {
        response.writeHead(401, { 'Content-Type': 'application/json' }).end('{"error":"unauthorized"}');
        return;
      }
      if (request.url === '/admin/catalog/health') {
        response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ sources: [
          { source: 'fixture', status: 'succeeded', pages: 1, last_success_at: new Date().toISOString() },
        ] }));
      } else if (request.url === '/admin/catalog/assets') {
        response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ assets: [
          { source: 'fixture', titleId: 'demo-series', locale: 'en', episodeId: 'demo-1',
            titleName: 'Demo Series', episodeNumber: 1, status: 'ready', availableAt: new Date().toISOString() },
        ] }));
      } else if (request.url === '/admin/catalog/resync?source=fixture' && request.method === 'POST') {
        response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"outcome":"completed"}');
      } else {
        response.writeHead(404).end();
      }
    });
    await new Promise(resolve => adminServer.listen(0, '127.0.0.1', resolve));
    process.env.MEDIA_ADMIN_ORIGIN = 'http://127.0.0.1:' + adminServer.address().port;
    env.AUTH_PUBLIC_ORIGIN = origin;
  }
  for (const path of ['/fixture-watch', '/fixture-watch/hls.js', '/fixture-watch/player.mjs',
    '/fixture-watch/blob-playback.mjs', grant]) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200, path);
    await response.arrayBuffer();
  }
  if (process.argv.includes('--http-only')) {
    console.log('Watch page, scripts and signed playlist served over HTTP');
  } else {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN });
    const page = await browser.newPage();
    const email = 'viewer@example.test';
    const password = 'fixture-password';
    const requests = [];
    page.on('request', request => requests.push(request.url()));
    if (process.argv.includes('--next')) {
      await page.goto(origin + '/admin/catalog');
      await page.getByLabel('Media admin token').fill('admin-smoke-token');
      await page.getByRole('button', { name: 'Load status' }).click();
      await page.getByRole('row', { name: /fixture succeeded/ }).waitFor();
      await page.getByText('Demo Series', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Resync' }).click();
      await page.getByText('fixture sync completed.', { exact: true }).waitFor();
      assert.ok(requests.every(url => !url.includes('admin-smoke-token')), 'Admin token must not appear in request URLs');
      console.log('Chromium verified authenticated source status, asset status and resync through the Next admin proxy');

      await page.goto(origin + '/title?' + new URLSearchParams({ source: 'fixture', id: 'demo-series', locale: 'en' }));
      await page.getByRole('button', { name: 'Watch' }).click();
      const signIn = page.getByRole('link', { name: 'Sign in', exact: true });
      await signIn.waitFor();
      assert.equal(await signIn.getAttribute('href'), '/catalog');
      console.log('Chromium verified unauthenticated title actions link to the sign-in page');
    }
    await page.goto(origin + '/catalog');
    const selectTitle = () => page.locator('#titles button').first().click();
    const watch = () => page.getByRole('button', { name: /Watch First Cut/ }).click();
    await selectTitle();
    await watch();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Email').fill(email);
    await dialog.getByLabel('Password').fill(password);
    await dialog.getByRole('button', { name: 'Register' }).click();
    await page.waitForURL('**/fixture-watch#*');
    await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
    if (process.argv.includes('--next')) {
      await page.goto(origin + '/title?' + new URLSearchParams({ source: 'fixture', id: 'demo-series', locale: 'en' }));
      await page.getByRole('button', { name: 'Watch' }).click();
      await page.waitForURL('**/fixture-watch#*');
      await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
      await page.goto(origin + '/title?' + new URLSearchParams({ source: 'fixture', id: 'demo-series', locale: 'en' }));
      const downloadReady = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Download' }).click();
      const download = await downloadReady;
      assert.equal(download.suggestedFilename(), 'episode.mp4');
      console.log('Chromium verified the Next title page grants playback and downloads fixture media under active rights');
    }
    const saved = page.waitForResponse(response => response.url().includes('/v1/me/progress?') &&
      response.request().method() === 'PUT' && response.ok() && new URL(response.url()).searchParams.get('position') === '1');
    await page.locator('video').evaluate(video => {
      video.currentTime = 1;
      video.dispatchEvent(new Event('pause'));
    });
    await saved;

    await page.goto(origin + '/catalog');
    await selectTitle();
    await page.getByRole('button', { name: 'Save to My List' }).click();
    await page.locator('#saved-titles button').waitFor();
    await page.getByRole('button', { name: 'Remove from My List' }).click();
    await page.locator('#saved-titles button').waitFor({ state: 'detached' });
    await watch();
    await page.waitForURL('**/fixture-watch#*');
    await page.waitForFunction(() => document.querySelector('video').currentTime >= 1);
    await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
    await page.locator('video').evaluate(video => video.play());
    await page.waitForFunction(() => document.querySelector('video').currentTime > 1.25);
    assert.match(await page.locator('video').evaluate(video => video.currentSrc), /^blob:/);
    assert.ok(requests.some(url => url.endsWith('/segment-00000.ts')));
    const external = requests.map(url => new URL(url)).filter(url => url.origin !== origin);
    assert.deepEqual(external.map(url => url.protocol + '//' + url.host), [],
      'Playback should use the fixture origin for network and blob URLs');
    console.log('Chromium verified registration, My List, saved-position resume and same-origin blob playback');

    const mailLink = purpose => {
      const message = inbox.get(purpose);
      assert.equal(message?.email, email, 'Mail recipient should match the fixture viewer');
      assert.equal(new URL(message.link).origin, origin, 'Mail link should target the fixture origin');
      return message.link;
    };

    // Retain the original viewer session while another browser context resets the password.
    const recoveryPage = await browser.newPage();
    await recoveryPage.goto(origin + '/catalog');
    await recoveryPage.getByRole('button', { name: 'Log in', exact: true }).click();
    await recoveryPage.getByRole('button', { name: 'Forgot password' }).click();
    const recovery = recoveryPage.locator('#recovery');
    await recovery.getByLabel('Email').fill(email);
    await recovery.getByRole('button', { name: 'Continue' }).click();
    await recovery.getByText('If the account is eligible, a reset link will arrive by email.').waitFor();

    // Load links as external mail navigation so the catalog processes the new fragment.
    await recoveryPage.goto('about:blank');
    await recoveryPage.goto(mailLink('reset'));
    const newPassword = 'fixture-password-replaced';
    await recovery.getByLabel('New password').fill(newPassword);
    await recovery.getByRole('button', { name: 'Continue' }).click();
    const login = recoveryPage.locator('#login');
    await recoveryPage.getByText('Password updated. Log in with your new password.').waitFor();

    await page.goto(origin + '/catalog');
    await page.getByRole('button', { name: 'Log in', exact: true }).waitFor();
    const revokedSession = await page.request.get(origin + '/v1/account/session');
    assert.equal((await revokedSession.json()).user, null);

    await login.getByLabel('Email').fill(email);
    await login.getByLabel('Password').fill(newPassword);
    await login.getByRole('button', { name: 'Log in', exact: true }).click();
    await recoveryPage.getByRole('button', { name: 'Verify email', exact: true }).click();
    await recoveryPage.getByText('Check your inbox for the verification link.').waitFor();
    await recoveryPage.goto('about:blank');
    await recoveryPage.goto(mailLink('verify'));
    await recoveryPage.getByText('Email verified.', { exact: true }).waitFor();
    await recoveryPage.getByRole('button', { name: 'Log out', exact: true }).waitFor();
    await recoveryPage.getByRole('button', { name: 'Verify email', exact: true }).waitFor({ state: 'hidden' });
    const verifiedSession = await recoveryPage.request.get(origin + '/v1/account/session');
    assert.ok((await verifiedSession.json()).user?.email_verified_at);
    console.log('Chromium verified password recovery, session revocation, login and email verification');
  }
} finally {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
  if (adminServer) await new Promise(resolve => adminServer.close(resolve));
  await web?.close();
  await app?.close();
  await db.close();
  await rm(root, { recursive: true, force: true });
}
