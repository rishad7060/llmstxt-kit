import { parse } from './parse.js';

/**
 * @typedef {'error' | 'warning'} Severity
 * @typedef {{ severity: Severity, rule: string, message: string, line: number | null }} Issue
 * @typedef {{ valid: boolean, errors: Issue[], warnings: Issue[], document: import('./parse.js').LlmsTxt }} ValidationResult
 */

/** Rule ids and their default severity. Documented in README. */
export const RULES = Object.freeze({
  'title-required': 'error',
  'title-first': 'error',
  'single-h1': 'error',
  'no-preamble-headings': 'error',
  'link-format': 'error',
  'link-url-required': 'error',
  'link-title-required': 'error',
  'summary-recommended': 'warning',
  'absolute-urls': 'warning',
  'empty-section': 'warning',
  'duplicate-section': 'warning',
  'duplicate-url': 'warning',
  'non-list-content': 'warning',
  'nested-headings': 'warning',
});

/**
 * Validate llms.txt source text against the llmstxt.org specification.
 *
 * @param {string} text
 * @param {{ strict?: boolean, rules?: Partial<Record<keyof typeof RULES, Severity | 'off'>> }} [options]
 *   strict: treat warnings as errors when computing `valid`.
 *   rules: override severity per rule, or disable with 'off'.
 * @returns {ValidationResult}
 */
export function validate(text, options = {}) {
  const doc = parse(text);
  /** @type {Issue[]} */
  const issues = [];
  const overrides = options.rules ?? {};

  /** @param {keyof typeof RULES} rule @param {string} message @param {number | null} line */
  const report = (rule, message, line) => {
    const severity = overrides[rule] ?? RULES[rule];
    if (severity === 'off') return;
    issues.push({ severity, rule, message, line });
  };

  if (doc.title === null) {
    report('title-required', 'File must begin with an H1 title, e.g. "# My Project".', 1);
  } else if (doc.title === '') {
    report('title-required', 'H1 title is empty.', doc.titleLine);
  }

  if (doc.leadingContent.length > 0 && doc.title !== null) {
    const first = doc.leadingContent[0];
    report('title-first', 'The H1 title must be the first content in the file.', first.line);
  }

  for (const h of doc.headings) {
    if (h.level === 1 && h.line !== doc.titleLine) {
      report('single-h1', `Only one H1 is allowed; found another: "# ${h.text}".`, h.line);
    }
  }

  for (const h of doc.preambleHeadings) {
    if (h.level === 1) continue;
    report(
      'no-preamble-headings',
      `Headings other than H1/H2 are not allowed before the first "##" section ("${'#'.repeat(h.level)} ${h.text}").`,
      h.line,
    );
  }

  if (doc.title !== null && doc.summary === null) {
    report('summary-recommended', 'Add a "> summary" blockquote after the title describing the project.', doc.titleLine);
  }

  const seenSections = new Map();
  /** @type {Map<string, number>} */
  const seenUrls = new Map();

  for (const section of doc.sections) {
    const key = section.name.toLowerCase();
    if (seenSections.has(key)) {
      report('duplicate-section', `Section "${section.name}" is duplicated (first at line ${seenSections.get(key)}).`, section.line);
    } else {
      seenSections.set(key, section.line);
    }

    if (section.links.length === 0 && section.invalidItems.length === 0) {
      report('empty-section', `Section "${section.name}" has no links.`, section.line);
    }

    for (const item of section.invalidItems) {
      report('link-format', `List item is not a markdown link "- [title](url): notes": ${item.text}`, item.line);
    }

    for (const other of section.otherLines) {
      if (/^#{3,6}\s/.test(other.text)) {
        report('nested-headings', `Sub-headings inside sections are not part of the spec: ${other.text}`, other.line);
      } else {
        report('non-list-content', `Sections should contain only a list of links; found: ${truncate(other.text)}`, other.line);
      }
    }

    for (const link of section.links) {
      if (link.title === '') report('link-title-required', 'Link has an empty title.', link.line);
      if (link.url === '') {
        report('link-url-required', `Link "${link.title}" has an empty URL.`, link.line);
        continue;
      }
      if (!isAbsoluteUrl(link.url)) {
        report('absolute-urls', `Use an absolute URL for "${link.title}" (got "${link.url}").`, link.line);
      }
      const prev = seenUrls.get(link.url);
      if (prev !== undefined) {
        report('duplicate-url', `URL ${link.url} is listed more than once (first at line ${prev}).`, link.line);
      } else {
        seenUrls.set(link.url, link.line);
      }
    }
  }

  issues.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const valid = errors.length === 0 && (!options.strict || warnings.length === 0);

  return { valid, errors, warnings, document: doc };
}

/** @param {string} url */
function isAbsoluteUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** @param {string} s */
function truncate(s, n = 60) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
