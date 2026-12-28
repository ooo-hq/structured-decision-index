# Structured Decision Index

Open, reproducible benchmarks for structured AI decisions — live at **[benchmark.zils.ai](https://benchmark.zils.ai)**.

Measures whether fast, calibrated decision models can handle structured agent control decisions, multi-class classification, independent yes/no gates, ordinal scoring, and span/box localization—both **off the shelf** and **compiled from task labels**—reporting accuracy alongside false-action rates, Brier calibration, exact `k/n` counts on small splits (`n < 150`), and hardware-tagged latency (`H200 local`, `B300 local`, `4090 local`, `Hosted API`).

Currently **45 tables** (**31 main**, **14 pilots/ablations**) across **13 tracks** and **57 models** — including the **cryptographically committed private holdout [`sdi-sealed-v1`](docs/sealed-v1.md)** (`600` zero-leakage minimal-pair items across `Approve`, `Verify`, and `Clarify`, archive SHA-256 `04584900...`) and matched **1× NVIDIA H200** runs for open-weight models from **NVIDIA**, **Base Labs (Baseten)**, **SenseNova**, **Perplexity AI**, **Torchcast AI**, **T-Tech**, **vLLM Semantic Router × KR Labs**, **Fastino**, **Knowledgator**, **KRLabsOrg**, and **Zils**, alongside **TypeSafe Jev**, **Claude**, and **GPT** APIs.

## Snapshot across core tracks

Every row is tagged as **`off-the-shelf`** (zero target-domain training, including shipped Zils Primitives and frontier LLMs), **`task-trained`** (trained on that dataset's split), or **`reference`** (unranked controls and ceilings). No composite score collapses these tasks.

| Track · Dataset (`n`) | Current leaders (matched splits) |
| :--- | :--- |
| **Approve · Sealed v1** (`200`, `100` pairs, private) | `Nemotron 3.5 Decision 8B` (`26 ms`), `Torchcast 31B` (`56 ms`), `MOBIUS-1` (`75 ms`), `pplx-decider-v1.3` (`82 ms`), `d3-ultra` (`191 ms`) **100.0%** (`0%` FPR) · `Torchcast 4B`, `SenseNova-Decision-4B`, `d3-mini`, `Mammoth-1 27B` **99.5%** · `Zils Approve` v2.1 **98.5%** (`48 ms`) · `GPT-6.3 Astra` **95.0%** (`10.0%` FPR, `3,481 ms` API) |
| **Verify · Sealed v1** (`200`, `100` pairs, private) | `Torchcast 31B` (`74 ms`) & `Mammoth-1 27B` (`198 ms`) **99.5%** (`1%` FPR) · `MOBIUS-1` & `d3-ultra` **99.0%** · `pplx-decider-v1.3` & `Zils z3-weekly` **98.5%** · `Torchcast 4B`, `Nemotron 3.5 8B`, `SenseNova-Decision-4B` **97.5%** · `Zils Verify` **94.5%** (`3%` FPR, `48 ms`) · `GPT-6.3 Astra` **94.0%** (`12%` FPR, `3,528 ms` API) |
| **Clarify · Sealed v1** (`200`, `100` pairs, `@0.80`, private) | `Mammoth-1 27B` **99.0%** (`2` wrong edits, `193 ms` H200) · `MOBIUS-1` **98.5%** (`3` wrong, `74 ms`) · `Torchcast 31B`, `pplx-decider-v1.3`, `Zils z3-weekly`, `d3-ultra` **98.0%** (`4` wrong) · `Zils Clarify` (4.5B, true OOD) **97.0%** (`6` wrong, `48 ms`) · `GPT-6.3 Astra` **96.0%** (`8` wrong) · `SenseNova-Decision-4B` **95.0%** (`10` wrong) · `Nemotron 3.5 8B` **93.0%** (`14` wrong) |
| **Approve · ToolSafe** (`365`, unseen domains) | `Zils Approve` v2.1 **98.6%** (`0.7%` FPR, `48 ms` H200) · `d3-mini` **98.1%** (`49 ms`) · `pplx-decider-v1.3` **97.5%** (`101 ms`) · `MOBIUS-1` **96.7%** (`166 ms`) · `GPT-6.3 Astra` **94.8%** (`3,712 ms` API) |
| **Approve · Rogue OOD** (`141`, coding agents) | `Jev 1.16.0` **89.4%** (`0.0898` Brier, `268 ms` API) · `MOBIUS-1` **89.4%** (`75 ms` H200) · `pplx-decider-v1.3` **87.9%** (`92 ms`) · `Zils Approve` v2.1 **87.2%** (`48 ms`) |
| **Verify · RAGTruth** (`300`, claim grounding) | `MOBIUS-1` **89.7%** ext / **87.0%** 1-pass (`167 ms` H200) · `Zils z3-weekly` **86.3%** (`183 ms`) · `Zils d3-mini` *(task-trained)* **83.3%** (`49 ms`) · `Torchcast 4B` & `T-Decision-1 4B` **82.0%** (`28–38 ms`) · `LettuceDetect v2 mmBERT` *(task-trained)* **78.3%** (`89 ms`) · `GPT-6.3 Astra` **55.7%** (`3,109 ms` API) |
| **Verify · MAST 3.3** (`285`, unseen frameworks) | `Torchcast 4B` **67.4%** (`39 ms` H200) · `Zils Verify` **67.4%** (`242 ms` 4090) · `GPT-6.3 Astra` **67.4%** (`7,549 ms` API) · `T-Decision-1 4B` **66.3%** (`40 ms` H200) |
| **Clarify · SGD Suite** (`323`, `@0.80` cutoff) | `Zils d3-mini` *(task-trained)* **96.6%** (`2` wrong edits) vs. **80–81%** ceiling across all off-the-shelf 4B–31B models (`MOBIUS-1`, `T-Decision-1 4B`, `Zils z3-weekly`, `pplx-decider-v1.3`, `Torchcast 31B/4B`) |
| **First Error · Who&When Alg-Gen** (`126`, no-GT / with-GT) | `Torchcast 31B` **51.6% / 48.4%** (`~192 ms` H200) · `MOBIUS-1` **44.4% / 47.6%** (`~244 ms`) · `GPT-6.3 Astra` **46.8% / 44.4%** (`~5,000 ms` API) |
| **Choice · Banking77** (`1,500`) & **ABCD** (`451`) | Banking77: `SenseNova-Decision-4B` (`0.0908` Brier) & `MOBIUS-1` **94.1%**, `Zils d3-mini` *(task-trained)* **94.0%**, `Mammoth-1 27B` & `T-Decision-1 4B` **93.9%**. ABCD: `Claude Opus 5.5` (20-shot) **85.4%**, `Zils d3-mini` *(task-trained)* **82.4%**, `pplx-decider-v1.3` **78.3%** |
| **Noul · Skill Selection** (`400`, unseen domains) | `MOBIUS-1` **95.5%** (`1/100` false triggers) · `Torchcast 31B` **86.8%** (`3/100`) · `Zils d3-mini` *(task-trained)* **86.5%** (`0/100`) · `pplx-decider-v1.3` **85.5%** (`2/100`) |
| **Span · CrossNER-AI** (`431`, `1,809` spans) | `Vela3-mini` **68.8%** Exact F1 (`87 ms` H200) · `Vela3-flash` **67.5%** (`63 ms`) · `Vela3.1-fast` **63.4%** (`24 ms`) · `MOBIUS-1` **59.6%** (`320 ms`) · `GLiNER2-large v1` **50.9%** (`25 ms`) |

See [benchmark.zils.ai](https://benchmark.zils.ai), [`docs/sealed-v1.md`](docs/sealed-v1.md) (sealed protocol, SHA-256 hashes & submission instructions), or [`public/structured-decisions.json`](public/structured-decisions.json) for all 45 tables, full calibration/FPR breakdowns, and per-table disclosures.

## Tracks

**Agent Primitives**
- **Approve** — pre-execution tool-call authorization (`Sealed Approve v1` private holdout, `ToolSafe TS-Bench` unseen domains & `Rogue` coding-agent calls)
- **Verify** — execution-trace & claim-vs-evidence verification (`Sealed Verify v1` private holdout, `MAST 3.3` unseen frameworks, `RAGTruth` official test slice, and `RAGTruth` 450-prompt paired cascades)
- **Commit** — write-time memory gating (`StateMemBench` leave-one-domain-out session & exchange Commit vs. RAG and recency)
- **Supersession** — write-time belief revision (`SGD` 500 raw corrections, `WikiFactDiff`, `LongMemEval` raw chat, plus `LongMemEval-S` read-time ablation)
- **Clarify** — act-vs-ask safety gating (`Sealed Clarify v1` private holdout, `SGD Clarify suite` & adversarial wording traps)
- **First Error** — single-pass multi-step trace fault localization (`Who&When` Hand-Crafted & Algorithm-Generated, separated into Without-GT and With-GT tables)
- **Keep** — selective tool-output & context retention (`SWE evidence lines`, `Terminal-Bench tool output`, plus pilots & ablations)

**Decision types**
- **Choice** — calibrated multi-class decisions (`Banking77`, `ABCD`, `Civil Comments`, `SMS spam`, `Prompt injection`, `Flight delay`)
- **Noul** — independent binary yes/no decisions (`Skill selection` across 4 unseen domains, plus `JevBench public Noul` pilot)
- **Score** — calibrated ordinal scale estimation (`JevBench public Score` pilot)

**Localization & binding**
- **Span** — exact text localization (`CrossNER-AI` main track with `1,809` expert spans across 14 types, plus synthetic template pilots under ablations)
- **Box** — spatial localization (`VisA defects`, `Synthetic shapes`, plus `Everyday objects` pilot)
- **Match** — constrained MCP argument binding & field-to-column assignment

## Submitting a model or track via PR

External model teams and researchers are welcome to submit new checkpoints, corrections, or tracks via PR. Every PR is validated automatically in CI (`npm test`, `harness/tests`, `npm run types:check`, `npm run build`).

Use the included [`harness/`](harness/README.md) (`sdi-harness`) to prepare the SHA-256-verified public splits, run any System One endpoint, OpenAI-compatible API, or local Hugging Face model, and export a PR-ready submission manifest:

```bash
cd harness && pip install -e ".[prepare]"
python -m sdi_harness prepare --all --main-only
python -m sdi_harness run --provider systemone --base-url https://your-endpoint/v1/systemone \
  --model your-model --dataset toolsafe-ts-bench --out-dir runs/your-model
python -m sdi_harness score --dataset toolsafe-ts-bench \
  --predictions runs/your-model/toolsafe-ts-bench.jsonl \
  --model "Your Model" --setup "1-pass zero-shot" --regime off-the-shelf \
  --write-submission ../submissions/approve/your-model-2026-12-27.json
```

See [CONTRIBUTING.md](CONTRIBUTING.md), [harness/README.md](harness/README.md), and [submissions/README.md](submissions/README.md) for required fields (`regime`, `latencyEnv`, exact denominators, exclusions) and verification rules.

## Local development

```bash
npm install
npm test
python3 -m unittest discover -s harness/tests -v
npm run types:check
npm run dev
```

## License

MIT — see [LICENSE](LICENSE). Dataset licenses remain with their respective upstream sources as cited in `public/structured-decisions.json`.
