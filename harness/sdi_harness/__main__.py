"""CLI for preparing frozen splits, running evaluations, and scoring submissions for benchmark.zils.ai."""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
from pathlib import Path

from .datasets import DEFAULT_CACHE_DIR, get_spec, list_dataset_ids, load_manifest, load_prepared, prepare_dataset
from .providers import HFDecideProvider, OpenAIProvider, SystemOneProvider
from .scoring import format_benchmark_row, score_dataset


def cmd_list(args: argparse.Namespace) -> None:
    manifest = load_manifest()
    print(f"Structured Decision Index Harness ({manifest['version']})\n")
    print(f"{'DATASET ID':36s} {'TRACK':12s} {'CASES':>5s}  {'TABLE?':6s}  UPSTREAM")
    print("-" * 92)
    for d in manifest["datasets"]:
        if args.main_only and d.get("benchmark_row") is None:
            continue
        up = d["upstream"]
        src = f"{up['type']}:{up['repo']}"
        tbl = "main" if d.get("benchmark_row") else "ood"
        print(f"{d['id']:36s} {d['track']:12s} {d['cases']:5d}  {tbl:6s}  {src}")


def cmd_prepare(args: argparse.Namespace) -> None:
    cache_dir = Path(args.cache_dir)
    ids = list_dataset_ids(main_only=args.main_only) if args.all else args.dataset
    if not ids:
        raise SystemExit("Pass --dataset <id> (repeatable) or --all.")
    for ds_id in ids:
        path = prepare_dataset(ds_id, cache_dir=cache_dir, force=args.force)
        spec = get_spec(ds_id)
        print(f"OK  {ds_id:36s} n={spec['cases']:3d}  sha256={spec['canonical_sha256'][:16]}  -> {path}")


def cmd_run(args: argparse.Namespace) -> None:
    cache_dir = Path(args.cache_dir)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    ids = list_dataset_ids(main_only=args.main_only) if args.all else args.dataset
    if not ids:
        raise SystemExit("Pass --dataset <id> (repeatable) or --all.")

    if args.provider == "systemone":
        provider = SystemOneProvider(
            args.model,
            base_url=args.base_url or "https://api.zils.ai/v1/systemone",
            api_key=args.api_key,
            api_key_header=args.api_key_header,
            timeout=args.timeout,
        )
    elif args.provider == "openai":
        provider = OpenAIProvider(
            args.model,
            base_url=args.base_url or "https://api.openai.com/v1/chat/completions",
            api_key=args.api_key,
            reasoning_effort=args.reasoning_effort,
            timeout=args.timeout,
        )
    elif args.provider == "hf-decide":
        provider = HFDecideProvider(
            args.model,
            revision=args.revision,
            device=args.device,
            dtype=args.dtype,
            mobius_verify_ext=args.mobius_verify_ext,
            escape_chat_template=args.escape_chat_template,
        )
    else:
        raise SystemExit(f"Unknown provider: {args.provider}")

    for ds_id in ids:
        prepare_dataset(ds_id, cache_dir=cache_dir)
        cases = load_prepared(ds_id, cache_dir=cache_dir)
        if args.limit:
            cases = cases[: args.limit]
        out_path = out_dir / f"{ds_id}.jsonl"

        done: dict[str, dict] = {}
        if out_path.exists() and not args.overwrite:
            for line in out_path.read_text(encoding="utf-8").splitlines():
                if line.strip():
                    rec = json.loads(line)
                    done[rec["id"]] = rec
            if done:
                print(f"[{ds_id}] resuming with {len(done)}/{len(cases)} cached predictions", flush=True)

        mode = "w" if args.overwrite else "a"
        with out_path.open(mode, encoding="utf-8") as sink:
            for idx, case in enumerate(cases, 1):
                if case["id"] in done:
                    continue
                rec = provider.predict(case)
                done[rec["id"]] = rec
                sink.write(json.dumps(rec, ensure_ascii=False) + "\n")
                sink.flush()
                if idx % 50 == 0 or idx == len(cases):
                    print(f"  [{ds_id}] {len(done)}/{len(cases)}", flush=True)

        if not args.limit:
            spec = get_spec(ds_id)
            metrics = score_dataset(spec, cases, done)
            print(f"RESULT {ds_id}: {json.dumps(metrics)}", flush=True)


