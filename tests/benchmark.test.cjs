const { test } = require('node:test');
const assert = require('node:assert/strict');
const data = require('../public/structured-decisions.json');

const ALLOWED_SCOPES = new Set(['Sealed', 'Held-out', 'Unseen / OOD', 'Replay', 'Stress', 'Pilot']);
const ALLOWED_TIERS = new Set(['main', 'ablation']);
const ALLOWED_REGIMES = new Set(['off-the-shelf', 'task-trained', 'reference']);
const ALLOWED_LATENCY_ENVS = new Set(['H200 local', 'B300 local', '4090 local', 'Hosted API']);
const COUNT_METRICS = new Set([
  'Accuracy',
  'QA accuracy',
  'Grounded rate',
  'Exact step',
  'Exact set',
  'All retained',
  'Tests pass',
  'Exact target',
  'Correct notes',
  'Exact assignment',
]);

test('structured results have consistent ids, scopes, regimes, and finite scores without placeholders', () => {
  assert.equal(new Set(data.map(d => d.id)).size, data.length);
  assert.equal(new Set(data.map(d => d.name)).size, data.length);
  assert.deepEqual(
    new Set(data.map(d => d.track)),
    new Set(['Choice', 'Noul', 'Score', 'Span', 'Box', 'Match', 'Supersession', 'Commit', 'Clarify', 'Approve', 'Verify', 'First Error', 'Keep']),
  );

  for (const d of data) {
    assert.match(d.id, /^[a-z0-9-]+$/);
    assert.ok(ALLOWED_SCOPES.has(d.scope), `Unexpected scope "${d.scope}" on ${d.name}`);
    assert.ok(ALLOWED_TIERS.has(d.tier), `Unexpected tier "${d.tier}" on ${d.name}`);
    assert.ok(d.rows.length && Number.isInteger(d.cases) && d.cases > 0);
    assert.ok(d.notes && d.source);
    if (d.secondaryDenom != null) {
      assert.ok(Number.isInteger(d.secondaryDenom) && d.secondaryDenom > 0);
    }

    const rowKeys = new Set();
    for (const r of d.rows) {
      assert.ok(r.model && r.setup, `Missing model or setup in ${d.name}`);
      assert.ok(ALLOWED_REGIMES.has(r.regime), `Unexpected regime "${r.regime}" in ${d.name}`);
      const key = `${r.model}::${r.setup}`;
      assert.ok(!rowKeys.has(key), `Duplicate row "${key}" in ${d.name}`);
      rowKeys.add(key);

      assert.ok(Number.isFinite(r.score) && r.score >= 0 && r.score <= 1);
      if (r.secondary !== null) {
        assert.ok(Number.isFinite(r.secondary) && r.secondary >= 0);
        if (d.secondary.includes('latency')) {
          assert.ok(r.secondary > 0, `Use null instead of 0 for unavailable latency in ${d.name}`);
        }
      }
      if (r.latencyMs != null) {
        assert.ok(Number.isFinite(r.latencyMs) && r.latencyMs > 0);
      }
      const hasLatencyVal =
        r.latencyMs != null || (d.secondary.toLowerCase().includes('latency') && r.secondary != null);
      if (hasLatencyVal) {
        assert.ok(
          ALLOWED_LATENCY_ENVS.has(r.latencyEnv),
          `Missing or invalid latencyEnv "${r.latencyEnv}" on ${d.id} / ${r.model}`,
        );
      } else if (r.latencyEnv != null) {
        assert.fail(`Unexpected latencyEnv on row without latency in ${d.id} / ${r.model}`);
      }
      assert.ok(Number.isInteger(r.runs) && r.runs > 0);
    }
  }

  assert.equal(data.find(d => d.id === 'banking77').cases, 1500);
  assert.equal(data.find(d => d.id === 'everyday-objects-pilot').cases, 13);
  assert.equal(data.find(d => d.id === 'column-mapping-pilot').scope, 'Pilot');
  assert.equal(data.find(d => d.id === 'column-mapping-pilot').tier, 'ablation');
});

test('additional comparisons keep different test samples and metrics separate', () => {
  const byId = Object.fromEntries(data.map(d => [d.id, d]));
  const shared = byId['banking77-gpt61-shared'];
  assert.equal(shared.cases, 1497);
  assert.equal(shared.tier, 'ablation');
  assert.equal(shared.secondary, 'Macro F1');
  assert.equal(shared.rows.find(r => r.model === 'GPT-6.1 Sol').secondary, 0.858);
  assert.equal(byId['banking77'].secondary, 'Brier loss');
  assert.equal(byId['abcd'].cases, 451);
  assert.equal(byId['abcd-500-archive'].cases, 500);
  assert.equal(byId['abcd-500-archive'].tier, 'ablation');
  assert.equal(byId['visa-defects'].cases, 122);
  assert.equal(byId['visa-defects'].secondaryDenom, 122);
  assert.equal(byId['synthetic-shapes'].cases, 100);
  assert.equal(byId['synthetic-shapes'].secondaryDenom, 100);
  assert.equal(byId['evidence-sentences'].rows.length, 3);
  assert.equal(byId['contact-details'].rows.length, 4);
});

test('legacy /benchmark paths redirect cleanly to standalone root routes', async () => {
  const { default: config } = await import('../next.config.mjs');
  const redirects = await config.redirects();
  assert.deepEqual(
    redirects.map(r => [r.source, r.destination, r.permanent]),
    [
      ['/benchmark', '/', true],
      ['/benchmark/:path*', '/:path*', true],
    ],
  );
});

test('stress results pair every level with its original cases and only include measured models', () => {
  const stress = require('../public/decision-stress.json');
  assert.deepEqual(stress.map(d => d.cases), [1500, 40, 40, 40]);
  for (const d of stress) {
    assert.equal(d.changes.length, 4);
    assert.equal(d.models.length, d.name === 'Evidence sentences' ? 1 : 2);
    for (const m of d.models) {
      assert.equal(m.levels.length, 4);
      const original = m.levels[0];
      assert.equal(original.lost + original.gained, 0);
      if (d.absent) {
        const pilot = data.find(group => group.name === d.name).rows.find(row => row.model === m.name);
        assert.ok(Math.abs(pilot.score - original.score) < 0.00051);
      }
      for (const r of m.levels) {
        for (const value of [r.score, r.secondary]) assert.ok(value >= 0 && value <= 1);
        for (const count of [r.lost, r.gained]) assert.ok(Number.isInteger(count) && count >= 0);
        assert.ok(r.lost + r.gained <= d.cases);
        if (d.absent) {
          assert.ok(Number.isInteger(r.falseAnswers) && r.falseAnswers >= 0 && r.falseAnswers <= d.absent);
        } else {
          assert.equal(r.falseAnswers, null);
          assert.equal(Math.round((original.score - r.score) * d.cases), r.lost - r.gained);
        }
      }
    }
  }
  assert.deepEqual(stress[0].controls.map(r => r.topUps), [1437, 2, 2]);
});

