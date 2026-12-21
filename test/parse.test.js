import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/index.js';

const SAMPLE = `# FastHTML

> FastHTML is a python library which brings together Starlette, Uvicorn, HTMX.

Important notes:

- Although parts of its API are inspired by FastAPI, it is *not* compatible

## Docs

- [FastHTML quick start](https://fastht.ml/docs/tutorials/quickstart_for_web_devs.html.md): A brief overview
- [HTMX reference](https://github.com/bigskysoftware/htmx/blob/master/www/content/reference.md)

## Optional

- [Starlette full documentation](https://gist.githubusercontent.com/x/starlette.md): A subset of the Starlette docs
`;

test('parses title, summary, details and sections', () => {
  const doc = parse(SAMPLE);
  assert.equal(doc.title, 'FastHTML');
  assert.equal(doc.titleLine, 1);
  assert.match(doc.summary, /^FastHTML is a python library/);
  assert.match(doc.details, /Important notes:/);
  assert.deepEqual(doc.sections.map((s) => s.name), ['Docs', 'Optional']);
});

test('parses link title, url and notes', () => {
  const [docs] = parse(SAMPLE).sections;
  assert.equal(docs.links.length, 2);
  assert.deepEqual(docs.links[0], {
    title: 'FastHTML quick start',
    url: 'https://fastht.ml/docs/tutorials/quickstart_for_web_devs.html.md',
    notes: 'A brief overview',
    line: 11,
  });
  assert.equal(docs.links[1].notes, null);
});

test('records malformed list items instead of throwing', () => {
  const doc = parse('# T\n\n## Docs\n\n- just text\n- [ok](https://a.b)\n');
  assert.equal(doc.sections[0].links.length, 1);
  assert.deepEqual(doc.sections[0].invalidItems, [{ text: '- just text', line: 5 }]);
});

test('handles BOM, CRLF and missing title', () => {
  const doc = parse('\uFEFF# Title\r\n\r\n> Sum\r\n');
  assert.equal(doc.title, 'Title');
  assert.equal(doc.summary, 'Sum');
  assert.equal(parse('no title here\n').title, null);
});

test('ignores headings inside fenced code blocks in details', () => {
  const doc = parse('# T\n\n```\n## not a section\n```\n\n## Real\n\n- [a](https://a.b)\n');
  assert.deepEqual(doc.sections.map((s) => s.name), ['Real']);
});

test('throws on non-string input', () => {
  assert.throws(() => parse(null), TypeError);
});