def cmd_score(args: argparse.Namespace) -> None:
    cache_dir = Path(args.cache_dir)
    spec = get_spec(args.dataset)
    cases = load_prepared(args.dataset, cache_dir=cache_dir)
    preds_path = Path(args.predictions)
    preds = {}
    for line in preds_path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            rec = json.loads(line)
            if rec["id"] in preds:
                raise ValueError(f"Duplicate prediction ID: {rec['id']!r}")
            preds[rec["id"]] = rec

    metrics = score_dataset(spec, cases, preds)
    output: dict = {
        "dataset": args.dataset,
        "track": spec["track"],
        "cases": spec["cases"],
        "excluded": spec["excluded"],
        "canonical_sha256": spec["canonical_sha256"],
        "metrics": metrics,
    }
    if args.model and args.setup and spec.get("benchmark_row"):
        row = format_benchmark_row(spec, metrics, model=args.model, setup=args.setup, regime=args.regime)
        output["benchmark_row"] = row
        if args.write_submission:
            sub = {
                "track": spec["track"],
                "dataset": args.dataset,
                "model": args.model,
                "setup": args.setup,
                "regime": args.regime,
                "date": dt.date.today().isoformat(),
                "cases": spec["cases"],
                "excluded": spec["excluded"],
                "canonical_sha256": spec["canonical_sha256"],
                "score": row["score"],
                "secondary": row["secondary"],
                "latencyMs": row.get("latencyMs"),
                "metrics": metrics,
                "notes": args.notes or "",
            }
            sub_path = Path(args.write_submission)
            sub_path.parent.mkdir(parents=True, exist_ok=True)
            sub_path.write_text(json.dumps(sub, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            output["submission_written"] = str(sub_path)

    print(json.dumps(output, indent=2, ensure_ascii=False))


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="sdi-harness", description="Structured Decision Index evaluation harness")
    ap.add_argument("--cache-dir", default=str(DEFAULT_CACHE_DIR), help="Directory for prepared dataset JSONL files")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_list = sub.add_parser("list", help="List available public datasets")
    p_list.add_argument("--main-only", action="store_true", help="Show only datasets with main benchmark.zils.ai tables")
    p_list.set_defaults(func=cmd_list)

    p_prep = sub.add_parser("prepare", help="Download, build, and SHA-256 verify frozen splits from public upstreams")
    p_prep.add_argument("--dataset", action="append", default=[], help="Dataset ID (repeatable)")
    p_prep.add_argument("--all", action="store_true", help="Prepare all datasets")
    p_prep.add_argument("--main-only", action="store_true", help="With --all, only prepare main benchmark tables")
    p_prep.add_argument("--force", action="store_true", help="Rebuild even if cached")
    p_prep.set_defaults(func=cmd_prepare)

    p_run = sub.add_parser("run", help="Run a model provider on one or more frozen datasets")
    p_run.add_argument("--provider", required=True, choices=["systemone", "openai", "hf-decide"])
    p_run.add_argument("--model", required=True, help="Model ID (API model string or Hugging Face repo ID)")
    p_run.add_argument("--dataset", action="append", default=[], help="Dataset ID (repeatable)")
    p_run.add_argument("--all", action="store_true", help="Run on all datasets")
    p_run.add_argument("--main-only", action="store_true", help="With --all, only run main benchmark tables")
    p_run.add_argument("--out-dir", default="runs/latest", help="Output directory for per-case JSONL predictions")
    p_run.add_argument("--base-url", help="Endpoint URL for systemone or openai providers")
    p_run.add_argument("--api-key", help="API key (prefer SDI_API_KEY / ZILS_API_KEY / VSR_API_KEY / OPENAI_API_KEY env)")
    p_run.add_argument("--api-key-header", default="Authorization", help="Header name for systemone (e.g. Authorization or X-API-Key)")
    p_run.add_argument("--reasoning-effort", help="Optional reasoning_effort for OpenAI-compatible models")
    p_run.add_argument("--revision", help="Pinned Hugging Face revision SHA for hf-decide")
    p_run.add_argument("--device", default="cuda:0", help="Device for hf-decide")
    p_run.add_argument("--dtype", default="bfloat16", help="Torch dtype for hf-decide")
    p_run.add_argument("--mobius-verify-ext", action="store_true", help="Use Mobius-1 native verify extension on RAGTruth/FaithBench")
    p_run.add_argument("--escape-chat-template", action="store_true", help="Pre-escape <|/<image>/<video> for Mobius-1 MAST traces")
    p_run.add_argument("--timeout", type=float, default=120.0, help="Per-request HTTP timeout in seconds")
    p_run.add_argument("--limit", type=int, help="Smoke-test only the first N cases")
    p_run.add_argument("--overwrite", action="store_true", help="Overwrite existing prediction files instead of resuming")
    p_run.set_defaults(func=cmd_run)

    p_score = sub.add_parser("score", help="Independently score a predictions JSONL file and export a benchmark row")
    p_score.add_argument("--dataset", required=True, help="Dataset ID")
    p_score.add_argument("--predictions", required=True, help="Path to predictions JSONL file")
    p_score.add_argument("--model", help="Display model name for benchmark row export")
    p_score.add_argument("--setup", help="Setup label for benchmark row export")
    p_score.add_argument("--regime", default="off-the-shelf", choices=["off-the-shelf", "task-trained", "reference"])
    p_score.add_argument("--write-submission", help="Optional path to write a submissions/<track>/<model>-<date>.json manifest")
    p_score.add_argument("--notes", help="Optional methodology notes for the submission manifest")
    p_score.set_defaults(func=cmd_score)

    return ap


def main(argv: list[str] | None = None) -> None:
    args = build_parser().parse_args(argv)
    args.func(args)


if __name__ == "__main__":
    main(sys.argv[1:])