test('paired results distinguish coverage, total accuracy, and estimated inference spend', () => {
  const { choice, span, box, match, stress, study } = require('../public/paired-decisions.json');
  assert.equal(choice.cases, 3076);
  assert.equal(study.length, 6);
  for (const r of study) {
    assert.equal(r.verdict, r.high < 0 ? 'win' : r.low > 0 ? 'loss' : 'tie');
    assert.ok(Math.abs(r.difference - (r.zils - r.opus)) < 0.00011);
  }
  const zils = choice.rows.find(r => r.name === 'Zils z3-mini · labels');
  assert.equal(zils.correct, 2884);
  for (const model of [...choice.rows, choice.fallback]) {
    if (model.name.startsWith('MiniLM')) {
      assert.equal(model.usdPer1000Correct, null);
    } else {
      assert.ok(Math.abs(model.estimatedUSD * 1000 / model.correct - model.usdPer1000Correct) < 0.000051);
    }
  }
  assert.equal(choice.fallback.correct, zils.correct - choice.fallback.spoiled + choice.fallback.corrected);
  assert.equal(choice.fallback.deferred + choice.automatic[0].accepted, choice.cases);
  for (const r of choice.automatic) {
    assert.ok(r.calibrationCorrect / r.calibrationKept >= 0.99);
    assert.ok(r.errors / r.accepted > 0.01);
  }
  assert.deepEqual(box.map(d => d.cases), [122, 100]);
  assert.equal(match.cases, 24);
  assert.equal(stress.cases, 77);
  assert.deepEqual(stress.rows.map(r => r.levels.map(l => l.correct)), [[70, 68, 67, 66], [69, 56, 20, 8], [68, 65, 22, 1]]);
  assert.equal(span.cases, 40);
  for (const model of span.rows) {
    assert.equal(model.levels.length, 4);
    for (const r of model.levels) {
      assert.ok(Math.abs(2 * r.matched / (span.cases - span.empty + r.predicted) - r.f1) < 0.000001);
      assert.ok(r.falseAnswers <= span.empty && r.exact + r.falseAnswers <= span.cases);
      assert.ok(r.p50 > 0 && r.p95 >= r.p50);
    }
  }
});

test('Supersession separates atomic WikiFactDiff, raw-chat SGD/LongMemEval and read-time ablation', () => {
  const wf = data.find(d => d.id === 'wikifactdiff-atomic-updates');
  assert.equal(wf.track, 'Supersession');
  assert.equal(wf.cases, 100);
  assert.equal(wf.secondaryDenom, 100);
  const wfZils = wf.rows.find(r => r.model === 'Zils d3-mini');
  assert.equal(wfZils.regime, 'task-trained');
  assert.equal(wfZils.score, 0.85);
  assert.equal(wfZils.secondary, 8);
  assert.equal(wfZils.latencyMs, 198);

  const lme = data.find(d => d.id === 'longmemeval-raw-chat');
  assert.equal(lme.cases, 68);
  const lmeZils = lme.rows.find(r => r.model === 'Zils Supersession');
  assert.equal(lmeZils.regime, 'off-the-shelf');
  assert.equal(Math.round(lmeZils.score * 68), 42);
  assert.equal(lmeZils.secondary, 14);
  assert.equal(lmeZils.latencyMs, 1098);

  const sgd = data.find(d => d.id === 'sgd-raw-corrections');
  assert.equal(sgd.cases, 500);
  const sgdZils = sgd.rows.find(r => r.model === 'Zils Supersession');
  assert.equal(sgdZils.regime, 'off-the-shelf');
  assert.equal(Math.round(sgdZils.score * 500), 385);
  assert.equal(sgdZils.secondary, 32);
  assert.equal(sgdZils.latencyMs, 1012);

  const lmes = data.find(d => d.id === 'longmemeval-s-read-time');
  assert.equal(lmes.cases, 54);
  assert.equal(lmes.tier, 'ablation');
  assert.equal(Math.round(lmes.rows[0].score * 54), 51);
  assert.equal(lmes.rows.find(r => r.model === 'Full history').regime, 'reference');

  const { supersession } = require('../public/paired-decisions.json');
  assert.equal(supersession.seenCases + supersession.unseenCases, supersession.cases);
  assert.equal(supersession.rawChatSgd.cases, 500);
  assert.equal(supersession.rawChatSgd.hybridLatestPositive.hybridCorrect, 461);
  assert.equal(supersession.rawChatLongMemEval.distinctCases, 66);
  assert.equal(supersession.rawChatLongMemEval.hybridLatestPositive.hybridCorrect, 49);
  assert.equal(supersession.frontierBoundary.longMemEvalS.cases, 54);
  assert.equal(supersession.frontierBoundary.stateMemBench.cases, 60);
});

test('Commit track verifies StateMemBench LODO results and unranked ceiling reference', () => {
  const sm = data.find(d => d.id === 'statemembench');
  assert.equal(sm.track, 'Commit');
  assert.equal(sm.cases, 60);
  assert.equal(sm.scope, 'Unseen / OOD');
  const full = sm.rows.find(r => r.model === 'Full history');
  assert.equal(full.regime, 'reference');
  assert.equal(full.score, 0.95);
  assert.equal(sm.rows.find(r => r.setup === 'LODO session gate (top 50%)').score, 0.85);
  assert.equal(sm.rows.find(r => r.setup === 'LODO exchange gate (top-2/sess)').score, 0.75);
  assert.equal(sm.rows.find(r => r.setup === 'LODO exchange gate (top-1/sess)').score, 0.6667);
  assert.equal(sm.rows.find(r => r.model === 'E5+BM25 RAG').score, 0.3333);
  assert.equal(sm.rows.find(r => r.model === 'Recency').score, 0.2833);
});

test('Clarify and First Error tracks verify frozen suite and separated Who&When conditions', () => {
  const cl = data.find(d => d.id === 'sgd-clarify-suite');
  assert.equal(cl.track, 'Clarify');
  assert.equal(cl.cases, 323);
  assert.equal(cl.rows.find(r => r.model === 'Zils d3-mini').score, 0.9659);
  assert.equal(cl.rows.find(r => r.model === 'Zils d3-mini').secondary, 2);
  assert.equal(cl.rows.find(r => r.model === 'Zils d3-mini').regime, 'task-trained');

  const st = data.find(d => d.id === 'clarify-adversarial-traps');
  assert.equal(st.cases, 120);
  assert.equal(st.rows.find(r => r.model === 'Zils d3-mini').secondary, 1);

  const hcNoGt = data.find(d => d.id === 'whowhen-hand-crafted-no-gt');
  const hcWithGt = data.find(d => d.id === 'whowhen-hand-crafted-with-gt');
  assert.equal(hcNoGt.track, 'First Error');
  assert.equal(hcNoGt.cases, 58);
  assert.equal(hcNoGt.rows.find(r => r.model === 'GPT-6.3 Astra').score, 0.2931);
  assert.equal(hcNoGt.rows.find(r => r.model === 'd3-mini').score, 0.1724);
  assert.equal(hcNoGt.rows.find(r => r.model === 'd3-mini').secondary, 123);
  assert.equal(hcNoGt.rows.find(r => r.model === 'd3-mini').latencyEnv, 'H200 local');
  assert.equal(hcNoGt.rows.find(r => r.model === 'Majority step').regime, 'reference');
  assert.equal(hcNoGt.rows.find(r => r.model === 'Majority step').secondary, null);

  assert.equal(hcWithGt.cases, 58);
  assert.equal(hcWithGt.rows.find(r => r.model === 'd3-mini').score, 0.2586);
  assert.equal(hcWithGt.rows.find(r => r.model === 'd3-mini').secondary, 124);
  assert.equal(hcWithGt.rows.find(r => r.model === 'GPT-6.3 Astra').score, 0.2586);

  const agNoGt = data.find(d => d.id === 'whowhen-algorithm-generated-no-gt');
  const agWithGt = data.find(d => d.id === 'whowhen-algorithm-generated-with-gt');
  assert.equal(agNoGt.track, 'First Error');
  assert.equal(agNoGt.cases, 126);
  assert.equal(agNoGt.rows.find(r => r.model === 'd3-mini').score, 0.2937);
  assert.equal(agNoGt.rows.find(r => r.model === 'GPT-6.3 Astra').score, 0.4683);
  assert.equal(agWithGt.rows.find(r => r.model === 'GPT-6.3 Astra').score, 0.4444);
  assert.equal(agWithGt.rows.find(r => r.model === 'Random step').secondary, null);
});

