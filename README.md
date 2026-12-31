# From `if/else` to Zero Silent Errors — Raunak Kumar’s 2026 Verified Archive

An interactive, verifiable personal archive documenting my 2026 in public code as a 2nd-year Computer Science student at NIE Mysore and Google Student Ambassador 2026 (`@codebyraunak`), built for the **DEV New Year Challenge — Build Your 2026 Archive**.

## What Makes This Archive Different

On **January 3, 2026**, my first commit of the year was a 35-line Python chatbot (`chat bot.py`, 1,139 bytes) whose fallback line read:

```python
return "I am not able to tell right now because i'm still in learning phase"
```

359 days later, on **December 28, 2026**, I closed the year with **SatyaPatra** (319,316 bytes — a 280× jump in codebase depth), a calibrated verification and abstention engine for BharatGen Patram 1.5, alongside **Mini Clinical Data Platform** (288 KB Python + JS), a quarantine-first clinical ETL and fail-closed privacy firewall.

This archive embodies the unifying principle that emerged across my 2026 repositories: **show the evidence, never fail silently.**

## Key Features

- **Real, Verifiable 2026 Data (`data/archive-2026.json`)**: Compiled directly from my GitHub GraphQL contribution calendar and public repository APIs on December 31, 2026 — **179 contributions**, **152 commits**, **25 repositories**, **39 active days**, **36 contributions on my peak day (Oct 12)**, and **3 honest zero-commit exam months (Feb, Mar, Jul)**.
- **359-Day Code Evolution (`Then vs. Now`)**: Side-by-side comparison of real code from January 3 and December 28, paired with a 4-era interactive timeline scrubber.
- **Accessible Activity Visualizations**: 365-day contribution heatmap, clickable monthly rhythm chart, verified language breakdown, and a full semantic **Data Table** toggle.
- **Verified Artifact Vault**: Filterable & searchable catalog of 11 curated public builds with a native `<dialog>` Receipt Inspector showing verbatim git commits (including honest hackathon receipts like `fix: bypass tsc check to guarantee build`).
- **Google AI — Ask SatyaArchive (`/api/ask`)**: Retrieval-grounded archival Q&A using `@google/genai` (`gemini-2.5-flash`) wrapped in a server-side citation verification gate inspired by SatyaPatra (`AUTO_ACCEPT`, `ESCALATE_REVIEW`, `ABSTAIN_UNANSWERABLE`). Automatically degrades to a zero-key deterministic grounded verifier when no `GEMINI_API_KEY` is configured so judges can test immediately without API keys.
- **Solana — Cryptographic Proof-of-2026 Seal (`/api/solana/*`)**: Computes a deterministic canonical SHA-256 hash of the immutable 2026 manifest in both server and browser (Web Crypto API), connects to Solana Devnet via `@solana/web3.js`, seals the digest on-chain via the **SPL Memo Program (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`)**, and independently verifies any Devnet transaction signature against the live archive.
- **Sealed 2027 Time Capsule & Exports**: Countdown to December 31, 2027 (IST), break-seal-early personal letter, and one-click JSON/Markdown time-capsule downloads.

## Run Locally

```bash
npm install
npm test
npm start
```

Open `http://localhost:8080`.

### Optional Environment Variables

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP server port (defaults to `8080`) |
| `GEMINI_API_KEY` | Enables live `gemini-2.5-flash` grounded synthesis in `/api/ask` (optional; deterministic grounded engine runs automatically when omitted) |
| `SOLANA_RPC_URL` | Custom Solana Devnet RPC endpoint (defaults to `https://api.devnet.solana.com`) |
| `SOLANA_DEVNET_KEYPAIR` | Optional JSON byte array of a funded Devnet keypair for sealing without relying on the public Devnet faucet |
| `SOLANA_ANCHOR_SIGNATURE` | Optional pre-anchored Solana Devnet transaction signature shown on load |

## License

MIT © 2026 Raunak Kumar (`@codebyraunak`)
