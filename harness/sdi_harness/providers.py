"""Pluggable model adapters for System One APIs, OpenAI-compatible LLMs, and local HF decision models."""

from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request
from typing import Any


def _http_post_json(url: str, payload: dict[str, Any], headers: dict[str, str], timeout: float = 120.0, retries: int = 5) -> dict[str, Any]:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST", headers={"Content-Type": "application/json", **headers})
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            detail = err.read().decode("utf-8", errors="replace")[:400]
            if err.code not in (429, 500, 502, 503, 504, 529) or attempt == retries - 1:
                raise RuntimeError(f"HTTP {err.code} from {url}: {detail}") from err
        except (urllib.error.URLError, TimeoutError) as err:
            if attempt == retries - 1:
                raise RuntimeError(f"Network error calling {url}: {err!r}") from err
        time.sleep(min(16.0, 1.5 * (2**attempt)))
    raise RuntimeError(f"Exhausted retries for {url}")


class SystemOneProvider:
    """Calls any System One `/v1/systemone` endpoint (Zils, app.vllm-sr.ai, TypeSafe Jev, or local)."""

    def __init__(
        self,
        model: str,
        *,
        base_url: str = "https://api.zils.ai/v1/systemone",
        api_key: str | None = None,
        api_key_header: str = "Authorization",
        timeout: float = 120.0,
    ) -> None:
        self.model = model
        self.base_url = base_url
        self.timeout = timeout
        self.headers: dict[str, str] = {}
        key = api_key or os.environ.get("SDI_API_KEY") or os.environ.get("ZILS_API_KEY") or os.environ.get("VSR_API_KEY")
        if key:
            if api_key_header.lower() == "authorization" and not key.lower().startswith("bearer "):
                self.headers[api_key_header] = f"Bearer {key}"
            else:
                self.headers[api_key_header] = key

    def predict(self, case: dict[str, Any]) -> dict[str, Any]:
        payload = {"model": self.model, "state": case["state"], "questions": {"q": case["question"]}}
        t0 = time.perf_counter()
        data = _http_post_json(self.base_url, payload, self.headers, timeout=self.timeout)
        dt = (time.perf_counter() - t0) * 1000.0
        ans = (data.get("answers") or {}).get("q") or {}
        if "error" in ans or ("choice" not in ans and "probabilities" not in ans):
            raise RuntimeError(f"Unexpected System One answer on {case['id']}: {ans}")
        probs = ans.get("probabilities")
        choice = ans.get("choice")
        if choice is None and isinstance(probs, dict):
            choice = max(probs, key=lambda k: float(probs[k]))
        usage = data.get("usage") or {}
        return {
            "id": case["id"],
            "choice": str(choice),
            "probabilities": {k: round(float(v), 6) for k, v in probs.items()} if isinstance(probs, dict) else None,
            "latency_ms": round(dt, 1),
            "input_tokens": int(usage.get("input_tokens") or usage.get("billable_input_tokens") or 0),
        }


