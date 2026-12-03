/**
 * A call's admission, pure, as two tables of `admissionOf`: what waits on the person and is asked, what passes as hers, and the reason a
 * person reads; then the same calls under her floor (`Scope`) and at `auto` (`PolicyReads`), where a call on a factory left below the
 * floor is denied and an answer the confirmed rules allow is given unasked. Beside them, the table's own invariant: every factory verb
 * names its factory under the key admission reads. The verb that reads a store for them (`nemia admit`) is told in
 * `test/auto-rules.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { admissionOf, type PolicyReads, type Scope } from './admission.ts';
import { ADMISSION_TABLE as TABLE } from './table.verb.ts';
import { DEFAULT_POLICY, listInForce, type PolicyRule, type Facts } from '../auto/index.ts';
import type { Level } from '../level/level.ts';
import type { ApproveForm } from '../gate/gate.ts';
import { names } from '../../test/assessed.ts';

/** The state the fixtures read: `r`'s step `gate` awaits approval, `check` failed its check, and no other run is there. */
const waitOf = (runId: string, step: string) =>
  (runId !== 'r'
    ? `is not there: there is no run ${runId}`
    : step === 'check'
      ? undefined
      : step === 'gate'
        ? ('is awaiting approval' as const)
        : ('is not there' as const)) satisfies string | undefined;

/** Admission's answer for a shell line, with no floor and no rules. */
const answerOf = (command: string, tool = 'Bash') => admissionOf({ tool, input: { command }, cwd: '/w' }, TABLE, waitOf);

/** Admission's decision for a shell line, or undefined for none. */
const decided = (command: string, tool = 'Bash') => answerOf(command, tool)?.decision;

describe('`admissionOf` with no floor and no rules: what answers the person is asked, the rest is hers, and the person reads why', () => {
  for (const line of [
    'nemia approve r gate',
    'nemia approve r check',
    'nemia accept r check',
    'nemia round r',
    'nemia accept r',
    'nemia retry r gate --message "go"',
    'nemia retry r check --budget 5',
    'nemia retry r check --budget=5',
    'nemia retry q check --recheck',
    'nemia retry r',
  ])
    test(`REFUSED to run unasked: ${line}`, () => {
      assert.equal(decided(line), 'ask', line);
    });
  for (const line of ['nemia retry r check --recheck', 'nemia retry r check && nemia tick', 'nemia record r', 'nemia hold r', 'ls'])
    test(`a retry of a step that waits on no one, a read and her own writes get no answer: ${line}`, () => {
      assert.equal(decided(line), undefined, line);
    });
  test('a call of another tool than the shell gets no answer', () => {
    assert.equal(decided('nemia approve r gate', 'Read'), undefined, 'no shell line');
  });
  for (const line of [
    "bash -c 'nemia approve r gate'",
    '/usr/local/bin/nemia approve r gate',
    'wf approve r gate',
    'timeout 30 nemia approve r gate',
    'nemia record r; nemia approve r gate',
    'echo $(nemia round r)',
    'WF_ROOT=/s nemia retry r gate',
  ])
    test(`REFUSED to pass unseen, wrapped, behind a path, an alias or another command: ${line}`, () => {
      assert.equal(decided(line), 'ask', line);
    });
  test('the person reads why: the line, and what it answers', () => {
    names(answerOf('nemia retry r gate')?.message, 'nemia retry r gate', 'waits on you', 'gate of r is awaiting approval');
    names(answerOf('nemia approve r gate')?.message, 'nemia approve r gate', 'waits on you', 'yours to give');
    names(answerOf('nemia retry r check --budget 5')?.message, 'nemia retry r check --budget 5', "a step's cap", 'yours to raise');
  });
  test('the class decides, not the name: a table that classes approve as act lets it through', () => {
    const table = TABLE.map((c) => (c.name === 'approve' ? { ...c, class: 'act' as const } : c));
    assert.equal(admissionOf({ tool: 'Bash', input: { command: 'nemia approve r gate' }, cwd: '/w' }, table, waitOf), undefined);
  });
  for (const line of [
    'nemia policy confirm nemia tries',
    "nemia policy confirm nemia tries --words 'Try implement again on its own once its check passed and it has cost under $20.'",
    'nemia policy confirm nemia tries --words "Try implement again on its own."',
    'nemia policy rm nemia default',
    'nemia record r && nemia policy confirm nemia tries',
    'nemia factory add made --template /t --volume /r:rw',
    'nemia factory upgrade made --to 0.2.0',
    'nemia factory adopt made --template /t --plan sha256:0a1b',
    "nemia factory resolve made 'workflows/dev/review.md#rounds' --theirs",
  ])
    test(`REFUSED: asked every time, with no list: ${line}`, () => {
      assert.equal(decided(line), 'ask', line);
    });
  test('a write of the rules says it is asked every time', () => {
    names(answerOf('nemia policy confirm nemia tries')?.message, 'nemia policy confirm nemia tries is yours', 'asked every time');
  });
});

