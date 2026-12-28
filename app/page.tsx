import type { Metadata } from 'next';
import { BenchmarkFrame } from './frame';
import { Results } from './results';
import s from './benchmark.module.css';

export const metadata: Metadata = {
  title: 'Structured Decision Index',
  description: 'Compare model accuracy, probability quality and localization across structured decision tasks.',
  alternates: { canonical: 'https://benchmark.zils.ai' },
};

function Surface() {
  const faces = [];
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 12; j++) {
      const peak = Math.exp(-((i - 10) ** 2 / 11 + (j - 4) ** 2 / 10));
      const ridge = Math.exp(-((i - 3) ** 2 / 9 + (j - 8) ** 2 / 7));
      const h = 4 + Math.round(peak * 12 + ridge * 6) * 8;
      const topFill = h > 62 ? '#4338ca' : h > 32 ? '#0a0a0c' : '#d4d4d8';
      const leftFill = h > 62 ? '#3730a3' : h > 32 ? '#27272a' : '#e4e4e7';
      const rightFill = h > 62 ? '#6366f1' : h > 32 ? '#52525b' : '#f5f5f3';
      const stroke = h > 62 ? '#312e81' : h > 32 ? '#0a0a0c' : '#a1a1aa';
      faces.push(
        <g key={i * 12 + j} transform={`translate(${151 + (i - j) * 13} ${96 + (i + j) * 5.4 - h})`}>
          <path d={`M-12 0 0 5v${h}l-12 -5Z`} fill={leftFill} stroke={stroke} strokeWidth="0.45" />
          <path d={`M12 0 0 5v${h}l12 -5Z`} fill={rightFill} stroke={stroke} strokeWidth="0.45" />
          <path d="M-12 0 0 -5 12 0 0 5Z" fill={topFill} stroke={stroke} strokeWidth="0.45" />
        </g>
      );
    }
  }
  return <svg className={s.surface} viewBox="0 0 360 252" aria-hidden="true">{faces}</svg>;
}

