# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-21

### Added

- `llmstxt validate` command with 14 rules, line numbers, `--strict` and `--json`.
- `llmstxt generate` command that builds llms.txt from a sitemap or sitemap index.
- Library API: `parse`, `validate`, `stringify`, `fromSitemap`, `extractMeta`.
- Composite GitHub Action for validating llms.txt in CI.
