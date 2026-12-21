import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/llmstxt.js', import.meta.url));
const fixture = (name) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const run = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });

test('validate exits 0 for a valid file', () => {
  const r = run('validate', fixture('valid.txt'));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /is valid llms\.txt/);
});

test('validate exits 1 and reports line numbers for an invalid file', () => {
  const r = run('validate', fixture('invalid.txt'));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /invalid\.txt:1 {2}error/);
  assert.match(r.stdout, /link-format/);
});

test('validate --json emits parseable output', () => {
  const r = run('validate', fixture('invalid.txt'), '--json');
  const json = JSON.parse(r.stdout);
  assert.equal(json.valid, false);
  assert.ok(json.errors.length > 0);
});

test('--strict turns warnings into failure', () => {
  assert.equal(run('validate', fixture('warnings.txt')).status, 0);
  assert.equal(run('validate', fixture('warnings.txt'), '--strict').status, 1);
});

test('usage errors exit 2', () => {
  assert.equal(run('frobnicate').status, 2);
  assert.equal(run('generate').status, 2);
  assert.equal(run('validate').status, 2);
});

test('--version prints the package version', () => {
  const r = run('--version');
  assert.match(r.stdout.trim(), /^\d+\.\d+\.\d+$/);
});
