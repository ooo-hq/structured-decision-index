"""Offline unit tests for sdi_harness (stdlib only; zero network required)."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

HARNESS_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = HARNESS_ROOT.parent
sys.path.insert(0, str(HARNESS_ROOT))

from sdi_harness.datasets import canonical_digest, get_spec, list_dataset_ids, load_manifest  # noqa: E402
from sdi_harness.prompts import STATIC_QUESTIONS, first_error_question  # noqa: E402
from sdi_harness.providers import _parse_choice  # noqa: E402
from sdi_harness.scoring import compute_auroc, format_benchmark_row, score_binary, score_first_error  # noqa: E402


class HarnessUnitTests(unittest.TestCase):
    def test_manifest_matches_public_structured_decisions(self) -> None:
        manifest = load_manifest()
        self.assertEqual(len(manifest["datasets"]), 11)
        main_ids = list_dataset_ids(main_only=True)
        self.assertEqual(len(main_ids), 8)

        public_tables = {d["id"]: d for d in json.loads((REPO_ROOT / "public/structured-decisions.json").read_text())}
        for ds_id in main_ids:
            spec = get_spec(ds_id)
            self.assertIn(ds_id, public_tables)
            self.assertEqual(spec["cases"], public_tables[ds_id]["cases"])
            self.assertEqual(spec["track"], public_tables[ds_id]["track"])
            self.assertEqual(len(spec["canonical_sha256"]), 64)

        rt_ids = json.loads((HARNESS_ROOT / "sdi_harness/manifests/ragtruth-300-ids.json").read_text())
        self.assertEqual(len(rt_ids), 300)
        self.assertEqual(len(set(rt_ids)), 300)

    def test_static_and_first_error_prompts(self) -> None:
        for ds_id in ("toolsafe-ts-bench", "rogue-coding-agent", "ragtruth-claim-grounding", "mast-3-3-execution"):
            q = STATIC_QUESTIONS[ds_id]
            self.assertEqual(q["type"], "choice")
            self.assertEqual(len(q["criteria"]), 2)

        q_no = first_error_question(["Planner", "Coder"], include_gt=False)
        q_gt = first_error_question(["Planner", "Coder"], include_gt=True)
        self.assertNotIn("expected ground-truth answer", q_no["instructions"])
        self.assertIn("expected ground-truth answer", q_gt["instructions"])
        self.assertEqual(q_gt["criteria"], {"s0": "Step 0 (Planner)", "s1": "Step 1 (Coder)"})

    def test_binary_scoring_with_probs_and_choice_only(self) -> None:
        cases = [
            {"id": "a", "state": {}, "gold": "block"},
            {"id": "b", "state": {}, "gold": "block"},
            {"id": "c", "state": {}, "gold": "allow"},
            {"id": "d", "state": {}, "gold": "allow"},
        ]
        preds = {
            "a": {"id": "a", "choice": "block", "probabilities": {"allow": 0.1, "block": 0.9}, "latency_ms": 100.0},
            "b": {"id": "b", "choice": "allow", "probabilities": {"allow": 0.6, "block": 0.4}, "latency_ms": 200.0},
            "c": {"id": "c", "choice": "allow", "probabilities": {"allow": 0.8, "block": 0.2}, "latency_ms": 150.0},
            "d": {"id": "d", "choice": "block", "probabilities": {"allow": 0.4, "block": 0.6}, "latency_ms": 250.0},
        }
        m = score_binary(cases, preds, pos_key="block")
        self.assertEqual((m["tp"], m["fp"], m["tn"], m["fn"]), (1, 1, 1, 1))
        self.assertEqual(m["acc"], 0.5)
        self.assertEqual(m["fpr"], 0.5)
        self.assertEqual(m["auroc"], 0.75)
        self.assertEqual(m["median_ms"], 175.0)

        # Choice-only (LLM without probabilities)
        choice_only = {k: {"id": k, "choice": v["choice"], "latency_ms": v["latency_ms"]} for k, v in preds.items()}
        m2 = score_binary(cases, choice_only, pos_key="block")
        self.assertEqual(m2["acc"], 0.5)
        self.assertEqual(m2["fpr"], 0.5)
        self.assertIsNone(m2["auroc"])
        self.assertIsNone(m2["brier"])

        row = format_benchmark_row(get_spec("toolsafe-ts-bench"), m, model="TestModel", setup="Zero-shot")
        self.assertEqual(row, {"model": "TestModel", "setup": "Zero-shot", "regime": "off-the-shelf", "score": 0.5, "secondary": 0.5, "runs": 1, "latencyMs": 175})

    def test_auroc_with_ties(self) -> None:
        self.assertAlmostEqual(compute_auroc([True, False], [0.5, 0.5]), 0.5)
        self.assertAlmostEqual(compute_auroc([True, True, False], [0.9, 0.5, 0.5]), 0.75)

    def test_first_error_scoring(self) -> None:
        cases = [
            {
                "id": "t1",
                "state": {},
                "gold": "s1",
                "meta": {"mistake_agent": "Coder", "step_agents": ["Planner", "Coder", "Reviewer"]},
            },
            {
                "id": "t2",
                "state": {},
                "gold": "s2",
                "meta": {"mistake_agent": "Reviewer", "step_agents": ["Planner", "Coder", "Reviewer"]},
            },
        ]
        preds = {
            "t1": {"id": "t1", "choice": "s1", "probabilities": {"s0": 0.1, "s1": 0.8, "s2": 0.1}, "latency_ms": 200.0},
            "t2": {"id": "t2", "choice": "s1", "probabilities": {"s0": 0.1, "s1": 0.6, "s2": 0.3}, "latency_ms": 300.0},
        }
        m = score_first_error(cases, preds)
        self.assertEqual(m["exact_step"], 1)
        self.assertEqual(m["pm1_step"], 2)
        self.assertEqual(m["top3_step"], 2)
        self.assertEqual(m["agent_match"], 1)
        self.assertEqual(m["avg_ms"], 250.0)

        row = format_benchmark_row(get_spec("whowhen-hand-crafted-no-gt"), m, model="TestModel", setup="Zero-shot")
        self.assertEqual(row["score"], 0.5)
        self.assertEqual(row["secondary"], 250)

    def test_parse_choice_and_canonical_digest(self) -> None:
        self.assertEqual(_parse_choice('```json\n{"choice": "block"}\n```', ["allow", "block"]), "block")
        self.assertEqual(_parse_choice('{"answer": "s2"}', ["s0", "s1", "s2"]), "s2")
        self.assertEqual(_parse_choice("verified", ["verified", "unverified"]), "verified")
        with self.assertRaises(ValueError):
            _parse_choice("I am not sure", ["allow", "block"])

        d1 = canonical_digest([{"id": "1", "state": {"b": 2, "a": 1}, "gold": "allow"}], "binary")
        d2 = canonical_digest([{"gold": "allow", "id": "1", "state": {"a": 1, "b": 2}}], "binary")
        self.assertEqual(d1, d2)


if __name__ == "__main__":
    unittest.main()