describe('`admissionOf` of a write that reads under --dry-run: a dry run in words the shell passes as written is a read, any other call of it is asked every time', () => {
  for (const line of [
    'nemia factory upgrade made --to 0.2.0 --dry-run',
    'nemia factory adopt made --template /t --dry-run',
    'nemia factory upgrade made --to 0.2.0 --template /srv/t-1.tgz --set github=true --set org=acme,core --dry-run',
    'nemia factory upgrade made --dry-run --to 0.2.0',
  ])
    test(`a dry run is no ask: ${line}`, () => {
      assert.equal(decided(line), undefined, line);
    });
  for (const line of [
    'nemia factory upgrade made --to 0.2.0',
    'nemia factory adopt made --template /t --plan sha256:0a1b',
    'nemia factory upgrade made --to 0.2.0 --template --dry-run',
    'nemia factory upgrade made --to 0.2.0 --set "a --dry-run"',
    'nemia factory upgrade made --to 0.2.0 --set a\\ --dry-run',
    'nemia factory upgrade made --to 0.2.0 --set $X --dry-run',
    'nemia factory upgrade made --to {0.2.0,--template} --dry-run',
    'nemia factory upgrade made --to 0.2.* --dry-run',
    'nemia factory upgrade made --to 0.2.0 --template /t/[ab] --dry-run',
    'nemia factory upgrade made --to 0.2.0 --template ~/t --dry-run',
    'nemia factory upgrade made --to 0.2.0 #--dry-run',
    'nemia factory upgrade made --to 0.2.0 --dry-run && nemia get runs',
    'nemia factory upgrade made --to 0.2.0 --dry-run > out',
    'nemia factory add made --template /t',
    'nemia factory add made',
  ])
    test(`REFUSED to run unasked: ${line}`, () => {
      assert.equal(decided(line), 'ask', line);
    });
});

/** A floor of semi-auto over the store of the fixtures: `r` and `s` in pipao, at manual; `t` in hkb, at semi-auto; `gone` unread. */
const SCOPE: Scope = {
  atLeast: 'semi-auto',
  runOf: (runId) =>
    runId === 'gone' ? undefined : runId === 't' ? { factory: 'hkb', level: 'semi-auto' } : { factory: 'pipao', level: 'manual' },
  factoryOf: (factory) => (factory === 'hkb' ? 'semi-auto' : 'manual'),
};

/** Admission's answer for a shell line under `scope`. */
const scopedAnswer = (command: string, scope: Scope = SCOPE) =>
  admissionOf({ tool: 'Bash', input: { command }, cwd: '/w' }, TABLE, waitOf, scope);

/** A run where all agree: every condition holds, and it has cost $3. */
const ALL_AGREE: Facts = { recommends: true, checked: true, accepted: true, withinBudget: true, nothingOpen: true, spend: 3 };

/**
 * What admission reads at auto: `list` in force, `r`'s factory at `level`, its facts `facts` or none (`unread`), the yes an approval of
 * its step gives (`form`, or none: `unread`), and no other run.
 */
const atAuto = (
  list: readonly PolicyRule[],
  level: Level = 'auto',
  facts: Facts | 'unread' = ALL_AGREE,
  form: ApproveForm | 'unread' = 'gate',
) =>
  ({
    list,
    levelOf: (runId) => (runId === 'r' ? level : undefined),
    factsOf: (runId) => (runId === 'r' && facts !== 'unread' ? facts : undefined),
    formOf: (runId) => (runId === 'r' && form !== 'unread' ? form : undefined),
  }) satisfies PolicyReads;

/** Admission's decision for a shell line at auto, or undefined for none. */
const decidedAt = (command: string, auto: PolicyReads | undefined) =>
  admissionOf({ tool: 'Bash', input: { command }, cwd: '/w' }, TABLE, waitOf, undefined, auto)?.decision;

/** A rule the person confirmed: a try of any step, unasked, where all agree. */
const TRIES: PolicyRule = { id: 'tries', answer: 'retry', when: ['recommends', 'checked', 'accepted', 'withinBudget', 'nothingOpen'] };

