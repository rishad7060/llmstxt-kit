# llmstxt-kit

[![CI](https://github.com/rishad7060/llmstxt-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/rishad7060/llmstxt-kit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen)

`llmstxt-kit` validates and generates [`llms.txt`](https://llmstxt.org) files. You can use it as a CLI, a GitHub Action or a Node.js library, and it has no dependencies.

`llms.txt` is a proposed standard: a markdown file at `/llms.txt` that tells LLMs and AI agents what a site or project is about and where its important content lives. More and more sites publish one, but few tools check that the file follows the spec. Small mistakes, such as a missing H1, a list item that isn't a link or a relative URL, go unnoticed until a parser silently drops your content.

`llmstxt-kit` covers two jobs:

- **validate**: checks a file or URL against the spec, with line numbers and rule IDs, so it fits in CI.
- **generate**: reads a `sitemap.xml` (sitemap indexes too), pulls each page's title and meta description, and writes a ready-to-edit `llms.txt`.

## Install

```bash
npx github:rishad7060/llmstxt-kit --help             # run without installing
npm install --save-dev github:rishad7060/llmstxt-kit # add to a project
```

(An npm registry release is planned. Until then, install from GitHub.)

Requires Node.js 18.18 or later.

## CLI

### Validate

```bash
llmstxt validate ./public/llms.txt
llmstxt validate https://example.com/llms.txt --strict
llmstxt validate llms.txt --json   # machine-readable output
```

```
public/llms.txt:1  error    File must begin with an H1 title, e.g. "# My Project".  title-required
public/llms.txt:9  warning  Use an absolute URL for "Guide" (got "/guide").  absolute-urls
✗ public/llms.txt is invalid (1 error(s), 1 warning(s))
```

Exit codes: `0` valid, `1` invalid, `2` usage or network error.

### Generate

```bash
llmstxt generate --sitemap https://example.com/sitemap.xml -o public/llms.txt
llmstxt generate --sitemap https://example.com/sitemap.xml \
  --title "Example" --summary "What Example does" \
  --optional blog,changelog --limit 300
```

Pages are grouped into `##` sections by their first path segment (`/docs/...` goes under **Docs**, and top-level pages go under **Pages**). Sections named in `--optional` are merged into the spec's special `## Optional` section, which consumers may skip when context is short. Treat the output as a solid first draft: reorder it and trim it to the pages that matter most.

## GitHub Action

```yaml
- uses: actions/checkout@v4
- uses: rishad7060/llmstxt-kit@v0.1.0
  with:
    path: public/llms.txt   # file path or URL
    strict: 'true'          # fail on warnings too
```

## Library

```js
import { validate, parse, stringify, fromSitemap } from 'llmstxt-kit';

const { valid, errors, warnings } = validate(text, {
  strict: false,
  rules: { 'absolute-urls': 'off', 'summary-recommended': 'error' },
});

const doc = parse(text); // { title, summary, details, sections: [{ name, links: [{ title, url, notes, line }] }] }

const md = stringify({
  title: 'Acme',
  summary: 'Acme makes things.',
  sections: [{ name: 'Docs', links: [{ title: 'Intro', url: 'https://acme.dev/intro', notes: 'Start here' }] }],
});

const generated = await fromSitemap('https://acme.dev/sitemap.xml', { limit: 100, optional: ['blog'] });
```

## Validation rules

| Rule | Default | What it checks |
| --- | --- | --- |
| `title-required` | error | The file has a non-empty `# H1` title |
| `title-first` | error | Nothing comes before the H1 |
| `single-h1` | error | Only one H1 |
| `no-preamble-headings` | error | No H3–H6 between the title and the first `##` section |
| `link-format` | error | Section list items are `- [title](url)` or `- [title](url): notes` |
| `link-title-required` | error | Link text is not empty |
| `link-url-required` | error | Link URL is not empty |
| `summary-recommended` | warning | A `> blockquote` summary follows the title |
| `absolute-urls` | warning | Link URLs are absolute `http(s)` URLs |
| `empty-section` | warning | Every `##` section has at least one link |
| `duplicate-section` | warning | Section names are unique (case-insensitive) |
| `duplicate-url` | warning | No URL is listed twice |
| `non-list-content` | warning | Sections contain only the link list |
| `nested-headings` | warning | No `###` sub-headings inside sections |

Every rule can be changed to `error`, `warning` or `off` through the `rules` option.

## Roadmap

- `llms-full.txt` generation (inlining the linked markdown)
- Link checking (`--check-links`) to catch 404s in listed URLs
- Config file (`.llmstxtrc.json`) for rule overrides in CI
- Markdown conversion of HTML pages for `.md` companion URLs

Ideas and PRs are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Mohamed Rishad
