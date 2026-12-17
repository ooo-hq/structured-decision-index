# External Model Submissions

Place reproducibility manifests and verification notes for submitted runs in `submissions/<track>/<model>-<YYYY-MM-DD>.json`, then add the verified summary row to `public/structured-decisions.json` (and `public/paired-decisions.json` if it is a matched comparison).

## Required fields for a submission manifest

```json
{
  "track": "Supersession",
  "dataset": "SGD · 500 raw corrections",
  "model": "model-id-and-version",
  "method": "zero-shot | few-shot | fine-tuned",
  "date": "2026-12-17",
  "cases": 500,
  "excluded": "Explain any filtered cases or state 0",
  "score": 0.77,
  "secondary": 32,
  "estimated_usd_total": 0.023,
  "median_ms": 1012,
  "reproduce_url": "https://github.com/...",
  "notes": "Prompting, decoding constraints, temperature, hardware/endpoint"
}
```