describe('`admissionOf` under her floor and at auto: below the floor denied, unread asked, and an answer the rules allow given unasked', () => {
  for (const line of [
    'nemia approve r gate',
    'nemia record r',
    'nemia delete runs/r',
    'nemia delete runs r --delete-branches',
    'nemia delete --delete-branches runs/r',
    'nemia delete runs --delete-branches r',
    'nemia delete runs/t r',
    'nemia delete factories/hkb acme',
    'nemia delete factories/acme',
    'nemia delete hires/make.code -n acme',
    'nemia delete schedules/nightly -n acme',
    'nemia delete triggers/push -n acme',
    'nemia delete mcpservers/docs -n acme',
    'nemia delete volumes/notes --namespace acme',
    'nemia apply -f hire.yaml -n acme',
    'nemia apply -f factory.yaml --namespace=acme',
    'nemia start ./brief.md --factory pipao',
    'nemia level semi-auto --factory pipao --for 2h',
    'nemia factory words pipao --clear-instruction',
    'nemia factory words pipao --store',
    'nemia record t && nemia hold s',
    'nemia record r 2>/dev/null',
    'nemia policy reach nemia --factory acme',
    'nemia policy reach nemia --run r',
  ])
    test(`REFUSED: a call on a run or a factory below the floor is denied, whatever its class: ${line}`, () => {
      assert.equal(scopedAnswer(line)?.decision, 'deny', line);
    });
  test('REFUSED to pass unscoped: a delete of runs or factories that names none is asked', () => {
    assert.equal(scopedAnswer('nemia delete runs')?.decision, 'ask');
    assert.equal(scopedAnswer('nemia delete factories --delete-branches')?.decision, 'ask');
  });
  test('a denial names the run, its factory and level, the floor, and the command that raises it', () => {
    names(scopedAnswer('nemia hold r')?.message, 'nemia hold r', 'r of the factory pipao', 'at manual', 'below semi-auto');
    names(scopedAnswer('nemia hold r')?.message, 'nemia level semi-auto --factory pipao [--for <duration>]');
  });
  test('every factory at the floor or above: the scope answers as no scope does', () => {
    const open: Scope = { atLeast: 'semi-auto', runOf: () => ({ factory: 'hkb', level: 'semi-auto' }), factoryOf: () => 'semi-auto' };
    for (const line of ['nemia approve r gate', 'nemia record r', 'nemia retry r check --recheck', 'nemia start x.md --factory hkb', 'ls'])
      assert.deepEqual(scopedAnswer(line, open), answerOf(line), line);
    assert.equal(scopedAnswer('nemia record t'), undefined, 'a run of a factory above the floor is hers to read');
    assert.equal(
      scopedAnswer('nemia policy reach nemia --factory acme', open),
      undefined,
      'what her rules reach in a factory at her floor',
    );
  });
  test('REFUSED to pass unread: a run that does not read, and a scoped command whose words do not parse, are asked', () => {
    names(scopedAnswer('nemia record gone')?.message, 'names gone', 'does not read');
    assert.equal(scopedAnswer('nemia record gone')?.decision, 'ask');
    assert.equal(scopedAnswer('nemia record t --frob')?.decision, 'ask');
  });
  test("at auto, an answer the confirmed list allows in the run's state is given unasked", () => {
    assert.equal(decidedAt('nemia approve r gate', atAuto(listInForce(undefined))), undefined);
    assert.equal(decidedAt('nemia retry r gate', atAuto([DEFAULT_POLICY, TRIES])), undefined);
    assert.equal(decidedAt('nemia approve r gate && nemia retry r gate', atAuto([DEFAULT_POLICY, TRIES])), undefined, 'each allowed');
  });
  test('REFUSED at semi-auto: the same state asks, and so does a session handed no list, at auto', () => {
    assert.equal(decidedAt('nemia approve r gate', atAuto(listInForce(undefined), 'semi-auto')), 'ask');
    assert.equal(decidedAt('nemia approve r gate', atAuto(listInForce(undefined), 'manual')), 'ask');
    assert.equal(decidedAt('nemia approve r gate', undefined), 'ask');
  });
  test('REFUSED: a rule nobody confirmed allows nothing; a list with the default dropped allows no approval', () => {
    assert.equal(decidedAt('nemia retry r gate', atAuto(listInForce(undefined))), 'ask', 'only the default is in force');
    assert.equal(decidedAt('nemia approve r gate', atAuto(listInForce([TRIES]))), 'ask');
    assert.equal(decidedAt('nemia approve r gate', atAuto(listInForce([]))), 'ask');
  });
  test('REFUSED at auto: a state where one condition fails, a run whose facts or level do not read, and an answer naming no step', () => {
    assert.equal(decidedAt('nemia approve r gate', atAuto([DEFAULT_POLICY], 'auto', { ...ALL_AGREE, checked: false })), 'ask');
    assert.equal(decidedAt('nemia approve r gate', atAuto([DEFAULT_POLICY], 'auto', 'unread')), 'ask');
    assert.equal(decidedAt('nemia approve q gate', atAuto([DEFAULT_POLICY])), 'ask');
    assert.equal(decidedAt('nemia round r', atAuto([DEFAULT_POLICY])), 'ask', 'a round is no answer a rule gives');
    assert.equal(decidedAt('nemia accept r review', atAuto([DEFAULT_POLICY], 'auto', ALL_AGREE, 'loop')), 'ask', 'nor a loop ended');
  });
  test("REFUSED at auto: a round, and an approval that ends a loop out of rounds, are the person's whatever the rules allow", () => {
    const loose = [DEFAULT_POLICY, TRIES];
    assert.equal(decidedAt('nemia retry r review --round', atAuto(loose)), 'ask');
    assert.equal(decidedAt('nemia round r review', atAuto(loose)), 'ask', 'its former spelling, read as retry --round');
    assert.equal(decidedAt('nemia approve r review --message x', atAuto(loose, 'auto', ALL_AGREE, 'loop')), 'ask');
    assert.equal(decidedAt('nemia accept r review --message x', atAuto(loose, 'auto', ALL_AGREE, 'loop')), 'ask', 'its former spelling');
    assert.equal(decidedAt('nemia approve r review --message x', atAuto(loose, 'auto', ALL_AGREE, 'unread')), 'ask', 'a yes not read');
    assert.equal(decidedAt('nemia approve r review --message x', atAuto(loose)), undefined, 'at its gate, the rule gives it');
  });
  test("REFUSED at auto: a try that raises a step's cap, whatever the rules allow", () => {
    assert.equal(decidedAt('nemia retry r gate --budget 5', atAuto([DEFAULT_POLICY, TRIES])), 'ask');
    assert.equal(decidedAt('nemia retry r gate --budget=5', atAuto([DEFAULT_POLICY, TRIES])), 'ask');
  });
  test("REFUSED at auto: a confirm or a drop of a rule, and a factory's add, adopt, upgrade and resolve, are asked every time", () => {
    for (const line of [
      'nemia policy confirm nemia tries',
      "nemia policy confirm nemia tries --words 'Try implement again on its own once its check passed and it has cost under $20.'",
      'nemia policy confirm nemia tries --words "Try implement again on its own."',
      'nemia policy rm nemia default',
      'nemia record r && nemia policy confirm nemia tries',
      'nemia auto drop nemia default',
      'nemia factory add made --template /t --volume /r:rw',
      'nemia factory upgrade made --to 0.2.0',
      'nemia factory adopt made --template /t --plan sha256:0a1b',
      "nemia factory resolve made 'workflows/dev/review.md#rounds' --theirs",
    ])
      assert.equal(decidedAt(line, atAuto([DEFAULT_POLICY, TRIES])), 'ask', line);
  });
  test("the rules' read and a factory's plan are no ask, at auto", () => {
    assert.equal(decidedAt('nemia policy nemia', atAuto([DEFAULT_POLICY])), undefined, 'the read is no ask');
    assert.equal(decidedAt('nemia factory upgrade made --to 0.2.0 --dry-run', atAuto([DEFAULT_POLICY])), undefined, 'the plan is no ask');
    assert.equal(
      decidedAt('nemia factory adopt made --dry-run --template /t', atAuto([DEFAULT_POLICY])),
      undefined,
      "a takeover's plan is no ask",
    );
  });
});

