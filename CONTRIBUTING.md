# Contributing

Thanks for helping improve llmstxt-kit!

## Development

```bash
git clone https://github.com/rishad7060/llmstxt-kit.git
cd llmstxt-kit
npm test          # node:test, no install step needed (zero dependencies)
```

## Guidelines

- Keep the runtime dependency count at **zero**. Use Node.js built-ins.
- Every bug fix or new rule needs a test in `test/`.
- New validation rules go in `RULES` in `src/validate.js` and in the README table.
- Follow the [llmstxt.org](https://llmstxt.org) spec. If the spec is ambiguous, open an issue first.
- Add a line under `## [Unreleased]` in `CHANGELOG.md`.

## Pull requests

1. Fork the repo and create a branch from `main`.
2. Make your change with tests.
3. Make sure `npm test` passes.
4. Open a PR describing the problem and the fix.

By contributing you agree that your contributions are licensed under the MIT License.
