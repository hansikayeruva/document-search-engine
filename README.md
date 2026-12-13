# IndexLab — Intelligent Document Search

**[Try the live demo](https://hansikayeruva.github.io/indexlab/)**

IndexLab is a full-stack, explainable information retrieval application. It demonstrates how a search engine indexes unstructured text, retrieves candidate documents, scores their relevance and explains the ranking.

The hosted demo is based on twelve synthetic software engineering and research documents. It accepts non-sensitive plain text and Markdown files or typed text. Users can explore all-term and any-term retrieval, exact phrases, collection filters, and per-term BM25 score contributions.

The GitHub Pages demo runs the TypeScript retrieval engine locally in the browser. The full-stack API and Java reference engine remain available in this repository.

## Full-stack architecture

```mermaid
flowchart LR
  UI[React search explorer] --> API[POST /api/search]
  API --> Validation[Validate documents and query]
  Validation --> Index[Tokenize, build posting lists]
  Index --> Retrieval[Boolean retrieval and phrase checks]
  Retrieval --> Ranking[BM25 ranking]
  Ranking --> UI
  UI <--> Local[Browser localStorage]
```

- **Web UI:** React, TypeScript, responsive CSS.
- **Web search API:** Next.js-compatible route handler using an in-memory inverted index, Unicode tokenization, Boolean candidate retrieval and BM25.
- **Java reference engine:** independently runnable Java 21 command-line implementation of the same core retrieval and BM25 concepts; uses HashMap-based postings and frequency counts.
- **Persistence:** documents saved in browser localStorage. In the full-stack implementation, search requests send the current document corpus to a stateless server; server code does not retain document records. In the GitHub Pages demo, search runs locally without an API request. Use synthetic or non-sensitive text.
- **Limits:** the web demo intentionally rebuilds the index per query, supports at most 60 documents, 12,000 characters per document and 220,000 characters total. Plain-text/Markdown only; no PDF extraction, semantic embeddings or LLM.

## Run locally

Node.js 22.13+ (the test runner uses built-in TypeScript stripping).

```sh
npm install
npm run dev
npm test
npm run benchmark
npm run build
npm run typecheck
```

Open http://localhost:3000. This full-stack repository uses Next.js. The GitHub Pages demo uses a browser-only build of the same React/TypeScript search engine.

### Java reference implementation

Requires Java 21 or later. No third-party libraries.

```sh
java java/IndexLab.java --test
java java/IndexLab.java java/sample-docs 'inverted index'
java java/IndexLab.java java/sample-docs '"search engine"' --any
```

The Java CLI indexes UTF-8 local text and Markdown files and prints ranked results. The live web demo uses the TypeScript implementation, not the Java CLI.

## Algorithm

1. Tokenize each title and body to Unicode letters and numbers; normalize case.
2. Build a map from terms to posting lists of document IDs and term frequencies.
3. Intersect postings for all-term queries (shortest first) or union postings for any-term queries.
4. Apply category filters and exact normalized token phrase checks.
5. Score matches using BM25 (k1=1.2, b=0.75), accounting for document frequency, term frequency and length normalization. Sort by descending score and stable tie-breakers.
6. Return excerpts, term scores, and retrieval statistics. Results are compared within the same query, not interpreted as probabilities.

Index construction is linear in the number of input tokens in expectation. Query work depends on the posting-list lengths and candidates, then ranking and sorting require additional work. Building an index trades memory and construction time for reusable retrieval efficiency.

## API examples

```sh
curl http://localhost:3000/api/search

curl -X POST http://localhost:3000/api/search \
  -H 'Content-Type: application/json' \
  -d '{"documents":[{"id":"a","title":"Search engine","category":"Engineering","body":"An inverted index maps terms to documents."}],"query":"inverted index","mode":"all","category":"All documents"}'
```

## Verification

23 JavaScript/TypeScript tests and 11 Java self-tests pass. See VERIFIED.md for the build and browser checks. The benchmark uses a synthetic 5,000-document corpus and asserts that indexed retrieval returns the same IDs as a linear scan; it reports separate index build and query timings. Results depend on hardware, workload and caching, so they are not live performance guarantees.

```sh
node tests/benchmark.mjs
```

## Trade-offs and future work

A production search engine would persist indexes, implement incremental updates, access control, document ingestion, query caches, and retrieval quality evaluation against relevance labels. IndexLab focuses on demonstrating the fundamentals transparently.

This is an AI-assisted reconstruction and expansion of the document-search portfolio project from December 2026. Review, run, modify and understand the implementation before describing personal contributions in interviews.