test('REFUSED to name a factory unscoped: every factory verb but the two that file a new factory takes it under the key admission reads', () => {
  const unscoped = TABLE.filter((e) => e.name.startsWith('factory ') && e.name !== 'factory add')
    .filter((e) => (e.spec?.positionals.length ?? 0) > 0 && e.spec?.positionals[0].key !== 'factory')
    .map((e) => e.name);
  assert.deepEqual(unscoped, []);
});

describe("an agent's `factory words` line is read only where the shell leaves its words alone: a flag that writes a definition cannot hide in a brace, glob, quote or escape", () => {
  for (const line of [
    'nemia factory words acme --{rules,store}',
    'nemia factory words acme --r[u]les r.md',
    'nemia factory words acme --rule? r.md',
    'nemia factory words acme "--rules" r.md',
    "nemia factory words acme '--clear-rules'",
    'nemia factory words acme --ru\\les r.md',
    'nemia factory words acme --${X}rules r.md',
    'nemia factory words acme --path p; echo',
    'nemia factory words acme --store > out',
    'nemia "factory" words acme',
  ])
    test(`REFUSED: ${line}`, () => {
      assert.equal(decided(line), 'deny', line);
    });
  for (const line of ['nemia factory words acme', 'nemia factory words acme --store', 'nemia factory words acme --rules r.md'])
    test(`a plain line is left to the fence: ${line}`, () => {
      assert.equal(decided(line), undefined, line);
    });
  test('a line of another command is none of its business', () => {
    assert.equal(decided('nemia get factories "acme" | head'), undefined);
  });
});
