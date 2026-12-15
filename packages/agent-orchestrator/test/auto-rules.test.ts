/**
 * Auto rules deciding an approval, told as a person's stories on the stage (`story.ts`) over a scratch store: `nemia admit` reading each
 * run
 * a call names off its record at the moment of the call, a run that does not read asked; then an
 * agent's rules on disk — a proposal touching the proposal's file alone, the first confirm seeding the person's list with
 * the rule that ships beside the one confirmed — and `nemia admit --auto` giving an approval unasked for a run
 * where all agree, and asking where a fact fails, for a cap raised, once the person dropped the rule, and once their list
 * does not read; a proposal stale once the custom instruction it was read from changes. And the tables of what `nemia admit` and the
 * rules' store refuse, each writing nothing.
 *
 * What admission decides off a state it is handed is the table of `src/admission/admission.test.ts`; what a rule allows,
 * `src/auto/auto.test.ts`; the facts it reads, `src/auto/facts.test.ts`. The test's store is its own, at `ROOT`, given as `ENV`.

 */
import { storeGiven } from './config-given.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, type Layer } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { names } from './assessed.ts';
import { eachTest } from './placed.ts';
import type { Run } from '../src/record/record.ts';
import { ADMIT, admitted } from '../src/admission/admit.verb.ts';
import { ADMISSION_TABLE as TABLE } from '../src/admission/table.verb.ts';
import { addFactoryAt, keepSteps } from '../testing.ts';
import { customInstructionsFile } from '../src/agents/read.store.ts';
import { DEFAULT_POLICY, ruleWords } from '../src/auto/auto.ts';
import { BUDGETS_SCHEMA } from '../src/budget/budget.ts';
import {
  confirmedFile,
  confirmRule,
  digestOf,
  dropRule,
  proposedFile,
  readConfirmed,
  readProposed,
  writeProposed,
} from '../src/auto/auto.store.ts';
import { POLICY, POLICY_PROPOSE, proposalOf } from '../src/auto/auto.verb.ts';
import { AgentDoor } from '../src/agents/agent-door.store.ts';
import { agentDoorMemory } from '../src/agents/agent-memory.store.ts';
import { AgentName } from '../src/agents/agents.model.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import { RunDoor, runDoorKeyspace } from '../src/runs/runs.store.ts';
import type { Env } from '../src/config/config.store.ts';
import type { StatusDetails } from 'objects';

