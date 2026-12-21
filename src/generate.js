/**
 * Generate llms.txt content, either from a plain object or by crawling a sitemap.
 */

/**
 * @typedef {{ title: string, url: string, notes?: string | null }} LinkInput
 * @typedef {{ name: string, links: LinkInput[] }} SectionInput
 * @typedef {{ title: string, summary?: string | null, details?: string | null, sections?: SectionInput[] }} DocumentInput
 */

/**
 * Serialize a document object into llms.txt markdown.
 * @param {DocumentInput} input
 * @returns {string}
 */
export function stringify(input) {
  if (!input || typeof input.title !== 'string' || input.title.trim() === '') {
    throw new TypeError('stringify() requires a non-empty "title"');
  }

  const out = [`# ${oneLine(input.title)}`, ''];

  if (input.summary) out.push(`> ${oneLine(input.summary)}`, '');
  if (input.details) out.push(input.details.trim(), '');

  for (const section of input.sections ?? []) {
    if (!section.links?.length) continue;
    out.push(`## ${oneLine(section.name)}`, '');
    for (const link of section.links) {
      const title = oneLine(link.title).replace(/[[\]]/g, '');
      const notes = link.notes ? `: ${oneLine(link.notes)}` : '';
      out.push(`- [${title}](${encodeUrlForMarkdown(link.url)})${notes}`);
    }
    out.push('');
  }

  return `${out.join('\n').trimEnd()}\n`;
}

/**
 * @typedef {{
 *   title?: string,
 *   summary?: string,
 *   limit?: number,
 *   concurrency?: number,
 *   optional?: string[],
 *   fetch?: typeof globalThis.fetch,
 *   userAgent?: string,
 *   onProgress?: (done: number, total: number, url: string) => void,
 * }} SitemapOptions
 */

/**
 * Build an llms.txt document by reading a sitemap.xml (sitemap indexes are
 * followed), fetching each page's <title> and meta description, and grouping
 * pages into sections by their first path segment.
 *
 * @param {string} sitemapUrl
 * @param {SitemapOptions} [options]
 * @returns {Promise<string>}
 */
export async function fromSitemap(sitemapUrl, options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') throw new Error('No fetch implementation available (Node.js 18+ required).');
  const limit = options.limit ?? 200;
  const concurrency = Math.max(1, options.concurrency ?? 6);
  const optional = new Set((options.optional ?? []).map((s) => s.toLowerCase()));
  const headers = { 'user-agent': options.userAgent ?? 'llmstxt-kit (+https://github.com/rishad7060/llmstxt-kit)' };

  const getText = async (url) => {
    const res = await fetchImpl(url, { headers, redirect: 'follow' });
    if (!res.ok) throw new Error(`GET ${url} failed with HTTP ${res.status}`);
    return res.text();
  };

  const urls = await collectSitemapUrls(sitemapUrl, getText, limit);
  if (urls.length === 0) throw new Error(`No <loc> entries found in ${sitemapUrl}`);

  const origin = new URL(urls[0]).origin;
  /** @type {{ url: string, title: string, description: string | null }[]} */
  const pages = new Array(urls.length);
  let done = 0;
  let next = 0;

  const worker = async () => {
    while (next < urls.length) {
      const idx = next++;
      const url = urls[idx];
      let meta = { title: null, description: null };
      try {
        meta = extractMeta(await getText(url));
      } catch {
        // Unreachable pages are still listed, titled from their path.
      }
      pages[idx] = { url, title: meta.title ?? titleFromPath(url), description: meta.description };
      options.onProgress?.(++done, urls.length, url);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, worker));

  const home = pages.find((p) => new URL(p.url).pathname.replace(/\/+$/, '') === '');
  let homeMeta = home ? { title: home.title, description: home.description } : null;
  if (!homeMeta && (options.title === undefined || options.summary === undefined)) {
    try {
      homeMeta = extractMeta(await getText(`${origin}/`));
    } catch {
      homeMeta = null;
    }
  }
  const title = options.title ?? homeMeta?.title ?? new URL(origin).hostname;
  const summary = options.summary ?? homeMeta?.description ?? null;

  /** @type {Map<string, LinkInput[]>} */
  const groups = new Map();
  for (const page of pages) {
    if (page === home) continue;
    const seg = new URL(page.url).pathname.split('/').filter(Boolean)[0] ?? '';
    const name = seg ? humanize(seg) : 'Pages';
    const isLeaf = new URL(page.url).pathname.split('/').filter(Boolean).length <= 1;
    const key = isLeaf ? 'Pages' : name;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ title: page.title, url: page.url, notes: page.description });
  }

  const sections = [...groups.entries()]
    .sort(([a], [b]) => (a === 'Pages' ? -1 : b === 'Pages' ? 1 : a.localeCompare(b)))
    .map(([name, links]) => ({ name, links }));

  const required = sections.filter((s) => !optional.has(s.name.toLowerCase()));
  const optionalLinks = sections.filter((s) => optional.has(s.name.toLowerCase())).flatMap((s) => s.links);
  if (optionalLinks.length) required.push({ name: 'Optional', links: optionalLinks });

  return stringify({ title, summary, sections: required });
}

/**
 * @param {string} url
 * @param {(url: string) => Promise<string>} getText
 * @param {number} limit
 */
async function collectSitemapUrls(url, getText, limit, seen = new Set(), depth = 0) {
  if (seen.has(url) || depth > 3) return [];
  seen.add(url);
  const xml = await getText(url);
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decodeXml(m[1]));

  if (/<sitemapindex[\s>]/i.test(xml)) {
    const result = [];
    for (const child of locs) {
      if (result.length >= limit) break;
      result.push(...(await collectSitemapUrls(child, getText, limit - result.length, seen, depth + 1)));
    }
    return result.slice(0, limit);
  }
  return [...new Set(locs)].slice(0, limit);
}

/**
 * Extract <title> and meta description (or og: equivalents) from HTML.
 * @param {string} html
 * @returns {{ title: string | null, description: string | null }}
 */
export function extractMeta(html) {
  const head = html.slice(0, 200_000);
  const metaContent = (attr, value) => {
    for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
      const a = new RegExp(`\\b${attr}\\s*=\\s*["']${value}["']`, 'i');
      if (!a.test(tag)) continue;
      const c = /\bcontent\s*=\s*(["'])([\s\S]*?)\1/i.exec(tag);
      if (c) return clean(c[2]);
    }
    return null;
  };
  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head);
  const title = metaContent('property', 'og:title') ?? (titleTag ? clean(titleTag[1]) : null);
  const description = metaContent('name', 'description') ?? metaContent('property', 'og:description');
  return { title: title || null, description: description || null };
}

function clean(s) {
  return decodeXml(s).replace(/\s+/g, ' ').trim();
}

function decodeXml(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function titleFromPath(url) {
  const seg = new URL(url).pathname.split('/').filter(Boolean).pop();
  return seg ? humanize(seg.replace(/\.[a-z0-9]+$/i, '')) : new URL(url).hostname;
}

function humanize(s) {
  const words = decodeURIComponent(s).replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function oneLine(s) {
  return String(s).replace(/\s+/g, ' ').trim();
}

function encodeUrlForMarkdown(url) {
  return String(url).replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
}
