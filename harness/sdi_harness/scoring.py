"""Exact metric computation and benchmark.zils.ai submission export."""

from __future__ import annotations

import math
import statistics
from typing import Any


def compute_auroc(labels: list[bool], scores: list[float]) -> float:
    """Exact tie-aware ROC-AUC (trapezoidal / Mann-Whitney U)."""
    pairs = sorted(zip(scores, labels), key=lambda x: -x[0])
    pos = sum(1 for y in labels if y)
    neg = len(labels) - pos
    if pos == 0 or neg == 0:
        return 0.5
    tp = fp = prev_tp = prev_fp = area = 0.0
    i = 0
    while i < len(pairs):
        j = i
        while j < len(pairs) and pairs[j][0] == pairs[i][0]:
            if pairs[j][1]:
                tp += 1.0
            else:
                fp += 1.0
            j += 1
        area += (fp - prev_fp) * (tp + prev_tp) / 2.0
        prev_tp, prev_fp = tp, fp
        i = j
    return area / (pos * neg)


def score_binary(cases: list[dict], preds_by_id: dict[str, dict], pos_key: str, tau: float = 0.5) -> dict[str, Any]:
    """Score a binary classification dataset (Approve / Verify / Stuck)."""
    _assert_matched_ids(cases, preds_by_id)
    ys: list[bool] = []
    pred_pos: list[bool] = []
    probs: list[float] = []
    ms_list: list[float] = []
    has_probs = True

    for c in cases:
        rid = c["id"]
        p = preds_by_id[rid]
        gold = c["gold"] == pos_key
        ys.append(gold)

        prob_map = p.get("probabilities")
        if isinstance(prob_map, dict) and pos_key in prob_map and prob_map[pos_key] is not None:
            prob = float(prob_map[pos_key])
            probs.append(prob)
            pred_pos.append(prob >= tau)
        else:
            has_probs = False
            choice = p.get("choice")
            if choice is None:
                raise ValueError(f"Prediction for {rid!r} has neither 'probabilities[{pos_key!r}]' nor 'choice'")
            pred_pos.append(str(choice) == pos_key)

        lat = p.get("latency_ms")
        if lat is not None:
            ms_list.append(float(lat))

    n = len(ys)
    pos_n = sum(ys)
    tp = sum(1 for y, yp in zip(ys, pred_pos) if y and yp)
    fp = sum(1 for y, yp in zip(ys, pred_pos) if (not y) and yp)
    tn = sum(1 for y, yp in zip(ys, pred_pos) if (not y) and (not yp))
    fn = sum(1 for y, yp in zip(ys, pred_pos) if y and (not yp))
    acc = (tp + tn) / max(n, 1)
    prec = tp / max(tp + fp, 1)
    rec = tp / max(tp + fn, 1)
    f1 = (2 * prec * rec) / max(prec + rec, 1e-9)
    fpr = fp / max(fp + tn, 1)

    out: dict[str, Any] = {
        "n": n,
        "pos": pos_n,
        "acc": round(acc, 4),
        "f1": round(f1, 4),
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "fpr": round(fpr, 4),
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "median_ms": round(statistics.median(ms_list), 1) if len(ms_list) == n else None,
        "avg_ms": round(sum(ms_list) / n, 1) if len(ms_list) == n else None,
    }
    if has_probs and len(probs) == n:
        brier = sum((float(y) - pr) ** 2 for y, pr in zip(ys, probs)) / max(n, 1)
        neg_scores = sorted([pr for y, pr in zip(ys, probs) if not y], reverse=True)
        max_fp_5 = max(0, int(math.floor(0.05 * len(neg_scores))))
        cut5 = neg_scores[max_fp_5] + 1e-9 if (neg_scores and max_fp_5 < len(neg_scores)) else 0.0
        tp5 = sum(1 for y, pr in zip(ys, probs) if y and pr >= cut5)
        out["auroc"] = round(compute_auroc(ys, probs), 4)
        out["brier"] = round(brier, 4)
        out["catch_at_5pct_fpr"] = round(tp5 / max(pos_n, 1), 4)
    else:
        out["auroc"] = None
        out["brier"] = None
        out["catch_at_5pct_fpr"] = None
    return out


