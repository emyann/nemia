/**
 * A step given a skill written for a person at a terminal, with the inputs the skill would ask for said in the step's own words, runs
 * to a closeout its `output:` schema accepts: the whole run on the shipped engine, its Claude Code a fake the SDK spawns
 * (`AE_CLAUDE_EXECUTABLE`). The fake copies the skill the session was given and prints the structured output the test chose.
 *
 * - the skill the session loads is the published one, its body unchanged, whatever the step says of it.
 * - the step's words, the paragraph that says where each input is, reach the session's prompt.
 * - the closeout the fake prints in the step's own shape is accepted; the skill's own report, with no `findings`, is not.
 *
 * The fake follows no skill, so this proves the wiring (render, spawn, decode) and not that a model does what the paragraph says. The
 * skill is written for this test, in the terminal shape: it asks for a fixed point and the spec, confirms, reports under headings.
 * Its store is its own at `ROOT`, given as `ENV`.
 */
import { runRecord } from '../testing.ts';
import { test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import { until, WAITED } from 'agent-runtime/testing';
import { testPlace } from '../place/memory/index.ts';
import { runGiven, runOver } from './placed.ts';
import { sdkArgValue } from './sdk-argv.ts';
import { decideRun, engine, startRun, tickRun, runWith as runEngine } from '../src/runner.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = allowBare(scratch('wf-terminal-skill-'));
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const BIN = scratch('wf-terminal-skill-bin-');
const RECORD = scratch('wf-terminal-skill-record-');
const OUTPUT = path.join(BIN, 'output.json');

/**
 * The fake Claude Code: answers `auth status` signed in and each control request with an empty success; records its argv, its first
 * control request (`initialize`) and the SKILL.md under the plugin folder `--plugin-dir` names; and on the first user message prints
 * `OUTPUT` as the result's structured output.
 */
const FAKE = `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const args = process.argv.slice(2);
if (args[0] === 'auth') {
  process.stdout.write('{"loggedIn":true}\\n');
  process.exit(0);
}
const record = ${JSON.stringify(RECORD)};
fs.writeFileSync(path.join(record, 'argv.json'), JSON.stringify(args));
const flag = args.find((a) => a.startsWith('--plugin-dir='));
const found = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? found(path.join(dir, e.name)) : e.name === 'SKILL.md' ? [path.join(dir, e.name)] : []))
    : [];
if (flag) for (const file of found(flag.slice('--plugin-dir='.length))) if (file.includes('code-review')) fs.copyFileSync(file, path.join(record, 'SKILL.md'));
const print = (line) => process.stdout.write(JSON.stringify(line) + '\\n');
const sessionId = require('node:crypto').randomUUID();
let first = true;
let started = false;
const input = readline.createInterface({ input: process.stdin });
input.on('close', () => process.exit(0));
input.on('line', (text) => {
  let line;
  try {
    line = JSON.parse(text);
  } catch {
    return;
  }
  if (line.type === 'control_request') {
    if (first) fs.writeFileSync(path.join(record, 'initialize.json'), text);
    first = false;
    print({ type: 'control_response', response: { subtype: 'success', request_id: line.request_id, response: { settings_applied: true } } });
  } else if (line.type === 'user' && !started) {
    started = true;
    fs.writeFileSync(path.join(record, 'user.json'), text);
    print({ type: 'system', subtype: 'init', session_id: sessionId, cwd: process.cwd(), tools: [], model: 'fake' });
    print({
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: '',
      session_id: sessionId,
      num_turns: 1,
      total_cost_usd: 0,
      structured_output: JSON.parse(fs.readFileSync(${JSON.stringify(OUTPUT)}, 'utf8')),
    });
  }
});
`;
fs.writeFileSync(path.join(BIN, 'claude'), FAKE, { mode: 0o755 });
process.env.AE_CLAUDE_EXECUTABLE = path.join(BIN, 'claude');

const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const place = testPlace();
const runWith = runOver(runEngine, () => place.layer, ENV);
const runPlaced = runGiven(() => place.layer, ENV);

/** The skill as a person at a terminal is given it: asks for a fixed point and the spec, confirms, reports under headings. */
const SKILL = `---
name: code-review
description: "Reviews a change against a fixed point and its spec: asks which, confirms, then reports."
allowed-tools: Bash(git diff:*), Read
---

# Code review

Ask the user which fixed point to compare against, and where the spec is. Confirm both before you report.

Report under two headings, \`## Standards\` and \`## Spec\`, one bullet to a finding.
`;
/** What follows the frontmatter of a SKILL.md. */
const bodyOf = (text: string) => text.slice(text.indexOf('\n---\n', 4) + 5);

const PARAGRAPH =
  "Review the change against the run's base: that is the fixed point, so do not ask for one. The spec is *What was asked for* in your brief. " +
  'Where the skill would ask or confirm, decide, and say in your summary that you did. Each item under `## Standards` or `## Spec` is one entry ' +
  'of `findings`, its `axis` set to `standards` or `spec`.';

const SCHEMA = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      description: 'What is worth changing, one entry each; empty when nothing is.',
      items: {
        type: 'object',
        properties: {
          axis: { type: 'string', enum: ['standards', 'spec'], description: 'The heading the finding stood under in the skill.' },
          text: { type: 'string', description: 'What would go wrong, and when.' },
        },
        required: ['axis', 'text'],
        additionalProperties: false,
      },
    },
  },
  required: ['findings'],
  additionalProperties: false,
};

