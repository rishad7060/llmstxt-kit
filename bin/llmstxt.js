#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { validate } from '../src/validate.js';
import { fromSitemap } from '../src/generate.js';

const VERSION = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version;

const HELP = `llmstxt ${VERSION} - validate and generate llms.txt files (https://llmstxt.org)

Usage:
  llmstxt validate <file|url> [--strict] [--json]
  llmstxt generate --sitemap <url> [options]

Validate options:
  --strict              Treat warnings as errors (non-zero exit)
  --json                Print machine-readable JSON

Generate options:
  --sitemap <url>       sitemap.xml (or sitemap index) to read
  --title <text>        Override the H1 title (default: homepage title)
  --summary <text>      Override the summary (default: homepage meta description)
  --optional <names>    Comma-separated section names to move under "## Optional"
  --limit <n>           Max pages to include (default 200)
  --concurrency <n>     Parallel page fetches (default 6)
  -o, --out <file>      Write to a file instead of stdout

General:
  -h, --help            Show this help
  -v, --version         Show version
`;

const isTTY = process.stdout.isTTY && !process.env.NO_COLOR;
const color = (code) => (s) => (isTTY ? `\u001b[${code}m${s}\u001b[0m` : s);
const red = color(31);
const yellow = color(33);
const green = color(32);
const dim = color(2);

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      strict: { type: 'boolean' },
      json: { type: 'boolean' },
      sitemap: { type: 'string' },
      title: { type: 'string' },
      summary: { type: 'string' },
      optional: { type: 'string' },
      limit: { type: 'string' },
      concurrency: { type: 'string' },
      out: { type: 'string', short: 'o' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });

  if (values.version) return void console.log(VERSION);
  const [command, target] = positionals;
  if (values.help || !command) return void console.log(HELP);

  if (command === 'validate') {
    if (!target) throw new UsageError('validate requires a file path or URL');
    const text = await load(target);
    const result = validate(text, { strict: values.strict });
    if (values.json) {
      const { document, ...rest } = result;
      console.log(JSON.stringify({ target, ...rest }, null, 2));
    } else {
      printReport(target, result);
    }
    return result.valid ? 0 : 1;
  }

  if (command === 'generate') {
    if (!values.sitemap) throw new UsageError('generate requires --sitemap <url>');
    const output = await fromSitemap(values.sitemap, {
      title: values.title,
      summary: values.summary,
      optional: values.optional?.split(',').map((s) => s.trim()).filter(Boolean),
      limit: toInt(values.limit, 'limit'),
      concurrency: toInt(values.concurrency, 'concurrency'),
      onProgress: (done, total) => {
        if (process.stderr.isTTY) process.stderr.write(`\r${dim(`fetched ${done}/${total} pages`)}`);
      },
    });
    if (process.stderr.isTTY) process.stderr.write('\n');
    if (values.out) {
      await writeFile(values.out, output, 'utf8');
      console.error(green(`wrote ${values.out}`));
    } else {
      process.stdout.write(output);
    }
    return 0;
  }

  throw new UsageError(`unknown command "${command}"`);
}

async function load(target) {
  if (/^https?:\/\//i.test(target)) {
    const res = await fetch(target, { redirect: 'follow' });
    if (!res.ok) throw new Error(`GET ${target} failed with HTTP ${res.status}`);
    return res.text();
  }
  return readFile(target, 'utf8');
}

function printReport(target, { valid, errors, warnings }) {
  for (const issue of [...errors, ...warnings]) {
    const tag = issue.severity === 'error' ? red('error') : yellow('warning');
    const loc = issue.line ? `${target}:${issue.line}` : target;
    console.log(`${dim(loc)}  ${tag}  ${issue.message}  ${dim(issue.rule)}`);
  }
  const summary = `${errors.length} error(s), ${warnings.length} warning(s)`;
  console.log(valid ? green(`✓ ${target} is valid llms.txt (${summary})`) : red(`✗ ${target} is invalid (${summary})`));
}

function toInt(value, name) {
  if (value === undefined) return undefined;
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1) throw new UsageError(`--${name} must be a positive integer`);
  return n;
}

class UsageError extends Error {}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code ?? 0;
  },
  (err) => {
    console.error(red(`llmstxt: ${err.message}`));
    if (err instanceof UsageError || err?.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') console.error(dim('run "llmstxt --help" for usage'));
    process.exitCode = 2;
  },
);
