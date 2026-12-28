# External Model Submissions

Place reproducibility manifests and verification notes for submitted runs in `submissions/<track>/<model>-<YYYY-MM-DD>.json`, then add the verified summary row to `public/structured-decisions.json` (and `public/paired-decisions.json` if it is a matched comparison).

## Required fields for a submission manifest

```json
{
  "track": "Supersession",
  "dataset": "sgd-raw-corrections",
  "model": "model-id-and-version",
  "setup": "Zero-shot · low reasoning",
  "regime": "off-the-shelf | task-trained | reference",
  "date": "2026-12-18",
  "cases": 500,
  "excluded": "Explain any filtered cases or state 0",
  "score": 0.77,
  "secondary": 32,
  "latencyMs": 1012,
  "latencyEnv": "H200 local | B300 local | 4090 local | Hosted API",
  "runs": 1,
  "estimated_usd_total": 0.023,
  "reproduce_url": "https://github.com/...",
  "notes": "Prompting, decoding constraints, temperature, hardware/endpoint"
}
```