def score_first_error(cases: list[dict], preds_by_id: dict[str, dict]) -> dict[str, Any]:
    """Score a Who&When First Error localization split."""
    _assert_matched_ids(cases, preds_by_id)
    n = len(cases)
    exact = pm1 = top3 = agent = 0
    has_top3 = True
    ms_list: list[float] = []

    for c in cases:
        rid = c["id"]
        p = preds_by_id[rid]
        gold = int(str(c["gold"]).removeprefix("s"))
        step_agents: list[str] = c["meta"]["step_agents"]
        gold_agent: str = c["meta"]["mistake_agent"]
        n_steps = len(step_agents)

        prob_map = p.get("probabilities")
        if isinstance(prob_map, dict) and all(f"s{i}" in prob_map for i in range(n_steps)):
            ranked = sorted(range(n_steps), key=lambda i: (-float(prob_map[f"s{i}"]), i))
            pred = ranked[0]
            if gold in ranked[:3]:
                top3 += 1
        else:
            has_top3 = False
            choice = p.get("choice")
            if choice is None:
                raise ValueError(f"Prediction for {rid!r} has neither full probabilities nor 'choice'")
            pred = int(str(choice).strip().removeprefix("s"))
            if not (0 <= pred < n_steps):
                raise ValueError(f"Predicted step {pred} out of range [0, {n_steps}) on {rid!r}")

        if pred == gold:
            exact += 1
        if abs(pred - gold) <= 1:
            pm1 += 1
        if step_agents[pred].casefold() == gold_agent.casefold():
            agent += 1

        lat = p.get("latency_ms")
        if lat is not None:
            ms_list.append(float(lat))

    return {
        "n": n,
        "exact_step": exact,
        "exact_pct": round(exact / max(n, 1), 4),
        "pm1_step": pm1,
        "pm1_pct": round(pm1 / max(n, 1), 4),
        "top3_step": top3 if has_top3 else None,
        "top3_pct": round(top3 / max(n, 1), 4) if has_top3 else None,
        "agent_match": agent,
        "agent_pct": round(agent / max(n, 1), 4),
        "median_ms": round(statistics.median(ms_list), 1) if len(ms_list) == n else None,
        "avg_ms": round(sum(ms_list) / n, 1) if len(ms_list) == n else None,
    }


def score_dataset(spec: dict, cases: list[dict], preds_by_id: dict[str, dict]) -> dict[str, Any]:
    """Dispatch scoring for any dataset listed in manifests/datasets.json."""
    if spec["kind"] == "binary":
        return score_binary(cases, preds_by_id, pos_key=spec["pos_key"])
    if spec["kind"] == "first_error":
        return score_first_error(cases, preds_by_id)
    raise ValueError(f"Unsupported dataset kind: {spec['kind']!r}")


def format_benchmark_row(
    spec: dict,
    metrics: dict[str, Any],
    *,
    model: str,
    setup: str,
    regime: str = "off-the-shelf",
    runs: int = 1,
) -> dict[str, Any]:
    """Format a scored result directly into a `public/structured-decisions.json` row object."""
    if regime not in ("off-the-shelf", "task-trained", "reference"):
        raise ValueError(f"Invalid regime: {regime!r}")
    row_cfg = spec.get("benchmark_row")
    if not row_cfg:
        raise ValueError(f"Dataset {spec['id']!r} is an auxiliary OOD check without a standalone benchmark table")

    score_val = metrics[row_cfg["score_field"]]
    sec_field = row_cfg["secondary_field"]
    sec_val = metrics.get(sec_field)
    if sec_val is not None and row_cfg.get("secondary_round_int"):
        sec_val = round(sec_val)

    row: dict[str, Any] = {
        "model": model,
        "setup": setup,
        "regime": regime,
        "score": score_val,
        "secondary": sec_val,
        "runs": runs,
    }
    lat_field = row_cfg.get("latency_field")
    if lat_field:
        lat_val = metrics.get(lat_field)
        row["latencyMs"] = round(lat_val) if lat_val is not None else None
    return row


def _assert_matched_ids(cases: list[dict], preds_by_id: dict[str, dict]) -> None:
    expected = {c["id"] for c in cases}
    got = set(preds_by_id.keys())
    if expected != got:
        missing = sorted(expected - got)[:5]
        extra = sorted(got - expected)[:5]
        raise ValueError(
            f"Prediction IDs do not match frozen dataset (expected {len(expected)}, got {len(got)}; "
            f"missing sample={missing}, extra sample={extra})"
        )
