# Verification — December 11, 2026

## Tests and benchmark

- TypeScript search engine: 23 of 23 unit tests passed.
- Java 21 reference search engine: 11 of 11 self-tests passed.
- TypeScript compiler: no errors.
- Hosted Vinext production build and owner-private deployment succeeded; standalone Next.js production build succeeded, including the dynamic /api/search route. The private deployment requires sign-in. Browser QA was performed against the local preview.
- Browser QA: initial server-ranked results, quoted phrase search, add a synthetic document, search for its unique keyword, persistence after reload, remove document, no-match state, reset sample data.
- A 5,000-document synthetic benchmark confirmed exact equality of indexed and linear-scan result IDs. See `tests/benchmark-results.json` and run `node tests/benchmark.mjs` to reproduce. Index build time is separated from indexed query time, and results are machine- and workload-specific.
- Initial default query: 12 documents, 365 vocabulary terms, 516 postings, 3 matching documents, six posting visits/lookups.

## Boundaries

No PDF parsing, database, user authentication, or central document storage is implemented. The demo rebuilds an index each request; the benchmark reuses a prebuilt index. The Java CLI is independently runnable, while the browser demo runs the TypeScript search API. The collection is synthetic and the app is an AI-assisted reconstruction for learning and review.
