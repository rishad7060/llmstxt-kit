import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validate } from '../src/index.js';

const rules = (issues) => issues.map((i) => i.rule);

test('bundled example is valid with no warnings', async () => {
  const text = await readFile(new URL('../examples/llms.txt', import.meta.url), 'utf8');
  const result = validate(text, { strict: true });
  assert.deepEqual([...result.errors, ...result.warnings], []);
  assert.equal(result.valid, true);
});

test('missing title is an error', () => {
  const r = validate('> summary\n\n## Docs\n\n- [a](https://a.b)\n');
  assert.equal(r.valid, false);
  assert.ok(rules(r.errors).includes('title-required'));
});

test('content before the title is an error', () => {
  const r = validate('hello\n# Title\n\n> s\n');
  assert.deepEqual(rules(r.errors), ['title-first']);
});

test('second H1 is an error', () => {
  const r = validate('# A\n\n> s\n\n# B\n');
  assert.deepEqual(rules(r.errors), ['single-h1']);
});

test('H3 in the preamble is an error', () => {
  const r = validate('# A\n\n> s\n\n### Notes\n');
  assert.deepEqual(rules(r.errors), ['no-preamble-headings']);
});

test('malformed list items and empty links are errors', () => {
  const r = validate('# A\n\n> s\n\n## Docs\n\n- not a link\n- [](https://a.b)\n- [x]()\n');
  assert.deepEqual(rules(r.errors), ['link-format', 'link-title-required', 'link-url-required']);
});

test('warnings: summary, relative url, duplicates, empty section, prose', () => {
  const r = validate(
    '# A\n\n## Docs\n\n- [a](/a)\n- [b](https://x.y/b)\n- [c](https://x.y/b)\nsome prose\n\n## docs\n\n## Empty\n',
  );
  assert.equal(r.valid, true);
  assert.deepEqual(rules(r.warnings), [
    'summary-recommended',
    'absolute-urls',
    'duplicate-url',
    'non-list-content',
    'duplicate-section',
    'empty-section',
    'empty-section',
  ]);
});

test('strict mode fails on warnings', () => {
  const r = validate('# A\n', { strict: true });
  assert.equal(r.valid, false);
});

test('rules can be overridden or disabled', () => {
  const off = validate('# A\n', { strict: true, rules: { 'summary-recommended': 'off' } });
  assert.equal(off.valid, true);
  const promoted = validate('# A\n', { rules: { 'summary-recommended': 'error' } });
  assert.equal(promoted.valid, false);
  assert.equal(promoted.errors[0].rule, 'summary-recommended');
});

test('issues carry line numbers', () => {
  const r = validate('# A\n\n> s\n\n## Docs\n\n- broken\n');
  assert.equal(r.errors[0].line, 7);
});
