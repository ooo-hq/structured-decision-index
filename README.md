# Structured Decision Index

Open, reproducible benchmarks for structured AI decisions — live at **[benchmark.zils.ai](https://benchmark.zils.ai)**.

Measures how well models **choose, locate, connect, and update** structured state that software can act on directly, reporting accuracy alongside calibration, false-action rates, latency, and estimated inference cost.

## Tracks

**Zils Primitives**
- **Commit** — write-time memory gating (`StateMemBench` leave-one-domain-out session & exchange Commit vs. RAG and recency)
- **Supersession** — write-time belief revision (`WikiFactDiff`, `500 SGD raw corrections`, `LongMemEval raw chat`, plus `LongMemEval-S` frontier-reader boundary)
- **Clarify** — act-vs-ask safety gating (`323` frozen SGD natural, controlled & adversarial wording traps)
- **Approve** — pre-execution tool-call authorization (`ToolSafe TS-Bench` unseen domains & `Rogue` coding-agent tool calls, `d3-mini` vs. `gpt-6.3-astra`)
- **Verify** — grounded claim-vs-evidence & execution verification (`RAGTruth` official test & `MAST 3.3` unseen frameworks, `d3-mini` vs. `gpt-6.3-astra`)
- **First Error** — single-pass multi-step trace fault localization (`Who&When` 184 failed multi-agent trajectories, `d3-mini` vs. `gpt-6.3-astra`)
- **Keep** — selective tool-output & context retention

**Core decisions**
- **Choice** — calibrated multi-class decisions (`Banking77`, `ABCD`, six-task paired study)
- **Match** — constrained field-to-column & MCP argument binding
- **Span** — exact text localization (`Evidence sentences`, `Contact details`)
- **Box** — spatial localization (`VisA defects`, `Synthetic shapes`, `Everyday objects`)

## Submitting a model or track via PR

External submissions are welcome. Every PR is validated automatically in CI (`npm test`, `npm run types:check`, `npm run build`).

See [CONTRIBUTING.md](CONTRIBUTING.md) and [submissions/README.md](submissions/README.md) for the schema, disclosure rules (exact denominators, excluded items, cost/latency methodology), and verification checklist.

## Local development

```bash
npm install
npm test
npm run types:check
npm run dev
```

## License

MIT — see [LICENSE](LICENSE). Dataset licenses remain with their respective upstream sources as cited in `public/structured-decisions.json`.
