import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stringify, fromSitemap, extractMeta, validate } from '../src/index.js';

test('stringify produces spec-compliant output', () => {
  const out = stringify({
    title: 'Acme',
    summary: 'Acme makes things.',
    details: 'More details here.',
    sections: [
      { name: 'Docs', links: [{ title: 'Intro', url: 'https://acme.dev/intro', notes: 'Start here' }] },
      { name: 'Empty', links: [] },
    ],
  });
  assert.equal(
    out,
    '# Acme\n\n> Acme makes things.\n\nMore details here.\n\n## Docs\n\n- [Intro](https://acme.dev/intro): Start here\n',
  );
  assert.equal(validate(out, { strict: true }).valid, true);
});

test('stringify escapes brackets and parens', () => {
  const out = stringify({ title: 'T', sections: [{ name: 'S', links: [{ title: 'A [b]', url: 'https://x.y/a (1)' }] }] });
  assert.match(out, /- \[A b\]\(https:\/\/x\.y\/a%20%281%29\)/);
});

test('stringify requires a title', () => {
  assert.throws(() => stringify({ title: '  ' }), TypeError);
});

test('extractMeta reads title, description and decodes entities', () => {
  const meta = extractMeta(
    '<html><head><title> Hello &amp; welcome </title><meta content="A &quot;great&quot; site" name="description"></head></html>',
  );
  assert.deepEqual(meta, { title: 'Hello & welcome', description: 'A "great" site' });
});

test('extractMeta prefers og:title and falls back to og:description', () => {
  const meta = extractMeta('<title>x</title><meta property="og:title" content="OG"><meta property="og:description" content="D">');
  assert.deepEqual(meta, { title: 'OG', description: 'D' });
});

function mockFetch(routes) {
  return async (url) => {
    const body = routes[url];
    if (body === undefined) return { ok: false, status: 404, text: async () => '' };
    return { ok: true, status: 200, text: async () => body };
  };
}

const page = (title, desc) => `<html><head><title>${title}</title><meta name="description" content="${desc}"></head></html>`;

test('fromSitemap follows sitemap indexes and groups by path', async () => {
  const fetch = mockFetch({
    'https://ex.com/sitemap.xml':
      '<sitemapindex><sitemap><loc>https://ex.com/s1.xml</loc></sitemap><sitemap><loc>https://ex.com/s2.xml</loc></sitemap></sitemapindex>',
    'https://ex.com/s1.xml':
      '<urlset><url><loc>https://ex.com/</loc></url><url><loc>https://ex.com/about</loc></url></urlset>',
    'https://ex.com/s2.xml':
      '<urlset><url><loc>https://ex.com/docs/install</loc></url><url><loc>https://ex.com/blog/hello-world</loc></url></urlset>',
    'https://ex.com/': page('Example', 'Example does examples.'),
    'https://ex.com/about': page('About us', 'Who we are'),
    'https://ex.com/docs/install': page('Install', 'How to install'),
    // blog post intentionally 404s -> title derived from the path
  });

  const out = await fromSitemap('https://ex.com/sitemap.xml', { fetch, optional: ['blog'] });
  assert.equal(
    out,
    [
      '# Example',
      '',
      '> Example does examples.',
      '',
      '## Pages',
      '',
      '- [About us](https://ex.com/about): Who we are',
      '',
      '## Docs',
      '',
      '- [Install](https://ex.com/docs/install): How to install',
      '',
      '## Optional',
      '',
      '- [Hello world](https://ex.com/blog/hello-world)',
      '',
    ].join('\n'),
  );
  assert.equal(validate(out, { strict: true }).valid, true);
});

test('fromSitemap honours limit and title override', async () => {
  const fetch = mockFetch({
    'https://ex.com/sitemap.xml':
      '<urlset><url><loc>https://ex.com/a</loc></url><url><loc>https://ex.com/b</loc></url><url><loc>https://ex.com/c</loc></url></urlset>',
  });
  const out = await fromSitemap('https://ex.com/sitemap.xml', { fetch, limit: 2, title: 'Custom' });
  assert.match(out, /^# Custom\n/);
  assert.match(out, /\/a\)/);
  assert.doesNotMatch(out, /\/c\)/);
});

test('fromSitemap rejects an empty sitemap', async () => {
  const fetch = mockFetch({ 'https://ex.com/sitemap.xml': '<urlset></urlset>' });
  await assert.rejects(fromSitemap('https://ex.com/sitemap.xml', { fetch }), /No <loc> entries/);
});
