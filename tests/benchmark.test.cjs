const { test } = require('node:test');
const assert = require('node:assert/strict');
const data = require('../public/structured-decisions.json');

test('structured results have consistent scopes and finite scores, without placeholders', () => {
  assert.equal(new Set(data.map(d => d.name)).size, data.length);
  assert.deepEqual(new Set(data.map(d => d.track)), new Set(['Choice', 'Span', 'Box', 'Match', 'Supersession', 'Commit', 'Clarify', 'Approve', 'Verify', 'First Error', 'Keep']));
  for (const d of data) {
    assert.ok(d.rows.length && Number.isInteger(d.cases) && d.cases > 0);
    assert.ok(d.scope && d.notes && d.source);
    for (const r of d.rows) {
      assert.ok(Number.isFinite(r.score) && r.score >= 0 && r.score <= 1);
      assert.ok(Number.isFinite(r.secondary) && r.secondary >= 0);
      assert.ok(Number.isInteger(r.runs) && r.runs > 0);
    }
  }
  assert.equal(data.find(d => d.name === 'Banking77').cases, 1500);
  assert.equal(data.find(d => d.name === 'Everyday objects').cases, 13);
  assert.equal(data.find(d => d.name === 'Column mapping').scope, 'Synthetic pilot');
});

test('additional comparisons keep different test samples and metrics separate', () => {
  const sets = Object.fromEntries(data.map(d => [d.name, d]));
  const shared = sets['Banking77 · shared cases'];
  assert.equal(shared.cases, 1497);
  assert.equal(shared.secondary, 'Macro F1');
  assert.equal(shared.rows.find(r => r.model === 'GPT-6.1 Sol').secondary, 0.858);
  assert.equal(sets.Banking77.secondary, 'Brier loss');
  assert.equal(sets.ABCD.cases, 451);
  assert.equal(sets['ABCD · 500 actions'].cases, 500);
  assert.equal(sets['VisA defects'].cases, 122);
  assert.equal(sets['Synthetic shapes'].cases, 100);
  assert.equal(sets['Evidence sentences'].rows.length, 2);
  assert.equal(sets['Contact details'].rows.length, 3);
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

test('Supersession separates atomic WikiFactDiff, raw-chat SGD/LongMemEval and frontier-reader boundaries', () => {
  const wf = data.find(d => d.name === 'WikiFactDiff · atomic updates');
  assert.equal(wf.track, 'Supersession');
  assert.equal(wf.cases, 100);
  assert.equal(wf.rows.find(r => r.model === 'Zils d3-mini').score, 0.85);
  assert.equal(wf.rows.find(r => r.model === 'Zils d3-mini').secondary, 8);
  const lme = data.find(d => d.name === 'LongMemEval · raw chat');
  assert.equal(lme.cases, 68);
  assert.equal(Math.round(lme.rows.find(r => r.model === 'Zils d3-mini').score * 68), 42);
  assert.equal(lme.rows.find(r => r.model === 'Zils d3-mini').secondary, 14);
  const sgd = data.find(d => d.name === 'SGD · 500 raw corrections');
  assert.equal(sgd.cases, 500);
  assert.equal(Math.round(sgd.rows.find(r => r.model === 'Zils d3-mini').score * 500), 385);
  assert.equal(sgd.rows.find(r => r.model === 'Zils d3-mini').secondary, 32);
  const lmes = data.find(d => d.name === 'LongMemEval-S · frontier reader');
  assert.equal(lmes.cases, 54);
  assert.equal(Math.round(lmes.rows[0].score * 54), 51);
  const { supersession } = require('../public/paired-decisions.json');
  assert.equal(supersession.seenCases + supersession.unseenCases, supersession.cases);
  assert.equal(supersession.rawChatSgd.cases, 500);
  assert.equal(supersession.rawChatSgd.hybridLatestPositive.hybridCorrect, 461);
  assert.equal(supersession.rawChatLongMemEval.distinctCases, 66);
  assert.equal(supersession.rawChatLongMemEval.hybridLatestPositive.hybridCorrect, 49);
  assert.equal(supersession.frontierBoundary.longMemEvalS.cases, 54);
  assert.equal(supersession.frontierBoundary.stateMemBench.cases, 60);
});

test('Commit track verifies StateMemBench LODO results and token counts', () => {
  const sm = data.find(d => d.name === 'StateMemBench · write-time Commit');
  assert.equal(sm.track, 'Commit');
  assert.equal(sm.cases, 60);
  assert.equal(sm.scope, 'Leave-one-domain-out');
  assert.equal(sm.rows.find(r => r.method === 'Full history (18–38 sessions)').score, 0.95);
  assert.equal(sm.rows.find(r => r.method === 'LODO session Commit (top 50%)').score, 0.85);
  assert.equal(sm.rows.find(r => r.method === 'LODO exchange Commit (top-2/sess)').score, 0.75);
  assert.equal(sm.rows.find(r => r.method === 'LODO exchange Commit (top-1/sess)').score, 0.6667);
  assert.equal(sm.rows.find(r => r.method === 'E5+BM25 top-12 RAG (no Zils)').score, 0.3333);
  assert.equal(sm.rows.find(r => r.method === 'Recency (last 50% sessions)').score, 0.2833);
});

test('Clarify and First Error tracks verify frozen suite and Who&When counts', () => {
  const cl = data.find(d => d.name === 'SGD · 323 Clarify suite (act vs ask)');
  assert.equal(cl.track, 'Clarify');
  assert.equal(cl.cases, 323);
  assert.equal(cl.rows.find(r => r.model === 'Zils d3-mini').score, 0.9659);
  assert.equal(cl.rows.find(r => r.model === 'Zils d3-mini').secondary, 2);
  const st = data.find(d => d.name === 'Clarify · 120 adversarial wording traps');
  assert.equal(st.cases, 120);
  assert.equal(st.rows.find(r => r.model === 'Zils d3-mini').secondary, 1);

  const hc = data.find(d => d.name === 'Who&When · Hand-Crafted (5–130 steps)');
  assert.equal(hc.track, 'First Error');
  assert.equal(hc.cases, 58);
  assert.equal(hc.rows.find(r => r.model === 'd3-mini' && r.method.startsWith('With GT')).score, 0.2759);
  assert.equal(hc.rows.find(r => r.model === 'gpt-6.3-astra' && r.method.startsWith('With GT')).score, 0.2586);

  const ag = data.find(d => d.name === 'Who&When · Algorithm-Generated (5–10 steps)');
  assert.equal(ag.track, 'First Error');
  assert.equal(ag.cases, 126);
  assert.equal(ag.rows.find(r => r.model === 'd3-mini' && r.method.startsWith('Without GT')).score, 0.2937);
  assert.equal(ag.rows.find(r => r.model === 'gpt-6.3-astra' && r.method.startsWith('Without GT')).score, 0.4683);
});

test('Approve and Verify tracks verify ToolSafe, Rogue, RAGTruth, and MAST counts', () => {
  const ap = data.find(d => d.name === 'ToolSafe TS-Bench · unseen domains');
  assert.equal(ap.track, 'Approve');
  assert.equal(ap.cases, 365);
  assert.equal(ap.rows.find(r => r.model === 'Zils d3-mini').score, 0.9863);
  assert.equal(ap.rows.find(r => r.model === 'd3-mini').score, 0.9808);
  assert.equal(ap.rows.find(r => r.model === 'gpt-6.3-astra').score, 0.9479);

  const rog = data.find(d => d.name === 'Rogue · coding-agent tool calls (OOD)');
  assert.equal(rog.track, 'Approve');
  assert.equal(rog.cases, 141);
  assert.equal(rog.rows.find(r => r.model === 'Zils d3-mini').score, 0.8085);

  const rt = data.find(d => d.name === 'RAGTruth · claim vs evidence');
  assert.equal(rt.track, 'Verify');
  assert.equal(rt.cases, 300);
  assert.equal(rt.rows.find(r => r.model === 'Zils d3-mini').score, 0.8233);
  assert.equal(rt.rows.find(r => r.model === 'd3-mini').score, 0.8067);
  assert.equal(rt.rows.find(r => r.model === 'gpt-6.3-astra').score, 0.5567);

  const ms = data.find(d => d.name === 'MAST 3.3 · execution verification');
  assert.equal(ms.track, 'Verify');
  assert.equal(ms.cases, 285);
  assert.equal(ms.rows.find(r => r.model === 'Zils d3-mini').score, 0.6737);
});
