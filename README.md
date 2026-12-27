# Structured Decision Index

Open, reproducible benchmarks for structured AI decisions — live at **[benchmark.zils.ai](https://benchmark.zils.ai)**.

Measures whether fast, calibrated decision models can handle structured agent control decisions out of the box or after compiling from labels, reporting accuracy alongside false-action rates, probability calibration, latency, and estimated inference cost.

Every row is explicitly tagged as **`off-the-shelf`** (zero target-domain training, including shipped Zils Primitives and frontier LLMs), **`task-trained`** (trained on that dataset's training split), or **`reference`** (unranked controls, ceilings, and chance baselines).

## Tracks

**Zils Primitives**
- **Approve** — pre-execution tool-call authorization (`ToolSafe TS-Bench` unseen domains & `Rogue` coding-agent calls, `Zils Approve` & `d3-mini` vs. `GPT-6.3 Astra`)
- **Verify** — execution-trace & claim-vs-evidence verification (`MAST 3.3` unseen frameworks, `RAGTruth` official test, and `RAGTruth` 450-prompt human-labeled paired cascades vs. cost-matched random coin)
- **Commit** — write-time memory gating (`StateMemBench` leave-one-domain-out session & exchange Commit vs. RAG and recency)
- **Supersession** — write-time belief revision (`SGD` 500 raw corrections, `WikiFactDiff`, `LongMemEval` raw chat, plus `LongMemEval-S` read-time ablation)
- **Clarify** — act-vs-ask safety gating (`SGD Clarify suite` & adversarial wording traps)
- **First Error** — single-pass multi-step trace fault localization (`Who&When` Hand-Crafted & Algorithm-Generated, split cleanly into Without-GT and With-GT tables)
- **Keep** — selective tool-output & context retention (`SWE evidence lines`, `Terminal-Bench tool output`, plus pilots & ablations)

**Decision types**
- **Choice** — calibrated multi-class decisions (`Banking77`, `ABCD`, `Civil Comments`, `SMS spam`, `Prompt injection`, `Flight delay`)
- **Noul** — independent binary yes/no decisions (`Skill selection` across 4 unseen domains, plus `JevBench public Noul` pilot)
- **Score** — calibrated ordinal scale estimation (`JevBench public Score` pilot)

**Research tasks**
- **Match** — constrained MCP argument binding & field-to-column assignment
- **Span** — exact text localization (`Named entities`, `Contact details`, `Evidence sentences`)
- **Box** — spatial localization (`VisA defects`, `Synthetic shapes`, plus `Everyday objects` pilot)

## Submitting a model or track via PR

External submissions are welcome. Every PR is validated automatically in CI (`npm test`, `npm run types:check`, `npm run build`).

Use the reproducible evaluation harness in [harness/](harness/README.md) to prepare the SHA-256-verified public splits, run your model, and export a submission manifest. See [CONTRIBUTING.md](CONTRIBUTING.md) and [submissions/README.md](submissions/README.md) for the schema, disclosure rules (exact denominators, excluded items, supervision regime, cost/latency methodology), and verification checklist.

## Local development

```bash
npm install
npm test
npm run types:check
npm run dev
```

## License

MIT — see [LICENSE](LICENSE). Dataset licenses remain with their respective upstream sources as cited in `public/structured-decisions.json`.