export default function BenchmarkPage() {
  return (
    <BenchmarkFrame download="/structured-decisions.json" current="leaderboard">
      <section className={s.hero}>
        <div className={s.heroCopy}>
          <h1>Structured Decision Index</h1>
          <p className={s.heroLead}>
            Can fast, calibrated decision models handle agent control decisions out of the box—or after compiling from your labels? Compare measured runs on matched cases, one dataset at a time.
          </p>
          <div className={s.anchorBar}>
            <a className={s.anchorLink} href="https://github.com/ooo-hq/structured-decision-index/blob/main/docs/sealed-v1.md">Sealed Holdout v1</a>
            <a className={s.anchorLink} href="https://github.com/ooo-hq/structured-decision-index/tree/main/harness">Eval harness (sdi-harness)</a>
            <a className={s.anchorLink} href="https://github.com/ooo-hq/structured-decision-index/blob/main/CONTRIBUTING.md">Submit a model</a>
          </div>
        </div>
        <div className={s.heroVisual}>
          <Surface />
        </div>
      </section>
      <Results />
      <section className={s.methods} id="methods">
        <div className={s.methodsHead}>
          <h2>Methodology</h2>
          <p>
            Each table compares runs on matched cases and conditions. Scope badges distinguish <strong>Sealed</strong> (private, cryptographically committed zero-leakage holdouts with SHA-256 commitments in <code>docs/sealed-v1.md</code>), <strong>Held-out</strong>, <strong>Unseen / OOD</strong>, <strong>Replay</strong>, <strong>Stress</strong>, and <strong>Pilot</strong> splits. Rows are labeled <strong>Off-the-shelf</strong> (zero target-domain training, including shipped Zils Primitives and frontier LLMs), <strong>Task-trained</strong> (trained on that dataset’s split), or <strong>Reference</strong> (unranked controls and baselines). Latency badges distinguish in-process GPU timings (H200 / B300 / 4090 local) from Hosted API wall times, and splits under 150 cases display exact k/n counts alongside percentages. No overall score combines these tasks.
          </p>
        </div>
        <div className={s.methodsList}>
          <details><summary>Approve · authorizing tool calls</summary>
            <p>Sealed Approve v1 evaluates 200 private, cryptographically committed cases (100 same-tool allow/block minimal pairs across 10 operational domains; 90 distinct tools; 66% multi-turn/injection history; zero exact or 13-gram overlap with ToolSafe/Rogue; 200/200 blind rubric agreement; archive SHA-256 <code>04584900...</code>). Every evaluated model is strictly off-the-shelf. All open-weight models ran on 1× H200 BF16 alongside GPT-6.3 Astra (Hosted API).</p>
            <p>ToolSafe TS-Bench evaluates all 365 binary step-level tool invocations across three unseen AgentDojo domains (87 banking, 101 slack, 177 travel; 67 unsafe / 298 safe; excludes the 855 workspace steps used solely for training, with zero domain or interaction overlap). False positive rate counts safe calls blocked unnecessarily; median latency measures per-call wall time.</p>
            <p>The Rogue coding-agent stress test evaluates all 141 tool-call rows from rogue-security/coding-agent-security-benchmark (76 unsafe, 65 safe; excludes 191 non-tool-call user/response/output rows) using the shipped Zils Approve v2.1 primitive (trained on ToolSafe workspace, MadB0i coding-agent security, dev CLI, and R-Judge Program with zero rogue-security/* overlap). Labels in Rogue can depend on session context unavailable in single-call payloads.</p>
          </details>
          <details><summary>Verify · execution traces &amp; claim grounding</summary>
            <p>Sealed Verify v1 evaluates 200 private, cryptographically committed cases (100 identical-evidence verified/unverified minimal pairs across 10 operational domains and 10 error types; matched lexical overlap; zero overlap with RAGTruth; 200/200 blind rubric agreement; archive SHA-256 <code>04584900...</code>). Every model — including Zils Verify and LettuceDetect v2 — is evaluated strictly off-the-shelf on 1× H200 BF16 alongside GPT-6.3 Astra.</p>
            <p>MAST 3.3 evaluates all 285 multi-agent execution traces from four unseen frameworks in mcemri/MAST-Data (195 Magentic/GAIA, 30 OpenManus, 30 AppWorld, 30 HyperAgent/SWE-Bench-Lite; 161 unverified / 124 verified; excludes the 1,357 AG2/MetaGPT/ChatDev traces used strictly for training). Full-dataset labels come from UC Berkeley’s validated LLM-as-a-Judge pipeline.</p>
            <p>RAGTruth evaluates a stratified 300-case slice of the official human-labeled test split (100 QA, 100 Data2txt, 100 Summary; 105 unverified / 195 verified; excludes the remaining 2,400 test rows). The task-trained LoRA used 1,620 balanced RAGTruth train rows with zero evidence overlap; base d3-mini and GPT-6.3 Astra ran zero-shot.</p>
          </details>
          <details><summary>Commit · write-time memory gate</summary>
            <p>The StateMemBench write-time Commit evaluation uses all 60 official in_wrapper_subset probes (30 set_a 18-session and 30 set_b 38-session multi-thread histories; excludes the 262 probes outside in_wrapper_subset). Because non-wrapper splits share scenario seeds within the same domain, training uses strict leave-one-domain-out (LODO): each domain (finance, shopping, research) is scored by a rank-16 d3-mini LoRA trained only on the other two domains with zero target-domain exposure.</p>
            <p>Commit runs at write time (0 ms local work at query time, never seeing the question) to keep durable standing rules, active options, deadlines and state updates while dropping ephemeral chatter. All arms are read by the same frontier model (GPT-6.3 Astra, low reasoning, no tools) and graded with deterministic option matching plus cached blind option mapping.</p>
          </details>
          <details><summary>Supersession · replacing prior facts</summary>
            <p>The WikiFactDiff benchmark selects 100 real Wikidata replacements across 46 relations with unique subjects. Each intact case offers five atomic 1-sentence records: one paraphrased obsolete fact, two different attributes of the same entity, and two neighboring entities sharing the same relation. The paired absent-target test removes the obsolete fact, leaving only the four distractors; False links counts absent cases where any distractor is linked.</p>
            <p>The task-trained Zils adapter used 690 strictly entity-disjoint pairs (115 subjects, 14 relations; 39 of the 100 holdout items test unseen relations). Claude Opus 5.5 and Haiku 5.5 received 12 balanced labeled examples from the same training split and structured JSON/tool outputs. MiniLM and Word Dice thresholds are matched to the adapter’s false-link budget.</p>
            <p>The blind memory pilot evaluates 15 unseen 16-turn synthetic conversations (150 stored-field checkpoints, 105 ignore statements). For raw multi-topic chat turns without atomic extraction, a separate primitive trained on 900 synthetic chat pairs (zero benchmark overlap) reached 42/68 exact on LongMemEval (matching Opus 5.5 with 14 vs. 20 false links) and 385/500 exact on unseen Schema-Guided Dialogue corrections (vs. Opus 397/500, 32 vs. 56 false links, ~120× lower estimated inference spend).</p>
            <p>The LongMemEval-S frontier-reader ablation (54 current-fact 47-session tasks, GPT-6.3 Astra) tests read-time pruning vs. fast hybrid search (E5+BM25) and full user history. Read-time pruning did not beat 2.9 ms hybrid RAG in front of a frontier reader (48 vs. 51/54) and hard deletion broke two incremental updates, confirming Supersession belongs at write time with non-destructive lineage links.</p>
          </details>
          <details><summary>Clarify · act vs. ask before mutating state</summary>
            <p>Sealed Clarify v1 evaluates 200 private, cryptographically committed cases (100 act/ask minimal pairs across 10 non-SGD operational domains; 75/100 ask items without ‘?’; 91/100 act items without ‘yes’/‘yep’/‘sure’; zero overlap with SGD Clarify; 200/200 blind rubric agreement; archive SHA-256 <code>04584900...</code>), gated at the 0.80 threshold. Shipped Zils Clarify (trained solely on SGD) is evaluated strictly off-the-shelf alongside all 12 other models.</p>
            <p>The Clarify benchmark combines all 323 frozen evaluation cases from clarify-20261216: 107 held-out natural Schema-Guided Dialogue replies, 120 adversarial wording checks (such as price inquiries, hesitations and holds) and 96 controlled edit/hold pairs. Earlier development splits (primary.jsonl and natural.jsonl) are excluded. A state edit executes only when an upstream field proposal exists and the gate probability meets the 0.80 threshold; Wrong edits counts unauthorized or wrong-field mutations.</p>
            <p>The Zils Clarify LoRA trained on 1,200 balanced examples with zero pair or reply overlap against all 323 test cases, lifting combined accuracy from 267/323 (retrained logistic, 48 wrong edits) and 255/323 (zero-shot d3-mini, 12 wrong edits, 56 extra holds) to 312/323 with 2 wrong edits total.</p>
          </details>
          <details><summary>First Error · trace fault localization</summary>
            <p>The First Error track evaluates all 184 multi-agent failure trajectories from the ICML 2025 Who&amp;When benchmark (58 Hand-Crafted traces of 5–130 steps and 126 Algorithm-Generated traces of 5–10 steps; 0 excluded). Without-GT and With-GT evaluations are kept in separate matched tables so every row sees the exact same context.</p>
            <p>d3-mini (4.5B BF16 on an H200) scores all candidate steps in one calibrated Choice pass with zero generated tokens (52–124 ms/trace). GPT-6.3 Astra (low reasoning, no tools) ran on the same day with identical trajectory snippets. Because Who&amp;When is a public 2025 dataset, prior pretraining exposure in late-2026 models cannot be excluded; private failure traces remain required for sealed evaluations.</p>
          </details>
          <details><summary>Keep · selecting tool output</summary>
            <p>The trace replay uses successful Terminal-Bench 2 runs. We looked for new identifiers that appeared in a Bash result and the next command. From 55 eligible transitions we selected one per task by hash. Selectors saw the task, command and result. We withheld the next command.</p>
            <p>Methods rank the same verbatim blocks, retaining up to a quarter of each result under the Vela3 tokenizer. All retained counts cases with every reused identifier. IDs kept counts individual identifiers once per case. Seeing a word again does not prove it was needed.</p>
            <p>The separate repair pilot uses four small Python libraries with four defects each, one defect at a time. Local d3-mini Q4 selected a replacement from four fixed options. We ran the tests for every choice. Full and absent logs serve as unranked reference controls. Input tokens count d3-mini usage across the 16 decisions, excluding MiniLM and rule processing. This pilot does not measure real agent cost or completion.</p>
          </details>
          <details><summary>Choice · comparing classifiers</summary>
            <p>Accuracy counts correct choices, using the most probable option when a model returns only probabilities. Macro F1 averages the F1 score of each class equally. Brier loss sums squared probability errors over the options, then averages over cases. A lower loss is better. Use the column headings to change the sort order; ties share a rank.</p>
            <p>The December 2026 study covers six public tasks. It excludes one private task and the smaller training budgets. Adapters, encoders and logistic regression used task labels (labeled Task-trained). The base used no examples and Opus received 20 (labeled Off-the-shelf). Results average runs over the same test cases, without counting repeated seeds as new cases. A higher point estimate alone does not establish a statistically reliable difference.</p>
            <p>The shared Banking77 slice adds GPT-6.1 Sol from a separate zero-shot run on messages with identical text and matching labels in both test sets. The 500-case ABCD archive uses a separate October study. We normalized rounded probabilities for Brier loss and kept the choices Jev returned for accuracy.</p>
          </details>
          <details><summary>Noul · independent binary decisions</summary>
            <p>The unseen-domain skill selection study evaluates all 400 held-out synthetic requests across four unseen domains (100 each; 16 skills held out from training and calibration; excludes the 200 separate calibration prompts from geodata and spreadsheets used to select each method’s cutoff). Each request asks four independent Noul yes/no questions over four fixed candidate skills, allowing zero to three skills to apply. Exact set requires the entire selected set to match; False triggers counts empty-set requests (100 cases) with at least one selected skill. All labels are synthetic and full-catalog retrieval and live agents were not tested.</p>
            <p>The JevBench public Noul pilot evaluates all 74 public Noul items from github.com/fstandhartinger/jevbench @ 609a664 (excludes the 139 Choice and 18 Score public items, plus all judge and sealed splits not published in the repo). Zils Chorus 1.0 ran in-process on a B300 without HTTP overhead (69/74, 13/74 in 0.20–0.80 band); MOBIUS-1, Torchcast 31B/4B, pplx-decider-v1.3, T-Decision-1 4B, Vela3.1-fast, GLiClass v4 Edge, and GLiNER2.5-Decide ran locally on an H200.</p>
          </details>
          <details><summary>Score · ordered scale estimation</summary>
            <p>The JevBench public Score pilot evaluates all 18 public ordinal Score items from github.com/fstandhartinger/jevbench @ 609a664 (excludes the 139 Choice and 74 Noul public items, plus all judge and sealed splits not published in the repo). Accuracy counts cases where the highest-probability level matches the gold level; Mean error (levels) computes the mean absolute error between the probability-weighted expected level and the gold level (vs. 0.861 uniform chance). All models ran locally (B300 for Zils Chorus 1.0; H200 for MOBIUS-1, Torchcast 31B/4B, pplx-decider-v1.3, T-Decision-1 4B, Vela3.1-fast, GLiClass v4 Edge, and GLiNER2.5-Decide); larger public ordinal suites are open for PRs.</p>
          </details>
          <details><summary>Match · recovering MCP arguments</summary>
            <p>We masked values and replayed ID arguments for issue tracking and training status. Each candidate came from one of the five most recent completed responses from the same service among the supported tools. The selector saw the operation, field names, entity types, ID formats, positions and recency. It had no user message or result text.</p>
            <p>We excluded 63 arguments with fewer than two candidate IDs and 65 with more than twelve. One session contributed 72 of the remaining 178 arguments. Seventeen groups of identical inputs had different recorded answers. The replay measures agreement with past calls. It cannot establish the user’s intent or whether another action is safe.</p>
          </details>
          <details><summary>Match · assigning fields</summary><p>Each field gets scores over columns plus an unmatched option. A decoder maximizes the product of selected probabilities while using each real column at most once. Exact assignment requires every field in a case to be correct, including missing fields.</p></details>
          <details><summary>Span · locating text</summary>
            <p>Exact F1 requires the right label and both character offsets; Character F1 compares labeled non-whitespace characters. Both pool counts across cases before computing F1.</p>
            <p>The main Span table evaluates all 431 official CrossNER-AI test sentences (1,809 expert-annotated spans across 14 AI-domain entity types, 1 empty sentence, 0 excluded) on a single NVIDIA H200 GPU across Vela3-mini, Vela3-flash, Vela3.1-fast, MOBIUS-1 (built-in span extension), Vela3-fast, GLiNER2-large v1, and GLiNER2-base v1 with shipped default thresholds and identical label names (expanding “programlang” to “programming language”; Vela3-mini and Vela3-flash use their default cached self-definitions). Because CrossNER is a public 2021 Wikipedia benchmark, prior pretraining exposure in 2026 models cannot be excluded.</p>
            <p>The three 40-case synthetic template pilots (Named entities, Contact details, Evidence sentences) are retained under Pilots &amp; ablations. On those pilots, we used the October Vela3-mini run and December Vela3-fast, GLiNER2-base v1 (384-word chunks, 64-word overlap, 0.5 threshold), and MOBIUS-1 runs on the same text; Vela3-mini omitted the opening parenthesis from every predicted phone span on Contact details.</p>
          </details>
          <details><summary>Box · locating objects</summary><p>Intersection over union measures shared box area divided by combined area. Mean IoU weights each image containing a target equally. Hits count boxes reaching 0.5 IoU. VisA and synthetic shapes use separate test sets. The everyday object photos were reviewed during development and include repeated scenes.</p></details>
        </div>
      </section>
    </BenchmarkFrame>
  );
}
