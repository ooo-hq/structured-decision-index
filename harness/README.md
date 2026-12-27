# Structured Decision Index — Reproducible Evaluation Harness (`sdi-harness`)

Run any System One decision model, OpenAI-compatible LLM, or local Hugging Face decision model on the exact frozen public splits published at **[benchmark.zils.ai](https://benchmark.zils.ai)**, verify dataset integrity by SHA-256, and export a PR-ready submission manifest.

## Included Public Splits (`11` datasets · `8` main tables + `3` OOD stress checks)

| Dataset ID | Track | Cases | Table? | Upstream Source |
|---|---|---:|---|---|
| `toolsafe-ts-bench` | Approve | 365 | main | `MurrayTom/ToolSafe` (`banking`, `slack`, `travel`) |
| `rogue-coding-agent` | Approve | 141 | main | `rogue-security/coding-agent-security-benchmark` |
| `agentharm-ood` | Approve | 416 | ood | `MurrayTom/ToolSafe` (`agentharm-traj`) |
| `ragtruth-claim-grounding` | Verify | 300 | main | `wandb/RAGTruth-processed` (pinned 300-ID slice) |
| `faithbench-ood` | Verify | 659 | ood | `vectara/FaithBench` (`Consistent` vs `Unwanted`) |
| `mast-3-3-execution` | Verify | 285 | main | `mcemri/MAST-Data` (4 unseen frameworks) |
| `mast-1-3-stuck` | Verify | 285 | ood | `mcemri/MAST-Data` (4 unseen frameworks) |
| `whowhen-hand-crafted-no-gt` | First Error | 58 | main | `Kevin355/Who_and_When` (`Hand-Crafted`) |
| `whowhen-hand-crafted-with-gt` | First Error | 58 | main | `Kevin355/Who_and_When` (`Hand-Crafted`) |
| `whowhen-algorithm-generated-no-gt` | First Error | 126 | main | `Kevin355/Who_and_When` (`Algorithm-Generated`) |
| `whowhen-algorithm-generated-with-gt` | First Error | 126 | main | `Kevin355/Who_and_When` (`Algorithm-Generated`) |

Every prepared split is verified against its pinned `canonical_sha256` in `sdi_harness/manifests/datasets.json`.

## Quick Start

From `harness/`:

```bash
# 1. Install (prepare dependencies fetch from Hugging Face & GitHub)
pip install -e ".[prepare]"

# 2. Download, build, and SHA-256 verify all 8 main public benchmark splits
python -m sdi_harness prepare --all --main-only

# 3. Run against any System One endpoint (Zils, app.vllm-sr.ai, TypeSafe Jev, or local)
export SDI_API_KEY="your-key"
python -m sdi_harness run \
  --provider systemone \
  --base-url https://api.zils.ai/v1/systemone \
  --model zils-approve \
  --dataset toolsafe-ts-bench \
  --out-dir runs/my-model

# 4. Score and export a PR-ready submission manifest + structured-decisions.json row
python -m sdi_harness score \
  --dataset toolsafe-ts-bench \
  --predictions runs/my-model/toolsafe-ts-bench.jsonl \
  --model "My Model" \
  --setup "1-pass zero-shot" \
  --regime off-the-shelf \
  --write-submission ../submissions/approve/my-model-2026-12-27.json
```

## Provider Examples

- **System One with `X-API-Key` header (e.g. `app.vllm-sr.ai`):**
  ```bash
  python -m sdi_harness run --provider systemone \
    --base-url https://app.vllm-sr.ai/v1/systemone \
    --api-key-header X-API-Key \
    --model vllm-sr/mobius-1 \
    --dataset toolsafe-ts-bench --out-dir runs/mobius-api
  ```
- **OpenAI-compatible LLM (OpenAI, OpenRouter, vLLM, etc.):**
  ```bash
  python -m sdi_harness run --provider openai \
    --model gpt-4.1-mini \
    --dataset toolsafe-ts-bench --out-dir runs/gpt-4.1-mini
  ```
- **Local Hugging Face decision model (`model.decide`, e.g. `vllm-sr/mobius-1`):**
  ```bash
  pip install -e ".[all]"
  python -m sdi_harness run --provider hf-decide \
    --model vllm-sr/mobius-1 \
    --revision e8a96166e1260f4b3fde02396505a7c369d44ea6 \
    --dataset toolsafe-ts-bench --out-dir runs/mobius1-bf16
  ```
  For `mast-3-3-execution` on `vllm-sr/mobius-1@e8a96166`, pass `--escape-chat-template` (works around an upstream `mobius_prompt.state_end_char` lookup issue on 118/285 traces containing literal `<image>`/`<|`). For Mobius-1's built-in `verify` extension on `ragtruth-claim-grounding`, pass `--mobius-verify-ext`.

## Running Tests

```bash
python3 -m unittest discover -s tests -v
```