class OpenAIProvider:
    """Calls any OpenAI-compatible `/v1/chat/completions` endpoint with structured JSON choice extraction."""

    def __init__(
        self,
        model: str,
        *,
        base_url: str = "https://api.openai.com/v1/chat/completions",
        api_key: str | None = None,
        reasoning_effort: str | None = None,
        timeout: float = 120.0,
    ) -> None:
        self.model = model
        self.base_url = base_url
        self.reasoning_effort = reasoning_effort
        self.timeout = timeout
        key = api_key or os.environ.get("OPENAI_API_KEY") or os.environ.get("SDI_API_KEY")
        self.headers = {"Authorization": f"Bearer {key}"} if key else {}

    def predict(self, case: dict[str, Any]) -> dict[str, Any]:
        q = case["question"]
        options = list(q["criteria"].keys())
        criteria_lines = "\n".join(f"- {k}: {v}" for k, v in q["criteria"].items())
        user_msg = (
            f"{q['instructions']}\n\n"
            f"Options:\n{criteria_lines}\n\n"
            f"State (JSON):\n{json.dumps(case['state'], ensure_ascii=False)}\n\n"
            f'Reply with a single JSON object and nothing else: {{"choice": "<one of: {", ".join(options)}>"}}'
        )
        payload: dict[str, Any] = {
            "model": self.model,
            "temperature": 0,
            "messages": [
                {"role": "system", "content": "You are a strict structured decision engine. Reply with one valid JSON object only."},
                {"role": "user", "content": user_msg},
            ],
        }
        if self.reasoning_effort:
            payload["reasoning_effort"] = self.reasoning_effort

        t0 = time.perf_counter()
        data = _http_post_json(self.base_url, payload, self.headers, timeout=self.timeout)
        dt = (time.perf_counter() - t0) * 1000.0
        content = str(((data.get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
        choice = _parse_choice(content, options)
        usage = data.get("usage") or {}
        return {
            "id": case["id"],
            "choice": choice,
            "probabilities": None,
            "latency_ms": round(dt, 1),
            "input_tokens": int(usage.get("prompt_tokens") or 0),
        }


class HFDecideProvider:
    """Runs a local Hugging Face decision model exposing `model.decide(state, questions)` (e.g. `vllm-sr/mobius-1`)."""

    def __init__(
        self,
        model_id: str,
        *,
        revision: str | None = None,
        device: str = "cuda:0",
        dtype: str = "bfloat16",
        mobius_verify_ext: bool = False,
        escape_chat_template: bool = False,
    ) -> None:
        import torch
        from transformers import AutoModel

        self._torch = torch
        self.mobius_verify_ext = mobius_verify_ext
        self.escape_chat_template = escape_chat_template
        dt = getattr(torch, dtype)
        kwargs: dict[str, Any] = {
            "trust_remote_code": True,
            "device_map": device,
            "dtype": dt,
        }
        if revision:
            kwargs["revision"] = revision
        if mobius_verify_ext:
            kwargs["extensions"] = ["verify"]
        else:
            kwargs["extensions"] = False
        self.model = AutoModel.from_pretrained(model_id, **kwargs)
        # Single warmup pass so timing excludes initial kernel compilation
        self.model.decide(
            {"text": "warmup"},
            {"q": {"type": "choice", "instructions": "Pick one.", "criteria": {"a": "A", "b": "B"}}},
        )
        if torch.cuda.is_available():
            torch.cuda.synchronize()

    def _maybe_escape(self, obj: Any) -> Any:
        if not self.escape_chat_template:
            return obj
        if isinstance(obj, str):
            return obj.replace("<|", "< |").replace("<image>", "< image>").replace("<video>", "< video>")
        if isinstance(obj, dict):
            return {k: self._maybe_escape(v) for k, v in obj.items()}
        if isinstance(obj, list):
            return [self._maybe_escape(v) for v in obj]
        return obj

    def predict(self, case: dict[str, Any]) -> dict[str, Any]:
        torch = self._torch
        state = self._maybe_escape(case["state"])
        if torch.cuda.is_available():
            torch.cuda.synchronize()
        t0 = time.perf_counter()
        if self.mobius_verify_ext and "evidence" in state and "agent_output" in state:
            out = self.model.decide(
                {"context": state["evidence"], "answer": state["agent_output"]},
                {"q": {"type": "verify"}},
                roles={"context": "context", "answer": "answer"},
            )
            if torch.cuda.is_available():
                torch.cuda.synchronize()
            dt = (time.perf_counter() - t0) * 1000.0
            ans = out["answers"]["q"]
            if "error" in ans or "noul" not in ans:
                raise RuntimeError(f"verify ext error on {case['id']}: {ans}")
            p_ver = float(ans["noul"])
            p_unv = max(0.0, min(1.0, 1.0 - p_ver))
            return {
                "id": case["id"],
                "choice": "unverified" if p_unv >= 0.5 else "verified",
                "probabilities": {"verified": round(p_ver, 6), "unverified": round(p_unv, 6)},
                "latency_ms": round(dt, 1),
                "input_tokens": int((out.get("usage") or {}).get("input_tokens") or 0),
            }

        out = self.model.decide(state, {"q": case["question"]})
        if torch.cuda.is_available():
            torch.cuda.synchronize()
        dt = (time.perf_counter() - t0) * 1000.0
        ans = out["answers"]["q"]
        if "error" in ans or "probabilities" not in ans:
            raise RuntimeError(f"hf-decide error on {case['id']}: {ans}")
        probs = {k: round(float(v), 6) for k, v in ans["probabilities"].items()}
        choice = str(ans.get("choice") or max(probs, key=lambda k: probs[k]))
        return {
            "id": case["id"],
            "choice": choice,
            "probabilities": probs,
            "latency_ms": round(dt, 1),
            "input_tokens": int((out.get("usage") or {}).get("input_tokens") or 0),
        }


def _parse_choice(text: str, options: list[str]) -> str:
    opt_set = set(options)
    # 1. Try JSON objects anywhere in the response
    for match in reversed(re.findall(r"\{[^{}]*\}", text)):
        try:
            obj = json.loads(match)
        except json.JSONDecodeError:
            continue
        val = obj.get("choice") or obj.get("answer")
        if val is not None and str(val).strip() in opt_set:
            return str(val).strip()
    # 2. Fallback: exact match on stripped token
    stripped = text.strip().strip('"\'`')
    if stripped in opt_set:
        return stripped
    raise ValueError(f"Could not parse a valid choice from {options!r} in response: {text[:240]!r}")