const ROOT = scratch('wf-auto-rules-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
/** The CLI's `main`, loaded only if a checkpoint types a command: these stories call the verbs, and its import is the slowest. */
const main: Parameters<typeof staged>[0]['main'] = async (...argv) => (await import('../src/cli/main.ts')).main(...argv);
const stage = staged({ runWith, main, engineOf, env: ENV });
/** The Run door of the test running now, over the store's keyspace: every run a story plants, every admission it asks, reads this one. */
const door = eachTest(() => runDoorKeyspace(ROOT));

const NOW = new Date('2026-10-06T12:00:00.000Z');

/** A proposal of one rule, `tries`, and one word of guidance. */
const PROPOSAL = JSON.stringify({
  rules: [{ id: 'tries', answer: 'retry', steps: ['implement'], when: ['checked'], under: 20 }],
  guidance: ['be kind to the reviewer'],
});

/** The words the person reads of `tries`, as proposed, and of the default. */
const TRIES = ruleWords(proposalOf(PROPOSAL).rules[0]);
const DEFAULT = ruleWords(DEFAULT_POLICY);

/** A scratch store where nemia proposed `PROPOSAL` from no custom instruction. */
function proposed() {
  const home = scratch('auto-store-');
  writeProposed(home, 'nemia', { at: NOW.toISOString(), ...proposalOf(PROPOSAL), digest: null });
  return home;
}

/**
 * nemia's rules in the store `home`, as `nemia policy nemia` shows them: its handler, which reads her custom instruction through the Agent
 * door — the files at `home`, or the door `agents` where one is given.
 */
const shown = (home = ROOT, agents?: Layer.Layer<never>) => {
  const program = storeGiven(home, ENV)(POLICY.handler({ name: 'nemia' }));
  return stage.runWith(stage.board().e, agents === undefined ? program : Effect.provide(program, agents));
};

/** The kind of what `fn` throws, its message and its details. */
function refusal(fn: () => unknown) {
  try {
    fn();
  } catch (err) {
    return { kind: (err as { _tag: string })._tag, message: (err as Error).message, details: (err as { details?: StatusDetails }).details };
  }
  return assert.fail('no refusal');
}

/**
 * Plants the run `id`'s record through the test's memory door, started in `factory`, or in none, its steps `workflow` filed as `steps`
 * say: admission reads a run only through the Run door, so a run need exist there and nowhere on disk.
 */
const plantRun = (
  id: string,
  factory?: string,
  workflow: object[] = [{ name: 'build', kind: 'step' as const, after: [], body: 'Build it.', harness: 'codex' }],
  steps = {},
  rest: Partial<Run> = {},
) =>
  Effect.runPromise(
    Effect.provide(
      Effect.flatMap(RunDoor, (d) =>
        d.runs.create({
          id,
          workspace: ROOT,
          brief: `The brief of ${id}`,
          createdAt: '2026-10-06T08:00:00.000Z',
          workflowDir: path.join(ROOT, 'no-such-workflow'),
          place: { kind: 'folder' },
          ...(workflow === undefined ? {} : { stepsFiles: keepSteps(ROOT, workflow) }),
          steps,
          ...(factory === undefined ? {} : { factory }),
          ...rest,
        } as Run),
      ),
      door(),
    ),
  );

/** A factory of the store, named `name`, holding a scratch repository. */
const factory = (name: string) =>
  addFactoryAt(ROOT, { name, volumes: [fs.mkdtempSync(path.join(ROOT, `${name}-`))].map((r) => `${r}:rw`) });

/** Puts on the board a task settled as it succeeded, with `closeout` and its exit code. */
const settled = (id: string, closeout?: unknown, exitCode = 0) => {
  Effect.runSync(stage.board().e.file({ id, brief: `the task ${id}`, cwd: ROOT }));
  stage.board().settle(id, 'succeeded', closeout, exitCode);
};

/** Admission's decision for the shell line `command` with no rules handed, or none. */
const decided = async (command: string) =>
  (
    await stage.runWith(
      stage.board().e,
      Effect.provide(admitted(ROOT, JSON.stringify({ tool: 'Bash', input: { command }, cwd: '/w' }), TABLE), door()),
    )
  )?.decision;

/** Admission's decision for the shell line `command` with nemia's rules in force, or none. */
const decidedAtAuto = async (command: string) =>
  (
    await stage.runWith(
      stage.board().e,
      Effect.provide(admitted(ROOT, JSON.stringify({ tool: 'Bash', input: { command }, cwd: '/w' }), TABLE, 'nemia'), door()),
    )
  )?.decision;

/** Admission's decision for `given`, handed as JSON with no rules, or none. */
const decidedOn = async (given: unknown) =>
  (await stage.runWith(stage.board().e, Effect.provide(admitted(ROOT, JSON.stringify(given), TABLE), door())))?.decision;

describe('A call that is no call is asked', () => {
  const s = story(test);
  s.test('REFUSED: a call with no cwd, or whose input is no map, is no call, and is asked', async () => {
    assert.equal(await decidedOn({ tool: 'Bash', input: { command: 'nemia record r-default' }, cwd: '/w' }), undefined);
    assert.equal(await decidedOn({ tool: 'Bash', input: { command: 'nemia record r-default' } }), 'ask');
    assert.equal(await decidedOn({ tool: 'Bash', input: [], cwd: '/w' }), 'ask');
  });
});

describe('Auto rules decide an approval: proposed, confirmed beside the default, given unasked, asked otherwise, dropped, and a proposal gone stale', () => {
  const s = story(test);
  s.test("a proposal writes the agent's file alone; the person's list is none, and the default stays in force", async () => {
    writeProposed(ROOT, 'nemia', { at: NOW.toISOString(), ...proposalOf(PROPOSAL), digest: null });
    assert.equal(fs.existsSync(confirmedFile(ROOT, 'nemia')), false);
    assert.equal(path.dirname(proposedFile(ROOT, 'nemia')), path.dirname(confirmedFile(ROOT, 'nemia')));
    const list = await shown();
    assert.equal(list.isDefault, true);
    assert.equal(list.builtin.id, 'default', 'the builtin rule is offered to be confirmed again');
    assert.deepEqual(
      list.rules.map((r) => r.id),
      ['default'],
    );
    assert.deepEqual(
      list.proposed?.rules.map((r) => [r.id, r.confirmed]),
      [['tries', false]],
      'a proposed rule is no confirmed one',
    );
    assert.deepEqual(list.proposed?.guidance, ['be kind to the reviewer']);
  });
  s.test('the first confirm seeds the list with the default beside the rule confirmed, marked by where each came from', async () => {
    confirmRule(ROOT, 'nemia', 'tries', TRIES, NOW);
    assert.deepEqual(readConfirmed(ROOT, 'nemia'), {
      since: NOW.toISOString(),
      rules: [DEFAULT_POLICY, { id: 'tries', answer: 'retry', steps: ['implement'], when: ['checked'], under: 20, from: 'proposed' }],
    });
    const list = await shown();
    assert.equal(list.isDefault, false);
    const words = list.rules[1]?.words ?? '';
    for (const fact of ['Try implement again', 'its check passed', 'under $20']) assert.ok(words.includes(fact), words);
  });
  s.test("a proposal written again leaves the person's list as it was: it is no proposal's to write", () => {
    const before = fs.readFileSync(confirmedFile(ROOT, 'nemia'));
    writeProposed(ROOT, 'nemia', { at: NOW.toISOString(), ...proposalOf(PROPOSAL.replace('20', '30')), digest: null });
    assert.deepEqual(fs.readFileSync(confirmedFile(ROOT, 'nemia')), before, "the person's list is no proposal's to write");
  });
  s.test('an approval the default allows is given unasked; on a refused check, an unread run, or a cap raised, asked', async () => {
    factory('auto');
    const GATED = [{ name: 'build', kind: 'step' as const, after: [], body: 'Build it.', harness: 'codex', gate: true, check: 'npm test' }];
    for (const [id, at] of [
      ['g-auto', 'auto'],
      ['g-refused', 'auto'],
    ] as const)
      await plantRun(id, at, GATED, { build: { taskId: `${id}-build`, check: { taskId: `${id}-check` } } });
    for (const id of ['g-auto', 'g-refused']) settled(`${id}-build`, { outcome: 'done', summary: 'Built.', artifacts: [] });
    settled('g-auto-check', undefined, 0);
    settled('g-refused-check', undefined, 1);
    assert.equal(await decided('nemia approve g-auto build'), 'ask', 'no rules handed, the approval is asked');
    assert.equal(await decidedAtAuto('nemia approve g-auto build'), undefined);
    assert.equal(await decidedAtAuto('nemia approve g-refused build'), 'ask', 'its check refused');
    assert.equal(await decidedAtAuto('nemia approve g-gone build'), 'ask', 'a run that does not read');
    const IMPLEMENT = { name: 'implement', kind: 'step' as const, after: [], body: 'Build it.', harness: 'codex', check: 'npm test' };
    await plantRun('g-tries', 'auto', [{ ...IMPLEMENT, gate: true }], {
      implement: { taskId: 'g-tries-implement', check: { taskId: 'g-tries-check' } },
    });
    settled('g-tries-implement', { outcome: 'done', summary: 'Built.', artifacts: [] });
    settled('g-tries-check', undefined, 0);
    assert.equal(await decidedAtAuto('nemia retry g-tries implement'), undefined, '`tries` allows a try of implement, its check passed');
    assert.equal(
      await decidedAtAuto('nemia retry g-tries implement --budget 5'),
      'ask',
      "the same try raising the step's cap, whatever the rules allow",
    );
    await plantRun('g-free', 'auto', [IMPLEMENT], {
      implement: { taskId: 'g-free-implement', check: { taskId: 'g-free-check' } },
    });
    settled('g-free-implement', { outcome: 'done', summary: 'Built.', artifacts: [] });
    settled('g-free-check', undefined, 0);
    assert.equal(await decidedAtAuto('nemia retry g-free implement'), undefined, 'a try of a step that waits on no one');
    assert.equal(await decidedAtAuto('nemia retry g-free implement --budget 5'), 'ask', 'is asked once it raises the cap');
  });
  s.test("REFUSED: a gate whose step proposes a cap above a step's own budget is asked; one within it is given unasked", async () => {
    const schema = { type: 'object', properties: { budgets: BUDGETS_SCHEMA }, required: ['budgets'], additionalProperties: false };
    const PROPOSING = [
      {
        name: 'build',
        kind: 'step' as const,
        after: [],
        body: 'Build it.',
        harness: 'codex',
        gate: true,
        check: 'npm test',
        output: { file: 'b.json', schema },
      },
      { name: 'land', kind: 'step' as const, after: ['build'], body: 'Land it.', harness: 'codex', budget: 40 },
    ];
    for (const [id, usd] of [
      ['g-above', 60],
      ['g-within', 30],
    ] as const) {
      await plantRun(id, 'auto', PROPOSING, { build: { taskId: `${id}-build`, check: { taskId: `${id}-check` } } });
      settled(`${id}-build`, { outcome: 'done', summary: 'Built.', artifacts: [], budgets: [{ step: 'land', usd, why: 'p90 of land' }] });
      settled(`${id}-check`, undefined, 0);
    }
    assert.equal(await decidedAtAuto('nemia approve g-above build'), 'ask', "$60 for land, above the workflow's $40");
    assert.equal(await decidedAtAuto('nemia approve g-within build'), undefined, '$30 for land, within it');
  });
  s.test("REFUSED: a gate whose caps pass the run's cost line is asked; one whose caps stay under it is given unasked", async () => {
    const schema = { type: 'object', properties: { budgets: BUDGETS_SCHEMA }, required: ['budgets'], additionalProperties: false };
    const PROPOSING = [
      {
        name: 'build',
        kind: 'step' as const,
        after: [],
        body: 'Build it.',
        harness: 'codex',
        gate: true,
        check: 'npm test',
        output: { file: 'b.json', schema },
      },
      { name: 'land', kind: 'step' as const, after: ['build'], body: 'Land it.', harness: 'codex', budget: 40 },
    ];
    for (const [id, costLine] of [
      ['g-past', 25],
      ['g-under', 50],
    ] as const) {
      const steps = { build: { taskId: `${id}-build`, check: { taskId: `${id}-check` } } };
      await plantRun(id, 'auto', PROPOSING, steps, { costLine });
      settled(`${id}-build`, {
        outcome: 'done',
        summary: 'Built.',
        artifacts: [],
        budgets: [{ step: 'land', usd: 30, why: 'p90 of land' }],
      });
      settled(`${id}-check`, undefined, 0);
    }
    assert.equal(await decidedAtAuto('nemia approve g-past build'), 'ask', '$30 for land passes the line of $25');
    assert.equal(await decidedAtAuto('nemia approve g-under build'), undefined, '$30 for land, under the line of $50');
  });
  s.test('REFUSED: a confirm of a rule is asked every time', async () => {
    assert.equal(await decidedAtAuto('nemia policy confirm nemia default'), 'ask');
  });
  s.test('a proposal read from a custom instruction is stale once its words change, and one proposed from none is stale', async () => {
    const file = customInstructionsFile(ROOT, 'nemia');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'approve when all agree\n');
    writeProposed(ROOT, 'nemia', { at: NOW.toISOString(), ...proposalOf(PROPOSAL), digest: digestOf('approve when all agree') });
    assert.equal((await shown()).proposed?.stale, false);
    assert.equal((await shown()).instruction, 'approve when all agree');
    fs.writeFileSync(file, 'approve when all agree, and retry a check once\n');
    assert.equal((await shown()).proposed?.stale, true);
    writeProposed(ROOT, 'nemia', { at: NOW.toISOString(), ...proposalOf(PROPOSAL), digest: null });
    assert.equal((await shown()).proposed?.stale, true, 'proposed from no instruction');
  });
  s.test("her custom instruction is read through the Agent door: shown, and a proposal's digest is of it, none on disk", async () => {
    const home = scratch('auto-store-');
    const agents = agentDoorMemory();
    const WORDS = 'approve when all agree, in memory';
    Effect.runSync(
      Effect.provide(
        Effect.flatMap(AgentDoor, (d) => d.custom.write(AgentName.read('nemia'), WORDS, home)),
        agents,
      ),
    );
    assert.equal(fs.existsSync(customInstructionsFile(home, 'nemia')), false, 'her words are on no disk');
    assert.equal((await shown(home, agents)).instruction, WORDS);
    const propose = storeGiven(home, ENV)(POLICY_PROPOSE.handler({ name: 'nemia', words: PROPOSAL }));
    const list = await stage.runWith(stage.board().e, Effect.provide(propose, agents));
    assert.equal(readProposed(home, 'nemia')?.digest, digestOf(WORDS), 'the digest is of the words the door holds');
    assert.equal(list.proposed?.stale, false);
  });
  s.test('the person drops the default: an approval is asked, and a list that does not read lets nothing through', async () => {
    dropRule(ROOT, 'nemia', 'default', new Date('2026-10-06T09:00:00.000Z'));
    assert.deepEqual(
      readConfirmed(ROOT, 'nemia')?.rules.map((r) => r.id),
      ['tries'],
    );
    assert.equal(await decidedAtAuto('nemia approve g-auto build'), 'ask', 'no approval in force');
    fs.writeFileSync(confirmedFile(ROOT, 'nemia'), '{');
    assert.equal(await decidedAtAuto('nemia approve g-auto build'), 'ask', 'a list that does not read lets nothing through');
  });
  s.test('a drop before any confirm takes the default out of force, and the default is confirmed again by its id', async () => {
    const home = proposed();
    dropRule(home, 'nemia', 'default', NOW);
    assert.deepEqual(readConfirmed(home, 'nemia')?.rules, [], 'nothing in force: every answer is asked');
    assert.equal((await shown(home)).isDefault, false);
    confirmRule(home, 'nemia', 'default', DEFAULT, NOW);
    assert.deepEqual(readConfirmed(home, 'nemia')?.rules, [DEFAULT_POLICY]);
  });
});

