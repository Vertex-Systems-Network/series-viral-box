import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const runner = fileURLToPath(new URL('./continuation.mjs', import.meta.url));
const task = (id, code, args = [], dependsOn = []) => ({
  id, command: process.execPath, args: ['-e', code, ...args], dependsOn,
});

function sandbox(tasks) {
  const dir = mkdtempSync(join(tmpdir(), 'svb-runner-'));
  const plan = join(dir, 'plan.json');
  const state = join(dir, 'state.sqlite');
  writeFileSync(plan, JSON.stringify({ tasks }));
  const run = (mode, expectedCode = 0) => {
    const result = spawnSync(process.execPath, [runner, plan, state, mode], { encoding: 'utf8' });
    assert.equal(result.status, expectedCode, result.stderr);
    return result.stdout;
  };
  return { dir, run };
}

test('independent executions resume and skip blocked dependencies', () => {
  const box = sandbox([
    task('first', 'process.exit(0)'),
    task('second', 'process.exit(0)', [], ['first']),
    task('broken', 'process.exit(1)'),
    task('dependent', 'process.exit(0)', [], ['broken']),
    task('independent', 'process.exit(0)'),
  ]);
  try {
    assert.match(box.run('once'), /first/);
    box.run('pause');
    assert.equal(box.run('once', 3), '');
    box.run('resume');
    assert.match(box.run('once'), /second/);
    assert.match(box.run('supervise'), /independent/);
    assert.deepEqual(JSON.parse(box.run('status')).tasks.map(row => [row.id, row.status]), [
      ['first', 'done'], ['second', 'done'], ['broken', 'blocked'], ['independent', 'done'],
    ]);
  } finally {
    rmSync(box.dir, { recursive: true, force: true });
  }
});

test('separate runner processes cannot claim concurrent tasks', () => {
  const box = sandbox([
    task('slow', 'setTimeout(() => process.exit(0), 900)'),
    task('next', 'process.exit(0)'),
  ]);
  try {
    const first = spawnSync(process.execPath, [runner, box.dir + '/plan.json', box.dir + '/state.sqlite', 'once'], {
      encoding: 'utf8', timeout: 10000,
    });
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /slow/);
    assert.doesNotMatch(first.stdout, /next/);
    assert.match(box.run('once'), /next/);
  } finally {
    rmSync(box.dir, { recursive: true, force: true });
  }
});

test('expired task leases block retry until reconciliation', () => {
  const box = sandbox([task('interrupted', 'process.exit(0)')]);
  try {
    box.run('status');
    const setup = spawnSync(process.execPath, ['-e', `
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(process.argv[1]);
      db.prepare("INSERT INTO task VALUES (?, 'running', 1, 'stale-token', ?, NULL)").run('interrupted', Date.now() - 1);
      db.close();
    `, box.dir + '/state.sqlite'], { encoding: 'utf8' });
    assert.equal(setup.status, 0, setup.stderr);
    assert.equal(box.run('once', 3), '');
    const status = JSON.parse(box.run('status'));
    assert.deepEqual(status.tasks.map(row => [row.id, row.status, row.outcome]), [
      ['interrupted', 'blocked', 'Lease expired; reconcile before retry'],
    ]);
  } finally {
    rmSync(box.dir, { recursive: true, force: true });
  }
});
