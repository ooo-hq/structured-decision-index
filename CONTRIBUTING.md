# Contributing to the Structured Decision Index

We accept pull requests adding:

1. **New model evaluations** on existing datasets in `public/structured-decisions.json` and `public/paired-decisions.json`.
2. **New reproducible tracks or stress tests** (e.g., harder unseen-domain approval, verification, or belief-revision benchmarks).
3. **Corrections, independent recounts, and methodology audits.**

## Reproducible evaluation harness

For the public-dataset Zils Primitives tracks (`Approve`, `Verify`, `First Error`), run the included [`harness/`](harness/README.md) package to fetch the exact SHA-256-verified frozen splits, run your model (`systemone`, `openai`, or local `hf-decide`), and export a submission manifest:

```bash
cd harness && pip install -e ".[prepare]"
python -m sdi_harness prepare --all --main-only
```

## Reporting rules (enforced in review & CI)

- **Matched cases and conditions only:** Every row in a table must cover the exact same case IDs and prompt/context condition (for example, With-GT and Without-GT runs stay in separate tables). State what any subset excludes in the same sentence as the count.
- **Explicit training regime:** Every row must set `regime` to `off-the-shelf` (zero target-domain/split training), `task-trained` (trained on the dataset's split), or `reference` (unranked ceilings, controls, or chance baselines).
- **Standardized scope badges:** Every dataset must use one of `Sealed`, `Held-out`, `Unseen / OOD`, `Replay`, `Stress`, or `Pilot`, and set `tier` to `main` or `ablation`.
- **Private sealed holdout (`sdi-sealed-v1`):** To have a checkpoint evaluated on `Sealed Approve v1`, `Sealed Verify v1`, and `Sealed Clarify v1`, open an issue or PR pointing to a pinned Hugging Face commit SHA or reproducible API endpoint (see [`docs/sealed-v1.md`](docs/sealed-v1.md)). Maintainers run the frozen private bundle on 1× H200 and publish verified rows.
- **No fabricated or interpolated numbers:** Every reported score, false-link count, latency, and cost must come from recorded outputs. Use `null` (never `0`) when latency is unavailable or not applicable.
- **Explicit latency environment tags:** Every row reporting `latencyMs` or a latency secondary metric must set `latencyEnv` to one of `"H200 local"`, `"B300 local"`, `"4090 local"`, or `"Hosted API"`. Single-run count-based splits with `n < 150` must match exact integer `k/n` ratios.
- **Report failures and losses:** Publish absent-target false links, false positive rates, drift rates, and negative boundary results alongside accuracy.
- **Separate accuracy, cost, and latency:** Never collapse different metrics into an arbitrary composite score without showing per-track raw counts.
- **Pass CI locally before opening a PR:**

```bash
npm test
python3 -m unittest discover -s harness/tests -v
npm run types:check
npm run build
```