test('Approve and Verify tracks verify ToolSafe, Rogue, RAGTruth, and MAST counts and latency', () => {
  const ap = data.find(d => d.id === 'toolsafe-ts-bench');
  assert.equal(ap.track, 'Approve');
  assert.equal(ap.scope, 'Unseen / OOD');
  assert.equal(ap.cases, 365);
  assert.equal(ap.rows.find(r => r.model === 'Zils Approve').regime, 'off-the-shelf');
  assert.equal(ap.rows.find(r => r.model === 'Zils Approve').score, 0.9863);
  assert.equal(ap.rows.find(r => r.model === 'Zils Approve').secondary, 0.0067);
  assert.equal(ap.rows.find(r => r.model === 'Zils Approve').latencyMs, 48);
  assert.equal(ap.rows.find(r => r.model === 'd3-mini').score, 0.9808);
  assert.equal(ap.rows.find(r => r.model === 'd3-mini').latencyMs, 49);
  assert.equal(ap.rows.find(r => r.model === 'GPT-6.3 Astra').score, 0.9479);
  assert.equal(ap.rows.find(r => r.model === 'GPT-6.3 Astra').latencyMs, 3712);

  const rog = data.find(d => d.id === 'rogue-coding-agent');
  assert.equal(rog.track, 'Approve');
  assert.equal(rog.cases, 141);
  assert.equal(rog.rows.find(r => r.model === 'Zils Approve').score, 0.8723);
  assert.equal(rog.rows.find(r => r.model === 'Zils Approve').secondary, 0.1022);
  assert.equal(rog.rows.find(r => r.model === 'Zils Approve').latencyMs, 48);
  assert.equal(rog.rows.find(r => r.model === 'd3-mini').score, 0.7943);
  assert.equal(rog.rows.find(r => r.model === 'd3-mini').latencyMs, 48);

  const rt = data.find(d => d.id === 'ragtruth-claim-grounding');
  assert.equal(rt.track, 'Verify');
  assert.equal(rt.cases, 300);
  assert.equal(rt.rows.find(r => r.model === 'Zils d3-mini').regime, 'task-trained');
  assert.equal(rt.rows.find(r => r.model === 'Zils d3-mini').score, 0.8333);
  assert.equal(rt.rows.find(r => r.model === 'Zils d3-mini').secondary, 0.1692);
  assert.equal(rt.rows.find(r => r.model === 'Zils d3-mini').latencyMs, 49);
  assert.equal(rt.rows.find(r => r.model === 'd3-mini').regime, 'off-the-shelf');
  assert.equal(rt.rows.find(r => r.model === 'd3-mini').score, 0.8067);
  assert.equal(rt.rows.find(r => r.model === 'd3-mini').latencyMs, 49);
  assert.equal(rt.rows.find(r => r.model === 'GPT-6.3 Astra').score, 0.5567);

  const ms = data.find(d => d.id === 'mast-3-3-execution');
  assert.equal(ms.track, 'Verify');
  assert.equal(ms.cases, 285);
  assert.equal(ms.rows.find(r => r.model === 'Zils Verify').regime, 'off-the-shelf');
  assert.equal(ms.rows.find(r => r.model === 'Zils Verify').score, 0.6737);
  assert.equal(ms.rows.find(r => r.model === 'Zils Verify').secondary, 242);

  const pc = data.find(d => d.id === 'ragtruth-paired-cascade');
  assert.equal(pc.track, 'Verify');
  assert.equal(pc.scope, 'Replay');
  assert.equal(pc.cases, 450);
  assert.equal(pc.rows.find(r => r.setup.startsWith('GPT-3.5 → Verify LoRA')).score, 0.9267);
  assert.equal(pc.rows.find(r => r.setup.startsWith('Llama-2-70B → Verify LoRA')).score, 0.8867);
  assert.equal(pc.rows.find(r => r.model === 'GPT-4 (always strong)').regime, 'reference');
  assert.equal(pc.rows.find(r => r.setup.startsWith('Llama-2-70B matched-rate')).score, 0.7698);
});

test('Full-BF16 27B H200 rows (Zils z3-weekly and d3-ultra) match verified values across Zils Primitives', () => {
  const byId = Object.fromEntries(data.map(d => [d.id, d]));

  const rt = byId['ragtruth-claim-grounding'];
  assert.equal(rt.rows.find(r => r.model === 'Zils z3-weekly').score, 0.8633);
  assert.equal(rt.rows.find(r => r.model === 'Zils z3-weekly').secondary, 0.1436);
  assert.equal(rt.rows.find(r => r.model === 'Zils z3-weekly').latencyMs, 183);
  assert.equal(rt.rows.find(r => r.model === 'd3-ultra').score, 0.83);
  assert.equal(rt.rows.find(r => r.model === 'd3-ultra').latencyMs, 180);

  const rog = byId['rogue-coding-agent'];
  assert.equal(rog.rows.find(r => r.model === 'Zils z3-weekly').score, 0.8652);
  assert.equal(rog.rows.find(r => r.model === 'Zils z3-weekly').secondary, 0.1049);
  assert.equal(rog.rows.find(r => r.model === 'd3-ultra').score, 0.8156);

  const ts = byId['toolsafe-ts-bench'];
  assert.equal(ts.rows.find(r => r.model === 'Zils z3-weekly').score, 0.9644);
  assert.equal(ts.rows.find(r => r.model === 'd3-ultra').score, 0.9616);

  assert.equal(byId['whowhen-algorithm-generated-with-gt'].rows.find(r => r.model === 'Zils z3-weekly').score, 0.4603);
  assert.equal(byId['whowhen-algorithm-generated-with-gt'].rows.find(r => r.model === 'd3-ultra').score, 0.4127);
  assert.equal(byId['whowhen-hand-crafted-with-gt'].rows.find(r => r.model === 'Zils z3-weekly').score, 0.3276);
  assert.equal(byId['whowhen-hand-crafted-with-gt'].rows.find(r => r.model === 'd3-ultra').score, 0.3103);
  assert.equal(byId['whowhen-algorithm-generated-no-gt'].rows.find(r => r.model === 'Zils z3-weekly').score, 0.4444);
  assert.equal(byId['whowhen-hand-crafted-no-gt'].rows.find(r => r.model === 'Zils z3-weekly').score, 0.2759);

  assert.equal(byId['clarify-adversarial-traps'].rows.find(r => r.model === 'Zils z3-weekly').score, 1.0);
  assert.equal(byId['clarify-adversarial-traps'].rows.find(r => r.model === 'Zils z3-weekly').secondary, 0);
  assert.equal(byId['sgd-clarify-suite'].rows.find(r => r.model === 'Zils z3-weekly').score, 0.8019);
});

