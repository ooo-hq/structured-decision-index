# Contributing to the Structured Decision Index

We accept pull requests adding:

1. **New model evaluations** on existing datasets in `public/structured-decisions.json` and `public/paired-decisions.json`.
2. **New reproducible tracks or stress tests** (e.g., harder unseen-domain approval, verification, or belief-revision benchmarks).
3. **Corrections, independent recounts, and methodology audits.**

## Reporting rules (enforced in review & CI)

- **Matched cases and conditions only:** Every row in a table must cover the exact same case IDs and prompt/context condition (for example, With-GT and Without-GT runs stay in separate tables). State what any subset excludes in the same sentence as the count.
- **Explicit training regime:** Every row must set `regime` to `off-the-shelf` (zero target-domain/split training), `task-trained` (trained on the dataset's split), or `reference` (unranked ceilings, controls, or chance baselines).
- **Standardized scope badges:** Every dataset must use one of `Held-out`, `Unseen / OOD`, `Replay`, `Stress`, or `Pilot`, and set `tier` to `main` or `ablation`.
- **No fabricated or interpolated numbers:** Every reported score, false-link count, latency, and cost must come from recorded outputs. Use `null` (never `0`) when latency is unavailable or not applicable.
- **Report failures and losses:** Publish absent-target false links, false positive rates, drift rates, and negative boundary results alongside accuracy.
- **Separate accuracy, cost, and latency:** Never collapse different metrics into an arbitrary composite score without showing per-track raw counts.
- **Pass CI locally before opening a PR:**

```bash
npm test
npm run types:check
npm run build
```