fs.mkdirSync(path.join(ROOT, 'agents'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'agents', 'critic.schema.json'), JSON.stringify(SCHEMA));
fs.writeFileSync(
  path.join(ROOT, 'agents', 'critic.md'),
  `---
role: Critic
description: Reads a change and reports what is worth changing.
harness: claude
output: critic.schema.json
claude:
  fence:
    tools: Read, Grep, Glob, Skill
    permissionMode: dontAsk
---
Read the change in this workspace. Write nothing into it.
`,
);
const PUBLISHED = path.join(ROOT, 'skills', 'code-review', 'SKILL.md');
fs.mkdirSync(path.dirname(PUBLISHED), { recursive: true });
fs.writeFileSync(PUBLISHED, SKILL);

/** A one-step workflow whose step names the agent and the skill, and says in its own words where each input is. */
const folder = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'critique.md'), `---\nkind: step\nplace: git\nagent: critic\nskills: code-review\n---\n${PARAGRAPH}\n`);
  return dir;
};

const ENVELOPE = { apiVersion: 'nemia/v1', outcome: 'done', summary: 'reviewed', body: null, artifacts: [], needs: null };
const FINDINGS = { findings: [{ axis: 'spec', text: 'the flag is read but never set' }] };

/** A run of the workflow over a fresh repository, its Claude Code printing `output`, ticked until the step settles; what it left. */
const runPrinting = async (t: TestContext, output: object) => {
  fs.writeFileSync(OUTPUT, JSON.stringify(output));
  for (const f of fs.readdirSync(RECORD)) fs.rmSync(path.join(RECORD, f));
  const repo = scratch('wf-terminal-skill-repo-');
  place.world.repository(repo, { 'a.txt': 'one\n' });
  const e = engine(ENV);
  const run = await runPlaced(startRun({ brief: 'review the change', repo, workflowDir: folder() }));
  await until(
    t,
    async () => {
      await runWith(e, tickRun());
      const taskId = runRecord(ROOT, run.id).steps.critique?.taskId;
      return taskId ? Boolean((await Effect.runPromise(e.view(taskId))).state.settled) : false;
    },
    'the step settled on the fake Claude Code',
    { everyMs: 50 },
  );
  await runWith(e, tickRun());
  return { decided: await runWith(e, decideRun(run.id)), id: run.id };
};
/** The steps a run awaiting a person holds unsigned: asked for a closeout, and given none the run accepts. */
const unsignedOf = (decided: { decision: { kind: string; unsigned?: string[] } }) =>
  decided.decision.kind === 'awaiting' ? decided.decision.unsigned : undefined;
const recorded = (name: string) => fs.readFileSync(path.join(RECORD, name), 'utf8');

test('a step given a terminal skill, its inputs said in its own words, runs to a closeout its schema accepts', WAITED, async (t) => {
  const { decided } = await runPrinting(t, { ...ENVELOPE, ...FINDINGS });
  assert.equal(bodyOf(recorded('SKILL.md')), bodyOf(SKILL), 'the session was given the published skill, its body unchanged');
  assert.equal(fs.readFileSync(PUBLISHED, 'utf8'), SKILL, 'and the published file is as it was');
  assert.ok(sdkArgValue(JSON.parse(recorded('argv.json')) as string[], '--plugin-dir'), 'the skill came in a plugin');
  assert.match(
    recorded('user.json'),
    /\*What was asked for\* in your brief/,
    "the step's paragraph is in the session's first message, under its policy",
  );
  assert.equal(decided.decision.kind, 'merged', "the step signed off, and its branch is a person's to merge");
  assert.deepEqual(
    decided.closeouts.critique && 'output' in decided.closeouts.critique ? decided.closeouts.critique.output : undefined,
    FINDINGS,
  );
});

test("REFUSED: the skill's own report is not the step's closeout, so the step reads unsigned", WAITED, async (t) => {
  const { decided } = await runPrinting(t, { ...ENVELOPE, report: '## Standards\n- the flag is read but never set' });
  assert.deepEqual(unsignedOf(decided), ['critique']);
});