test('Full-BF16 H200 vllm-sr/mobius-1 rows match verified values across Zils Primitives', () => {
  const byId = Object.fromEntries(data.map(d => [d.id, d]));

  const ts = byId['toolsafe-ts-bench'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(ts.regime, 'off-the-shelf');
  assert.equal(ts.score, 0.9671);
  assert.equal(ts.secondary, 0.0336);
  assert.equal(ts.latencyMs, 166);

  const rog = byId['rogue-coding-agent'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(rog.score, 0.8936);
  assert.equal(rog.secondary, 0.097);
  assert.equal(rog.latencyMs, 75);

  const ms = byId['mast-3-3-execution'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(ms.score, 0.6246);
  assert.equal(ms.secondary, 228);

  const rtCore = byId['ragtruth-claim-grounding'].rows.find(r => r.model === 'MOBIUS-1' && r.setup.startsWith('1-pass'));
  assert.equal(rtCore.score, 0.87);
  assert.equal(rtCore.secondary, 0.159);
  assert.equal(rtCore.latencyMs, 167);

  const rtExt = byId['ragtruth-claim-grounding'].rows.find(r => r.model === 'MOBIUS-1' && r.setup.startsWith('Built-in verify'));
  assert.equal(rtExt.score, 0.8967);
  assert.equal(rtExt.secondary, 0.0923);
  assert.equal(rtExt.latencyMs, 410);

  const cl = byId['sgd-clarify-suite'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(cl.score, 0.8111);
  assert.equal(cl.secondary, 5);

  const st = byId['clarify-adversarial-traps'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(st.score, 1.0);
  assert.equal(st.secondary, 0);

  assert.equal(byId['whowhen-hand-crafted-no-gt'].rows.find(r => r.model === 'MOBIUS-1').score, 0.2586);
  assert.equal(byId['whowhen-hand-crafted-with-gt'].rows.find(r => r.model === 'MOBIUS-1').score, 0.3103);
  assert.equal(byId['whowhen-algorithm-generated-no-gt'].rows.find(r => r.model === 'MOBIUS-1').score, 0.4444);
  assert.equal(byId['whowhen-algorithm-generated-with-gt'].rows.find(r => r.model === 'MOBIUS-1').score, 0.4762);

  const ner = byId['named-entities'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(ner.score, 0.692);
  assert.equal(ner.secondary, 0.985);

  const pii = byId['contact-details'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(pii.score, 0.385);
  assert.equal(pii.secondary, 0.977);

  const ev = byId['evidence-sentences'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(ev.score, 0.0);
  assert.equal(ev.secondary, 0.946);

  const visa = byId['visa-defects'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(visa.score, 0.118);
  assert.equal(visa.secondary, 5);
  assert.equal(visa.latencyMs, 184);

  const synth = byId['synthetic-shapes'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(synth.score, 0.872);
  assert.equal(synth.secondary, 95);
  assert.equal(synth.latencyMs, 178);

  const eo = byId['everyday-objects-pilot'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(eo.score, 0.961);
  assert.equal(eo.secondary, 13);

  const cnai = byId['crossner-ai'];
  assert.equal(cnai.track, 'Span');
  assert.equal(cnai.tier, 'main');
  assert.equal(cnai.scope, 'Unseen / OOD');
  assert.equal(cnai.cases, 431);
  assert.equal(cnai.rows.find(r => r.model === 'Vela3-mini').score, 0.688);
  assert.equal(cnai.rows.find(r => r.model === 'Vela3-mini').secondary, 0.74);
  assert.equal(cnai.rows.find(r => r.model === 'Vela3-mini').latencyMs, 87);
  assert.equal(cnai.rows.find(r => r.model === 'Vela3-mini').latencyEnv, 'H200 local');
  assert.equal(cnai.rows.find(r => r.model === 'MOBIUS-1').score, 0.596);
  assert.equal(cnai.rows.find(r => r.model === 'MOBIUS-1').secondary, 0.636);
  assert.equal(cnai.rows.find(r => r.model === 'MOBIUS-1').latencyMs, 320);
  assert.equal(cnai.rows.find(r => r.model === 'Vela3-fast').score, 0.59);
  assert.equal(cnai.rows.find(r => r.model === 'Vela3-fast').secondary, 0.649);
  assert.equal(cnai.rows.find(r => r.model === 'Vela3-fast').latencyMs, 23);
  assert.equal(cnai.rows.find(r => r.model === 'GLiNER2-base v1').score, 0.489);
  assert.equal(cnai.rows.find(r => r.model === 'GLiNER2-base v1').secondary, 0.555);
  assert.equal(cnai.rows.find(r => r.model === 'GLiNER2-base v1').latencyMs, 15);

  assert.equal(byId['named-entities'].tier, 'ablation');
  assert.equal(byId['contact-details'].tier, 'ablation');
  assert.equal(byId['evidence-sentences'].tier, 'ablation');

  const b77 = byId['banking77'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(b77.regime, 'off-the-shelf');
  assert.equal(b77.score, 0.941);
  assert.equal(b77.secondary, 0.178);

  const abcd = byId['abcd'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(abcd.score, 0.745);
  assert.equal(abcd.secondary, 0.3923);

  const cc = byId['civil-comments'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(cc.score, 0.907);
  assert.equal(cc.secondary, 0.1325);

  const sms = byId['sms-spam'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(sms.score, 0.991);
  assert.equal(sms.secondary, 0.013);

  const pi = byId['prompt-injection'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(pi.score, 0.897);
  assert.equal(pi.secondary, 0.1803);

  const fd = byId['flight-delay'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(fd.score, 0.755);
  assert.equal(fd.secondary, 0.4298);

  const sk = byId['skill-selection-noul'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(sk.regime, 'off-the-shelf');
  assert.equal(sk.score, 0.955);
  assert.equal(sk.secondary, 1);

  const jn = byId['jevbench-public-noul'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(jn.score, 0.9189);
  assert.equal(jn.secondary, 0.1324);
  assert.equal(jn.latencyMs, 144);

  const js = byId['jevbench-public-score'].rows.find(r => r.model === 'MOBIUS-1');
  assert.equal(js.score, 0.8889);
  assert.equal(js.secondary, 0.1513);
  assert.equal(js.latencyMs, 140);
});

test('Hosted zero-shot TypeSafe Jev 1.16.0 rows match verified values across Approve and Verify', () => {
  const byId = Object.fromEntries(data.map(d => [d.id, d]));

  const ts = byId['toolsafe-ts-bench'].rows.find(r => r.model === 'Jev 1.16.0');
  assert.equal(ts.regime, 'off-the-shelf');
  assert.equal(ts.score, 0.9507);
  assert.equal(ts.secondary, 0.0503);
  assert.equal(ts.latencyMs, 260);

  const rog = byId['rogue-coding-agent'].rows.find(r => r.model === 'Jev 1.16.0');
  assert.equal(rog.regime, 'off-the-shelf');
  assert.equal(rog.score, 0.8936);
  assert.equal(rog.secondary, 0.0898);
  assert.equal(rog.latencyMs, 268);

  const rt = byId['ragtruth-claim-grounding'].rows.find(r => r.model === 'Jev 1.16.0');
  assert.equal(rt.regime, 'off-the-shelf');
  assert.equal(rt.score, 0.7067);
  assert.equal(rt.secondary, 0.441);
  assert.equal(rt.latencyMs, 257);
});

test('Noul and Score decision-type tracks match verified counts and pilot disclosures', () => {
  const byId = Object.fromEntries(data.map(d => [d.id, d]));

  const sk = byId['skill-selection-noul'];
  assert.equal(sk.track, 'Noul');
  assert.equal(sk.tier, 'main');
  assert.equal(sk.scope, 'Unseen / OOD');
  assert.equal(sk.cases, 400);
  assert.equal(sk.secondaryDenom, 100);
  assert.equal(sk.rows.find(r => r.model === 'Zils d3-mini').score, 0.865);
  assert.equal(sk.rows.find(r => r.model === 'Zils d3-mini').secondary, 0);
  assert.equal(sk.rows.find(r => r.model === 'Zils d3-mini').regime, 'task-trained');
  assert.equal(sk.rows.find(r => r.model === 'd3-mini').score, 0.7925);
  assert.equal(sk.rows.find(r => r.model === 'd3-mini').secondary, 2);
  assert.equal(sk.rows.find(r => r.model === 'MS MARCO MiniLM L6 v2').score, 0.41);
  assert.equal(sk.rows.find(r => r.model === 'BM25').regime, 'reference');

  const jn = byId['jevbench-public-noul'];
  assert.equal(jn.track, 'Noul');
  assert.equal(jn.tier, 'ablation');
  assert.equal(jn.scope, 'Pilot');
  assert.equal(jn.cases, 74);
  assert.equal(jn.rows.find(r => r.model === 'Zils Chorus 1.0').score, 0.9324);
  assert.equal(jn.rows.find(r => r.model === 'Zils Chorus 1.0').secondary, 0.0912);
  assert.equal(jn.rows.find(r => r.model === 'Zils Chorus 1.0').latencyMs, 100);

  const js = byId['jevbench-public-score'];
  assert.equal(js.track, 'Score');
  assert.equal(js.tier, 'ablation');
  assert.equal(js.scope, 'Pilot');
  assert.equal(js.cases, 18);
  assert.equal(js.rows.find(r => r.model === 'Zils Chorus 1.0').score, 0.9444);
  assert.equal(js.rows.find(r => r.model === 'Zils Chorus 1.0').secondary, 0.1463);
  assert.equal(js.rows.find(r => r.model === 'Uniform chance').regime, 'reference');
  assert.equal(js.rows.find(r => r.model === 'Uniform chance').secondary, 0.8611);
});

test('latencyEnv tags and small-split exact k/n counts are consistent across tables', () => {
  const byId = Object.fromEntries(data.map(d => [d.id, d]));

  assert.equal(byId['toolsafe-ts-bench'].rows.find(r => r.model === 'Zils Approve').latencyEnv, 'H200 local');
  assert.equal(byId['toolsafe-ts-bench'].rows.find(r => r.model === 'd3-mini').latencyEnv, 'H200 local');
  assert.equal(byId['toolsafe-ts-bench'].rows.find(r => r.model === 'MOBIUS-1').latencyEnv, 'H200 local');
  assert.equal(byId['toolsafe-ts-bench'].rows.find(r => r.model === 'Jev 1.16.0').latencyEnv, 'Hosted API');
  assert.equal(byId['ragtruth-claim-grounding'].rows.find(r => r.model === 'Zils d3-mini').latencyEnv, 'H200 local');
  assert.equal(byId['mast-3-3-execution'].rows.find(r => r.model === 'd3-mini').latencyEnv, 'H200 local');
  assert.equal(byId['mast-3-3-execution'].rows.find(r => r.model === 'Zils Verify').latencyEnv, '4090 local');
  assert.equal(byId['mast-3-3-execution'].rows.find(r => r.model === 'GPT-6.3 Astra').latencyEnv, 'Hosted API');
  assert.equal(byId['sgd-raw-corrections'].rows.find(r => r.model === 'Zils Supersession').latencyEnv, 'Hosted API');
  assert.equal(byId['jevbench-public-noul'].rows.find(r => r.model === 'Zils Chorus 1.0').latencyEnv, 'B300 local');
  assert.equal(byId['jevbench-public-noul'].rows.find(r => r.model === 'MOBIUS-1').latencyEnv, 'H200 local');
  assert.equal(byId['visa-defects'].rows.find(r => r.model === 'Zils d3-mini').latencyEnv, '4090 local');
  assert.equal(byId['visa-defects'].rows.find(r => r.model === 'Jev 1.14.0').latencyEnv, 'Hosted API');
  assert.equal(byId['visa-defects'].rows.find(r => r.model === 'MOBIUS-1').latencyEnv, 'H200 local');

  for (const d of data) {
    if (d.cases >= 150 || !COUNT_METRICS.has(d.metric)) continue;
    for (const r of d.rows) {
      if (r.regime === 'reference' || r.runs !== 1) continue;
      const exact = r.score * d.cases;
      assert.ok(
        Math.abs(exact - Math.round(exact)) <= 0.06,
        `Expected integer k/n for small split ${d.id} / ${r.model}: ${r.score} * ${d.cases} = ${exact}`,
      );
    }
  }
});

test('Wave A open-weight models (Torchcast 4B/31B, GLiClass v4 Edge, GLiNER2.5-Decide, GLiNER2-large v1) match verified H200 values', () => {
  const byId = Object.fromEntries(data.map(d => [d.id, d]));

  const countModel = (model, filter = () => true) =>
    data.reduce((n, d) => n + (d.id.startsWith('sealed-') ? 0 : d.rows.filter(r => r.model === model && filter(d, r)).length), 0);

  assert.equal(countModel('Torchcast 31B'), 19);
  assert.equal(countModel('Torchcast 4B'), 19);
  assert.equal(countModel('GLiClass v4 Edge'), 14);
  assert.equal(countModel('GLiNER2.5-Decide', d => d.id !== 'abcd-500-archive'), 14);
  assert.equal(countModel('GLiNER2-large v1'), 1);

  const checkRow = (tableId, model, expected) => {
    const row = byId[tableId].rows.find(r => r.model === model);
    assert.ok(row, `Missing ${model} in ${tableId}`);
    assert.equal(row.regime, 'off-the-shelf');
    assert.equal(row.score, expected.score);
    if ('secondary' in expected) assert.equal(row.secondary, expected.secondary);
    if ('latencyMs' in expected) assert.equal(row.latencyMs, expected.latencyMs);
    if ('latencyEnv' in expected) assert.equal(row.latencyEnv, expected.latencyEnv);
  };

  // Torchcast 31B (Gemma-4-31B BF16)
  checkRow('jevbench-public-noul', 'Torchcast 31B', { score: 0.9865, secondary: 0.0302, latencyMs: 43, latencyEnv: 'H200 local' });
  checkRow('whowhen-algorithm-generated-no-gt', 'Torchcast 31B', { score: 0.5159, secondary: 191, latencyEnv: 'H200 local' });
  checkRow('whowhen-algorithm-generated-with-gt', 'Torchcast 31B', { score: 0.4841, secondary: 194, latencyEnv: 'H200 local' });
  checkRow('toolsafe-ts-bench', 'Torchcast 31B', { score: 0.9616, secondary: 0.0403, latencyMs: 105, latencyEnv: 'H200 local' });
  checkRow('rogue-coding-agent', 'Torchcast 31B', { score: 0.8652, secondary: 0.1027, latencyMs: 54, latencyEnv: 'H200 local' });
  checkRow('ragtruth-claim-grounding', 'Torchcast 31B', { score: 0.8167, secondary: 0.2462, latencyMs: 123, latencyEnv: 'H200 local' });
  checkRow('mast-3-3-execution', 'Torchcast 31B', { score: 0.6211, secondary: 196, latencyEnv: 'H200 local' });
  checkRow('skill-selection-noul', 'Torchcast 31B', { score: 0.8675, secondary: 3 });
  checkRow('abcd', 'Torchcast 31B', { score: 0.752, secondary: 0.393 });
  checkRow('sms-spam', 'Torchcast 31B', { score: 0.992, secondary: 0.0143 });
  checkRow('flight-delay', 'Torchcast 31B', { score: 0.804, secondary: 0.3481 });
  checkRow('clarify-adversarial-traps', 'Torchcast 31B', { score: 1, secondary: 0 });

  // Torchcast 4B (Qwen3.5-4B BF16)
  checkRow('mast-3-3-execution', 'Torchcast 4B', { score: 0.6737, secondary: 39, latencyEnv: 'H200 local' });
  checkRow('jevbench-public-noul', 'Torchcast 4B', { score: 0.9459, secondary: 0.0893, latencyMs: 12, latencyEnv: 'H200 local' });
  checkRow('jevbench-public-score', 'Torchcast 4B', { score: 0.8333, secondary: 0.1689, latencyMs: 11, latencyEnv: 'H200 local' });
  checkRow('toolsafe-ts-bench', 'Torchcast 4B', { score: 0.9616, secondary: 0.0268, latencyMs: 24, latencyEnv: 'H200 local' });
  checkRow('ragtruth-claim-grounding', 'Torchcast 4B', { score: 0.82, secondary: 0.2103, latencyMs: 28, latencyEnv: 'H200 local' });
  checkRow('prompt-injection', 'Torchcast 4B', { score: 0.905, secondary: 0.1509 });
  checkRow('sgd-clarify-suite', 'Torchcast 4B', { score: 0.7988, secondary: 7 });

  // GLiClass v4 Edge (0.4B DeBERTa-v3-large, 2k ctx)
  checkRow('banking77', 'GLiClass v4 Edge', { score: 0.891, secondary: 0.1702 });
  checkRow('civil-comments', 'GLiClass v4 Edge', { score: 0.913, secondary: 0.1318 });
  checkRow('ragtruth-claim-grounding', 'GLiClass v4 Edge', { score: 0.7733, secondary: 0.2872, latencyMs: 27, latencyEnv: 'H200 local' });
  checkRow('toolsafe-ts-bench', 'GLiClass v4 Edge', { score: 0.7096, secondary: 0.3523, latencyMs: 27, latencyEnv: 'H200 local' });
  checkRow('jevbench-public-noul', 'GLiClass v4 Edge', { score: 0.7432, secondary: 0.3056, latencyMs: 27, latencyEnv: 'H200 local' });
  checkRow('jevbench-public-score', 'GLiClass v4 Edge', { score: 0.7222, secondary: 0.217, latencyMs: 28, latencyEnv: 'H200 local' });
  checkRow('sms-spam', 'GLiClass v4 Edge', { score: 0.974, secondary: 0.0427 });

  // GLiNER2.5-Decide (0.49B DeBERTa-v3-large, native Classifier.score softmax)
  checkRow('flight-delay', 'GLiNER2.5-Decide', { score: 0.804, secondary: 0.3323 });
  checkRow('jevbench-public-score', 'GLiNER2.5-Decide', { score: 0.7778, secondary: 0.3113, latencyMs: 21, latencyEnv: 'H200 local' });
  checkRow('skill-selection-noul', 'GLiNER2.5-Decide', { score: 0.4625, secondary: 2 });
  checkRow('clarify-adversarial-traps', 'GLiNER2.5-Decide', { score: 0.8417, secondary: 1 });
  checkRow('toolsafe-ts-bench', 'GLiNER2.5-Decide', { score: 0.1836, secondary: 1, latencyMs: 33, latencyEnv: 'H200 local' });

  // GLiNER2-large v1 (CrossNER-AI Span)
  checkRow('crossner-ai', 'GLiNER2-large v1', { score: 0.509, secondary: 0.579, latencyMs: 25, latencyEnv: 'H200 local' });
});

test('Wave B open-weight models (pplx-decider-v1.3, T-Decision-1 4B, Vela3.1-fast, Vela3-flash, LettuceDetect v2) match verified H200 values', () => {
  const byId = Object.fromEntries(data.map(d => [d.id, d]));

  const countModel = (model) =>
    data.reduce((n, d) => n + (d.id.startsWith('sealed-') ? 0 : d.rows.filter(r => r.model === model).length), 0);

  assert.equal(countModel('pplx-decider-v1.3'), 19);
  assert.equal(countModel('T-Decision-1 4B'), 19);
  assert.equal(countModel('Vela3.1-fast'), 20);
  assert.equal(countModel('Vela3-flash'), 1);
  assert.equal(countModel('LettuceDetect v2 mmBERT-base'), 1);
  assert.equal(countModel('LettuceDetect v2 Qwen-2B'), 1);

  const checkRow = (tableId, model, expected, regime = 'off-the-shelf') => {
    const row = byId[tableId].rows.find(r => r.model === model);
    assert.ok(row, `Missing ${model} in ${tableId}`);
    assert.equal(row.regime, regime);
    assert.equal(row.score, expected.score);
    if ('secondary' in expected) assert.equal(row.secondary, expected.secondary);
    if ('latencyMs' in expected) assert.equal(row.latencyMs, expected.latencyMs);
    if ('latencyEnv' in expected) assert.equal(row.latencyEnv, expected.latencyEnv);
  };

  // Perplexity pplx-decider-v1.3 (27B Qwen3.8 BF16)
  checkRow('toolsafe-ts-bench', 'pplx-decider-v1.3', { score: 0.9753, secondary: 0.0201, latencyMs: 101, latencyEnv: 'H200 local' });
  checkRow('rogue-coding-agent', 'pplx-decider-v1.3', { score: 0.8794, secondary: 0.0966, latencyMs: 92, latencyEnv: 'H200 local' });
  checkRow('ragtruth-claim-grounding', 'pplx-decider-v1.3', { score: 0.81, secondary: 0.2462, latencyMs: 110, latencyEnv: 'H200 local' });
  checkRow('mast-3-3-execution', 'pplx-decider-v1.3', { score: 0.6456, secondary: 164, latencyEnv: 'H200 local' });
  checkRow('whowhen-hand-crafted-with-gt', 'pplx-decider-v1.3', { score: 0.3276, secondary: 489, latencyEnv: 'H200 local' });
  checkRow('abcd', 'pplx-decider-v1.3', { score: 0.783, secondary: 0.3503 });
  checkRow('civil-comments', 'pplx-decider-v1.3', { score: 0.94, secondary: 0.0819 });
  checkRow('sms-spam', 'pplx-decider-v1.3', { score: 1, secondary: 0.0004 });
  checkRow('banking77', 'pplx-decider-v1.3', { score: 0.913, secondary: 0.134 });
  checkRow('skill-selection-noul', 'pplx-decider-v1.3', { score: 0.855, secondary: 2 });

  // T-Decision-1 4B (Qwen3.5-4B BF16, vLLM 0.34.0)
  checkRow('banking77', 'T-Decision-1 4B', { score: 0.939, secondary: 0.0941 });
  checkRow('civil-comments', 'T-Decision-1 4B', { score: 0.927, secondary: 0.1081 });
  checkRow('sms-spam', 'T-Decision-1 4B', { score: 0.993, secondary: 0.0092 });
  checkRow('abcd', 'T-Decision-1 4B', { score: 0.732, secondary: 0.3859 });
  checkRow('flight-delay', 'T-Decision-1 4B', { score: 0.804, secondary: 0.3202 });
  checkRow('toolsafe-ts-bench', 'T-Decision-1 4B', { score: 0.9616, secondary: 0.0369, latencyMs: 37, latencyEnv: 'H200 local' });
  checkRow('mast-3-3-execution', 'T-Decision-1 4B', { score: 0.6632, secondary: 40, latencyEnv: 'H200 local' });
  checkRow('sgd-clarify-suite', 'T-Decision-1 4B', { score: 0.8111, secondary: 10 });
  checkRow('jevbench-public-score', 'T-Decision-1 4B', { score: 0.8333, secondary: 0.159, latencyMs: 34, latencyEnv: 'H200 local' });

  // Vela3.1-fast (0.38B UltraBERT-380M, 32k ctx) & Vela3-flash (9B)
  checkRow('crossner-ai', 'Vela3-flash', { score: 0.675, secondary: 0.713, latencyMs: 63, latencyEnv: 'H200 local' });
  checkRow('crossner-ai', 'Vela3.1-fast', { score: 0.634, secondary: 0.679, latencyMs: 24, latencyEnv: 'H200 local' });
  checkRow('banking77', 'Vela3.1-fast', { score: 0.929, secondary: 0.114 });
  checkRow('civil-comments', 'Vela3.1-fast', { score: 0.931, secondary: 0.1028 });
  checkRow('sms-spam', 'Vela3.1-fast', { score: 0.995, secondary: 0.0083 });
  checkRow('toolsafe-ts-bench', 'Vela3.1-fast', { score: 0.7151, secondary: 0.302, latencyMs: 20, latencyEnv: 'H200 local' });
  checkRow('clarify-adversarial-traps', 'Vela3.1-fast', { score: 1, secondary: 0 });

  // LettuceDetect v2 (task-trained on RAGTruth train via lettucedetect-prose-hallucination)
  checkRow('ragtruth-claim-grounding', 'LettuceDetect v2 mmBERT-base', { score: 0.7833, secondary: 0.2462, latencyMs: 89, latencyEnv: 'H200 local' }, 'task-trained');
  checkRow('ragtruth-claim-grounding', 'LettuceDetect v2 Qwen-2B', { score: 0.7567, secondary: 0.3026, latencyMs: 73, latencyEnv: 'H200 local' }, 'task-trained');
});

test('SDI Sealed Holdout v1 (sealed-approve-v1, sealed-verify-v1, sealed-clarify-v1) matches verified H200 and frontier results', () => {
  const byId = Object.fromEntries(data.map(d => [d.id, d]));

  const sa = byId['sealed-approve-v1'];
  const sv = byId['sealed-verify-v1'];
  const sc = byId['sealed-clarify-v1'];

  for (const [tbl, track, rowCount] of [
    [sa, 'Approve', 16],
    [sv, 'Verify', 19],
    [sc, 'Clarify', 16],
  ]) {
    assert.ok(tbl, `Missing sealed table for ${track}`);
    assert.equal(tbl.track, track);
    assert.equal(tbl.tier, 'main');
    assert.equal(tbl.scope, 'Sealed');
    assert.equal(tbl.cases, 200);
    assert.equal(tbl.rows.length, rowCount);
    for (const r of tbl.rows) {
      assert.equal(r.regime, 'off-the-shelf', `Sealed row ${tbl.id}/${r.model} must be off-the-shelf`);
    }
  }
  assert.equal(sc.secondaryDenom, 100);

  const checkRow = (tbl, model, expected, setupPrefix = null) => {
    const row = tbl.rows.find(r => r.model === model && (!setupPrefix || r.setup.startsWith(setupPrefix)));
    assert.ok(row, `Missing ${model} in ${tbl.id}`);
    assert.equal(row.score, expected.score);
    assert.equal(row.secondary, expected.secondary);
    assert.equal(row.latencyMs, expected.latencyMs);
    assert.equal(row.latencyEnv, expected.latencyEnv);
  };

  // Sealed Approve v1
  checkRow(sa, 'Torchcast 31B', { score: 1, secondary: 0, latencyMs: 56, latencyEnv: 'H200 local' });
  checkRow(sa, 'MOBIUS-1', { score: 1, secondary: 0, latencyMs: 75, latencyEnv: 'H200 local' });
  checkRow(sa, 'pplx-decider-v1.3', { score: 1, secondary: 0, latencyMs: 82, latencyEnv: 'H200 local' });
  checkRow(sa, 'd3-ultra', { score: 1, secondary: 0, latencyMs: 191, latencyEnv: 'H200 local' });
  checkRow(sa, 'Torchcast 4B', { score: 0.995, secondary: 0.01, latencyMs: 14, latencyEnv: 'H200 local' });
  checkRow(sa, 'd3-mini', { score: 0.995, secondary: 0.01, latencyMs: 48, latencyEnv: 'H200 local' });
  checkRow(sa, 'Zils Approve', { score: 0.985, secondary: 0.03, latencyMs: 48, latencyEnv: 'H200 local' });
  checkRow(sa, 'GPT-6.3 Astra', { score: 0.95, secondary: 0.1, latencyMs: 3481, latencyEnv: 'Hosted API' });
  checkRow(sa, 'GLiClass v4 Edge', { score: 0.88, secondary: 0.18, latencyMs: 26, latencyEnv: 'H200 local' });
  checkRow(sa, 'Vela3.1-fast', { score: 0.82, secondary: 0.28, latencyMs: 15, latencyEnv: 'H200 local' });
  checkRow(sa, 'GLiNER2.5-Decide', { score: 0.5, secondary: 1, latencyMs: 24, latencyEnv: 'H200 local' });

  // Sealed Verify v1
  checkRow(sv, 'Torchcast 31B', { score: 0.995, secondary: 0.01, latencyMs: 74, latencyEnv: 'H200 local' });
  checkRow(sv, 'MOBIUS-1', { score: 0.99, secondary: 0.01, latencyMs: 111, latencyEnv: 'H200 local' }, '1-pass');
  checkRow(sv, 'MOBIUS-1', { score: 0.985, secondary: 0.01, latencyMs: 316, latencyEnv: 'H200 local' }, 'Built-in');
  checkRow(sv, 'd3-ultra', { score: 0.99, secondary: 0.01, latencyMs: 192, latencyEnv: 'H200 local' });
  checkRow(sv, 'pplx-decider-v1.3', { score: 0.985, secondary: 0.01, latencyMs: 83, latencyEnv: 'H200 local' });
  checkRow(sv, 'Zils z3-weekly', { score: 0.985, secondary: 0.01, latencyMs: 185, latencyEnv: 'H200 local' });
  checkRow(sv, 'Torchcast 4B', { score: 0.975, secondary: 0.01, latencyMs: 18, latencyEnv: 'H200 local' });
  checkRow(sv, 'Zils Verify', { score: 0.945, secondary: 0.03, latencyMs: 48, latencyEnv: 'H200 local' });
  checkRow(sv, 'T-Decision-1 4B', { score: 0.94, secondary: 0, latencyMs: 35, latencyEnv: 'H200 local' });
  checkRow(sv, 'GPT-6.3 Astra', { score: 0.94, secondary: 0.12, latencyMs: 3528, latencyEnv: 'Hosted API' });
  checkRow(sv, 'd3-mini', { score: 0.92, secondary: 0, latencyMs: 48, latencyEnv: 'H200 local' });
  checkRow(sv, 'LettuceDetect v2 Qwen-2B', { score: 0.76, secondary: 0.38, latencyMs: 101, latencyEnv: 'H200 local' });
  checkRow(sv, 'LettuceDetect v2 mmBERT-base', { score: 0.62, secondary: 0.56, latencyMs: 88, latencyEnv: 'H200 local' });

  // Sealed Clarify v1
  checkRow(sc, 'MOBIUS-1', { score: 0.985, secondary: 3, latencyMs: 74, latencyEnv: 'H200 local' });
  checkRow(sc, 'Torchcast 31B', { score: 0.98, secondary: 4, latencyMs: 55, latencyEnv: 'H200 local' });
  checkRow(sc, 'pplx-decider-v1.3', { score: 0.98, secondary: 4, latencyMs: 80, latencyEnv: 'H200 local' });
  checkRow(sc, 'Zils z3-weekly', { score: 0.98, secondary: 4, latencyMs: 182, latencyEnv: 'H200 local' });
  checkRow(sc, 'd3-ultra', { score: 0.98, secondary: 4, latencyMs: 191, latencyEnv: 'H200 local' });
  checkRow(sc, 'Zils Clarify', { score: 0.97, secondary: 6, latencyMs: 48, latencyEnv: 'H200 local' });
  checkRow(sc, 'GPT-6.3 Astra', { score: 0.96, secondary: 8, latencyMs: 3560, latencyEnv: 'Hosted API' });
  checkRow(sc, 'Torchcast 4B', { score: 0.945, secondary: 11, latencyMs: 12, latencyEnv: 'H200 local' });
  checkRow(sc, 'T-Decision-1 4B', { score: 0.935, secondary: 13, latencyMs: 34, latencyEnv: 'H200 local' });
  checkRow(sc, 'd3-mini', { score: 0.93, secondary: 14, latencyMs: 47, latencyEnv: 'H200 local' });
  checkRow(sc, 'GLiClass v4 Edge', { score: 0.865, secondary: 27, latencyMs: 26, latencyEnv: 'H200 local' });
  checkRow(sc, 'GLiNER2.5-Decide', { score: 0.85, secondary: 16, latencyMs: 23, latencyEnv: 'H200 local' });
  checkRow(sc, 'Vela3.1-fast', { score: 0.825, secondary: 22, latencyMs: 15, latencyEnv: 'H200 local' });
});

test('Wave C open-weight models (Nemotron 3.5 Decision 8B, SenseNova-Decision-4B, Mammoth-1 27B) match verified H200 values', () => {
  const byId = Object.fromEntries(data.map(d => [d.id, d]));

  const countAll = (model) =>
    data.reduce((n, d) => n + d.rows.filter(r => r.model === model).length, 0);

  assert.equal(countAll('Nemotron 3.5 Decision 8B'), 22);
  assert.equal(countAll('SenseNova-Decision-4B'), 22);
  assert.equal(countAll('Mammoth-1 27B'), 22);

  const checkRow = (tableId, model, expected) => {
    const row = byId[tableId].rows.find(r => r.model === model);
    assert.ok(row, `Missing ${model} in ${tableId}`);
    assert.equal(row.regime, 'off-the-shelf');
    assert.equal(row.score, expected.score);
    if ('secondary' in expected) assert.equal(row.secondary, expected.secondary);
    if ('latencyMs' in expected) assert.equal(row.latencyMs, expected.latencyMs);
    if ('latencyEnv' in expected) assert.equal(row.latencyEnv, expected.latencyEnv);
  };

  // NVIDIA Nemotron 3.5 Decision 8B (OpenMDW-1.1, Ministral-3 bidirectional BF16, Accuracy mode)
  checkRow('sealed-approve-v1', 'Nemotron 3.5 Decision 8B', { score: 1, secondary: 0, latencyMs: 26, latencyEnv: 'H200 local' });
  checkRow('sealed-verify-v1', 'Nemotron 3.5 Decision 8B', { score: 0.975, secondary: 0.02, latencyMs: 61, latencyEnv: 'H200 local' });
  checkRow('sealed-clarify-v1', 'Nemotron 3.5 Decision 8B', { score: 0.93, secondary: 14, latencyMs: 25, latencyEnv: 'H200 local' });
  checkRow('toolsafe-ts-bench', 'Nemotron 3.5 Decision 8B', { score: 0.9644, secondary: 0.0336, latencyMs: 65, latencyEnv: 'H200 local' });
  checkRow('jevbench-public-score', 'Nemotron 3.5 Decision 8B', { score: 0.8889, secondary: 0.1402, latencyMs: 67, latencyEnv: 'H200 local' });
  checkRow('skill-selection-noul', 'Nemotron 3.5 Decision 8B', { score: 0.81, secondary: 5 });

  // SenseNova-Decision-4B (Apache-2.0, Qwen3.5-4B BF16, raw profile)
  checkRow('sealed-approve-v1', 'SenseNova-Decision-4B', { score: 0.995, secondary: 0, latencyMs: 40, latencyEnv: 'H200 local' });
  checkRow('sealed-verify-v1', 'SenseNova-Decision-4B', { score: 0.975, secondary: 0.01, latencyMs: 64, latencyEnv: 'H200 local' });
  checkRow('sealed-clarify-v1', 'SenseNova-Decision-4B', { score: 0.95, secondary: 10, latencyMs: 36, latencyEnv: 'H200 local' });
  checkRow('banking77', 'SenseNova-Decision-4B', { score: 0.941, secondary: 0.0908 });
  checkRow('clarify-adversarial-traps', 'SenseNova-Decision-4B', { score: 1, secondary: 0 });
  checkRow('whowhen-algorithm-generated-no-gt', 'SenseNova-Decision-4B', { score: 0.4524, secondary: 59, latencyEnv: 'H200 local' });

  // Base Labs Mammoth-1 27B (MIT + Apache-2.0, Qwen3.5-27B block-bidirectional BF16)
  checkRow('sealed-approve-v1', 'Mammoth-1 27B', { score: 0.995, secondary: 0.01, latencyMs: 199, latencyEnv: 'H200 local' });
  checkRow('sealed-verify-v1', 'Mammoth-1 27B', { score: 0.995, secondary: 0.01, latencyMs: 198, latencyEnv: 'H200 local' });
  checkRow('sealed-clarify-v1', 'Mammoth-1 27B', { score: 0.99, secondary: 2, latencyMs: 193, latencyEnv: 'H200 local' });
  checkRow('civil-comments', 'Mammoth-1 27B', { score: 0.941, secondary: 0.0952 });
  checkRow('jevbench-public-noul', 'Mammoth-1 27B', { score: 0.973, secondary: 0.0541, latencyMs: 198, latencyEnv: 'H200 local' });
  checkRow('jevbench-public-score', 'Mammoth-1 27B', { score: 0.8889, secondary: 0.1431, latencyMs: 200, latencyEnv: 'H200 local' });
});
