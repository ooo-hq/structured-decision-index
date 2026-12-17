# Contributing to the Structured Decision Index

We accept pull requests adding:

1. **New model evaluations** on existing datasets in `public/structured-decisions.json` and `public/paired-decisions.json`.
2. **New reproducible tracks or stress tests** (e.g., `Reanchor`, `First Error`, `Order`, or harder belief-revision datasets).
3. **Corrections, independent recounts, and methodology audits.**

## Reporting rules (enforced in review)

- **Matched cases only:** Every row in a table must cover the exact same case IDs. State what any subset excludes in the same sentence as the count.
- **No fabricated or interpolated numbers:** Every reported score, false-link count, latency, and cost must come from recorded outputs.
- **Report failures and losses:** Publish absent-target false links, drift rates, and negative boundary results alongside accuracy.
- **Separate accuracy, cost, and latency:** Never collapse different metrics into an arbitrary composite score without showing per-track raw counts.
- **Pass CI locally before opening a PR:**

```bash
npm test
npm run types:check
npm run build
```
