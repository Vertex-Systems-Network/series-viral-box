import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import { publishFixtureMedia, localFixtureStorage } from '../apps/worker/publish-fixture-media.mjs';

const run = promisify(execFile);
const [input, titleId, locale, episodeId] = process.argv.slice(2);
const { DATABASE_URL, FIXTURE_MEDIA_BUCKET: bucket, FIXTURE_S3_ENDPOINT: endpoint,
  FIXTURE_MEDIA_DIR = './var/media', FIXTURE_INGEST_STAGING_DIR = './var/ingest' } = process.env;
if (!input || !titleId || !locale || !episodeId || !DATABASE_URL ||
    (bucket && !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket))) {
  throw new Error('Set DATABASE_URL and pass INPUT TITLE_ID LOCALE EPISODE_ID');
}

const stagingRoot = resolve(FIXTURE_INGEST_STAGING_DIR);
await mkdir(stagingRoot, { recursive: true });
const jobDirectory = await mkdtemp(join(stagingRoot, 'fixture-'));
const packager = new URL('./package-media.mjs', import.meta.url).pathname;
let packagedDirectory;
const client = new pg.Client({ connectionString: DATABASE_URL });
try {
  const { stdout } = await run(process.execPath, [packager, resolve(input), jobDirectory], { timeout: 600_000 });
  packagedDirectory = JSON.parse(stdout).directory;
  console.log(JSON.stringify({ package: packagedDirectory, status: 'packaged' }));
  await client.connect();
  const flags = endpoint ? ['--endpoint-url', endpoint] : [];
  const storage = bucket ? {
    bucket,
    put(key, path) {
      const mime = key.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' :
        key.endsWith('.ts') ? 'video/mp2t' : 'video/mp4';
      return run('aws', [...flags, 's3', 'cp', path, 's3://' + bucket + '/' + key,
        '--content-type', mime, '--only-show-errors'], { timeout: 300_000 });
    },
    async verify(key, expectedBytes) {
      const { stdout: size } = await run('aws', [...flags, 's3api', 'head-object', '--bucket', bucket,
        '--key', key, '--query', 'ContentLength', '--output', 'text'], { timeout: 30_000 });
      if (Number(size.trim()) !== expectedBytes) throw new Error('Stored fixture object size mismatch');
    },
  } : localFixtureStorage(FIXTURE_MEDIA_DIR);
  const prefix = await publishFixtureMedia(client, storage, packagedDirectory, titleId, locale, episodeId);
  await rm(jobDirectory, { recursive: true, force: true });
  console.log(JSON.stringify({ prefix, status: 'published' }));
} catch (error) {
  console.error(JSON.stringify({ package: packagedDirectory ?? null, status: 'retryable' }));
  throw error;
} finally {
  await client.end().catch(() => {});
}