describe('`nemia admit` refuses an --auto naming no agent', () => {
  test('REFUSED: --auto naming no agent', () => {
    const said = ADMIT.check?.({ auto: '../x' });
    names(said, "`../x` is not an agent's name:");
    assert.ok(said!.startsWith('`../x`'), said!);
  });
  test('--auto naming an agent', () => {
    assert.equal(ADMIT.check?.({ auto: 'nemia' }), null);
  });
});

describe('The rules on disk refuse, by their kind, writing nothing', () => {
  test('REFUSED (NotFound, AlreadyExists, Invalid): a rule not proposed, one in force already, a drop of one not in force, a name that is no agent', () => {
    const home = proposed();
    const ghost = refusal(() => confirmRule(home, 'nemia', 'ghost', TRIES, NOW));
    assert.equal(ghost.kind, 'NotFound');
    assert.deepEqual(ghost.details, {
      kind: 'Agent',
      name: 'nemia',
      causes: [{ reason: 'FieldValueNotFound', field: 'policy.proposed.rules[ghost]' }],
    });
    assert.equal(fs.existsSync(confirmedFile(home, 'nemia')), false);
    const inForce = refusal(() => confirmRule(home, 'nemia', 'default', DEFAULT, NOW));
    assert.equal(inForce.kind, 'AlreadyExists', 'the default is in force already');
    assert.deepEqual(inForce.details, {
      kind: 'Agent',
      name: 'nemia',
      causes: [{ reason: 'FieldValueDuplicate', field: 'policy.rules[default]' }],
    });
    const notInForce = refusal(() => dropRule(home, 'nemia', 'tries', NOW));
    assert.equal(notInForce.kind, 'NotFound');
    assert.deepEqual(notInForce.details?.causes, [{ reason: 'FieldValueNotFound', field: 'policy.rules[tries]' }]);
    assert.equal(fs.existsSync(confirmedFile(home, 'nemia')), false);
    confirmRule(home, 'nemia', 'tries', TRIES, NOW);
    const { kind, details } = refusal(() => confirmRule(home, 'nemia', 'tries', TRIES, NOW));
    assert.equal(kind, 'AlreadyExists');
    assert.deepEqual(details?.causes, [{ reason: 'FieldValueDuplicate', field: 'policy.rules[tries]' }]);
    assert.equal(refusal(() => confirmedFile(home, '../x')).kind, 'Invalid');
  });
  test('REFUSED (Conflict): a confirm of words the rule under its id no longer reads, proposed again since', () => {
    const home = proposed();
    writeProposed(home, 'nemia', {
      at: NOW.toISOString(),
      ...proposalOf(JSON.stringify({ rules: [{ id: 'tries', answer: 'approve', when: [] }], guidance: [] })),
      digest: null,
    });
    const { kind, details } = refusal(() => confirmRule(home, 'nemia', 'tries', TRIES, NOW));
    assert.equal(kind, 'Conflict');
    assert.deepEqual(details, { kind: 'Agent', name: 'nemia', causes: [{ reason: 'FieldValueInvalid', field: 'words' }] });
    assert.equal(fs.existsSync(confirmedFile(home, 'nemia')), false);
    assert.equal(refusal(() => confirmRule(home, 'nemia', 'default', `${DEFAULT} `, NOW)).kind, 'Conflict', "the default's own words");
    assert.equal(fs.existsSync(confirmedFile(home, 'nemia')), false);
  });
  test("REFUSED (Invalid): a person's list that does not read, naming its file and the fix", () => {
    const home = scratch('auto-store-');
    fs.mkdirSync(path.dirname(confirmedFile(home, 'nemia')), { recursive: true });
    fs.writeFileSync(
      confirmedFile(home, 'nemia'),
      JSON.stringify({ since: NOW.toISOString(), rules: [{ id: 'x', answer: 'merge', when: [] }] }),
    );
    const { kind, details } = refusal(() => readConfirmed(home, 'nemia'));
    assert.equal(kind, 'Invalid');
    assert.deepEqual(details, { kind: 'Agent', name: 'nemia', causes: [{ reason: 'FieldValueInvalid', field: 'policy' }] });
  });
  const rule = { id: 'r', answer: 'approve', when: ['checked'] };
  for (const [name, words] of [
    ['no JSON', 'not json'],
    ['no rules', '{}'],
    ['a condition that is none', JSON.stringify({ rules: [{ ...rule, when: ['cheap'] }] })],
    ['an answer that is none', JSON.stringify({ rules: [{ ...rule, answer: 'merge' }] })],
    ['a cap that is none', JSON.stringify({ rules: [{ ...rule, under: -1 }] })],
    ['an id twice', JSON.stringify({ rules: [rule, rule] })],
    ['the id of the rule that ships', JSON.stringify({ rules: [{ ...rule, id: 'default' }] })],
    ['a blank word of guidance', JSON.stringify({ rules: [rule], guidance: [''] })],
  ] as const)
    test(`REFUSED (Invalid): a proposal with ${name}`, () => {
      assert.equal(refusal(() => proposalOf(words)).kind, 'Invalid', words);
    });
});
