/**
 * The selector grammar of the feed: every malformed form refused by name, the reserved keys a label may not take, what a line offers a
 * selector, and the selections a person types — by factory, by workflow in a factory, by step, by agent, by agent on a step, and by an
 * agent across a factory — each failing when one clause of it is dropped.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { names } from '../../test/assessed.ts';
import { startedLine, upgraded, type FeedLabels, type FeedLine } from '../feed/index.ts';
import { proposalLine } from '../proposal/news.ts';
import { aProposal } from '../../test/proposal-walks.ts';
import { stepLabels } from '../telemetry/telemetry.ts';
import {
  labelKeysRefusal,
  LABEL_KEYS,
  parseSelectors,
  RESERVED_KEYS,
  selectableOf,
  SELECTABLE_KEYS,
  selectorsRefusal,
  selects,
  selectsLabels,
} from './selector.ts';

const AT = '2026-10-16T12:00:00.000Z';

/** A step's line of the feed as the tick signs one, its labels built field by field, never spread from another line. */
const step = (
  { run, factory, workflow, name, agent }: { run: string; factory: string; workflow: string; name: string; agent: string },
  word = 'running',
  note?: string,
) =>
  upgraded({
    at: AT,
    run,
    step: name,
    word,
    ...(note !== undefined ? { note } : {}),
    involved: { kind: 'Step', name: `${run}/${name}` },
    labels: { run, factory, workflow, step: name, agent },
  });

/**
 * A step with no agent, its line's labels written by the one writer of a step's labels (`stepLabels` → `stepKeys`, `src/meter/step.ts`),
 * which says `agent: none` where a step has none: so what a selector does with such a line is held to what the tick actually signs.
 */
const agentless = ({ run, factory, workflow, name }: { run: string; factory: string; workflow: string; name: string }) =>
  upgraded({
    at: AT,
    run,
    step: name,
    word: 'running',
    involved: { kind: 'Step', name: `${run}/${name}` },
    labels: stepLabels({ id: run, factory, workflowDir: `/workflows/${workflow}` }, { name, kind: 'step' as const, after: [], body: '' }),
  });

/** A run's own line, which carries no step and no agent. */
const runLine = (run: string, factory: string, workflow: string, word = 'running') =>
  upgraded({ at: AT, run, word, involved: { kind: 'Run', name: run }, labels: { run, factory, workflow } });

const ADA_IMPLEMENT = step({ run: 'r-1', factory: 'nemia', workflow: 'build', name: 'implement', agent: 'ada' });
const ADA_DESIGN = step({ run: 'r-2', factory: 'nemia', workflow: 'quick', name: 'design', agent: 'ada' });
const ADA_QUICK = step({ run: 'r-5', factory: 'nemia', workflow: 'quick', name: 'implement', agent: 'ada' });
const AGORA_IMPLEMENT = step({ run: 'r-3', factory: 'pipao', workflow: 'build', name: 'implement', agent: 'agora' });
const AGORA_REVIEW = step({ run: 'r-7', factory: 'nemia', workflow: 'build', name: 'review', agent: 'agora' });
const SELDON_DESIGN = step({ run: 'r-6', factory: 'pipao', workflow: 'build', name: 'design', agent: 'seldon' });
const IRIS_INTAKE = step({ run: 'r-4', factory: 'pipao', workflow: 'intake', name: 'interview', agent: 'iris' });
const NO_AGENT = agentless({ run: 'r-8', factory: 'pipao', workflow: 'intake', name: 'file' });
const RUN_LINE = runLine('r-1', 'nemia', 'build');
const DAEMON = startedLine(4242, { kind: 'none' }, AT, Date.parse(AT));

/** The store's line of the feed, its pause put or lifted, built whole as the feed signs one: of no run, carrying no labels. */
const storeLine = (word: string) =>
  upgraded({ at: AT, store: 'store', word, note: `since ${AT}`, involved: { kind: 'Store', name: 'store' }, labels: {} });
const STORE_PAUSED = storeLine('store paused');
const STORE_RESUMED = storeLine('store resumed');
const EVERY: readonly FeedLine[] = [
  ADA_IMPLEMENT,
  ADA_DESIGN,
  ADA_QUICK,
  AGORA_IMPLEMENT,
  AGORA_REVIEW,
  SELDON_DESIGN,
  IRIS_INTAKE,
  NO_AGENT,
  RUN_LINE,
  DAEMON,
  STORE_PAUSED,
  STORE_RESUMED,
];

/**
 * A key spelled as no Kubernetes key is, in each form a clause takes: a name that opens on a dash, a prefix that is no lowercase DNS
 * subdomain, two slashes, a prefix written empty, no name after the slash. The key is named, and the grammar said.
 */
const MISSPELLED = [
  ['-x=1', '-x'],
  ['-x', '-x'],
  ['-x in (a)', '-x'],
  ['No.pe/x=1', 'No.pe/x'],
  ['team_x/x', 'team_x/x'],
  ['-a/x notin (a)', '-a/x'],
  ['a/b/c=1', 'a/b/c'],
  ['/x=1', '/x'],
  ['x/ in (a)', 'x/'],
] as const;

/** A filing stamps its run's person labels beside the closed five; `FeedLabels` names only those five, hence the cast. */
const PERSON_LABELLED = {
  run: 'r-10',
  factory: 'acme',
  workflow: 'build',
  step: 'implement',
  agent: 'implementer',
  team: 'core',
} as FeedLabels;

/** What each line is about, in a word a person tells it by. */
const about = (l: FeedLine) =>
  'daemon' in l
    ? `pid ${l.daemon}`
    : 'store' in l
      ? `store: ${l.word}`
      : 'factory' in l
        ? `factory: ${l.factory}`
        : 'proposal' in l
          ? `proposal: ${l.proposal}`
          : `${l.run}/${l.step ?? '—'}`;

/** The lines of `EVERY` the selectors `values` spell select, by what each line is about. */
const selected = (values: readonly string[]) => {
  assert.equal(selectorsRefusal(values), undefined, values.join(' | '));
  const sel = parseSelectors(values);
  return EVERY.filter((l) => selects(sel, l)).map(about);
};

describe('selectorsRefusal and labelKeysRefusal: the keys a selector may name, and every malformed selector or reserved label refused by name', () => {
  test("a selector names a key of a feed line or a person's label, and the message is none of them", () => {
    assert.deepEqual([...SELECTABLE_KEYS], [...LABEL_KEYS, ...RESERVED_KEYS]);
    names(selectorsRefusal(['message=hi']), 'message', 'run, factory, workflow, step, agent, kind');
    names(selectorsRefusal(['message']), 'message');
    assert.equal(ADA_IMPLEMENT.message !== undefined, true, 'the line does carry a message');
    assert.equal(selectableOf(ADA_IMPLEMENT).message, undefined, 'and no selector reads it');
  });
  test('every label a line can carry is a key a selector may name', () => {
    const every: Required<FeedLabels> = { run: 'r-1', factory: 'nemia', workflow: 'build', step: 'implement', agent: 'ada' };
    assert.deepEqual([...LABEL_KEYS], Object.keys(every), 'a label the list forgets is no key of a selector, and selects nothing live');
    const carries = upgraded({
      at: AT,
      run: 'r-1',
      step: 'implement',
      word: 'running',
      involved: { kind: 'Step', name: 'r-1/implement' },
      labels: every,
    });
    const on = selectableOf(carries);
    for (const key of Object.keys(every)) assert.equal(on[key], every[key], key);
    for (const key of Object.keys(every)) assert.equal(selectorsRefusal([`${key}=${every[key]}`]), undefined, key);
  });
  test('a label may not take a reserved name of a line, and the refusal names it', () => {
    assert.equal(labelKeysRefusal(LABEL_KEYS), undefined, 'the labels the feed ships with take none');
    assert.equal(LABEL_KEYS.length, 5, 'and the list it is asked of is every label there is, held above');
    names(
      labelKeysRefusal(['run', 'reason', 'agent']),
      'reason is a reserved key',
      'kind, reason, on, via, type, waits, source',
      'name the label',
    );
    for (const key of RESERVED_KEYS) assert.match(labelKeysRefusal(['run', key]) ?? '', new RegExp(`^${key} is a reserved key`));
  });
  test('every malformed selector is refused by name, and says what the grammar takes', () => {
    const refusal = (value: string) => selectorsRefusal([value]) ?? '(taken)';
    assert.match(refusal(''), /^"" is no selector: it holds no clause/);
    assert.match(refusal(','), /^"," is no selector: it holds no clause/);
    assert.match(refusal('factory=nemia,'), /^a selector holds an empty clause/);
    assert.match(refusal('factory==nemia'), /^"factory==nemia" compares with ==/);
    assert.match(refusal('factory==nemia'), /compares with one =/);
    assert.match(refusal('factory nemia'), /^"factory nemia" is no clause of a selector/);
    assert.match(refusal('factory nemia'), /it names no operator/);
    assert.match(refusal('factory in nemia'), /^"factory in nemia" names a list/);
    assert.match(refusal('factory in nemia'), /with no \(values\) after in/);
    assert.match(refusal('factory notin nemia'), /names a list and spells it with no \(values\) after notin/);
    assert.match(refusal('factory in (nemia'), /^"factory in \(nemia" leaves a \( open/);
    assert.match(refusal('factory in ()'), /^factory in \(\) takes a value at least/);
    assert.match(refusal('factory in (nemia,)'), /^factory in \(nemia,\) holds an empty value/);
    assert.match(refusal('factory='), /^factory= takes a value/);
    assert.match(refusal('factory!='), /^factory!= takes a value/);
    assert.match(refusal('factory=(x)'), /^"\(x\)" is no value of a selector/);
    assert.match(refusal('factory=(x)'), /reads \( \) and , itself/);

    for (const [value, key] of MISSPELLED) names(selectorsRefusal([value]), JSON.stringify(key), '-l <key>=<value>');
    for (const value of [
      'factory=nemia',
      'factory!=nemia',
      'factory in (nemia,pipao)',
      'reason notin (Running)',
      'agent',
      'kind=Step',
      'team=core',
      'nope=1',
      'my.key_2 in (a,b)',
    ])
      assert.equal(selectorsRefusal([value]), undefined, value);
    assert.match(selectorsRefusal(['factory=nemia', 'bad==x']) ?? '', /compares with ==/, 'every selector given is checked');
  });
});

describe('selects and selectableOf: what a signed line offers a selector, and the lines each selection a person types takes', () => {
  test('a selector reads the keys a signed line carries, and nothing it does not', () => {
    assert.deepEqual(selectableOf(ADA_IMPLEMENT), {
      run: 'r-1',
      factory: 'nemia',
      workflow: 'build',
      step: 'implement',
      agent: 'ada',
      kind: 'Step',
      reason: 'Running',
      type: 'Normal',
      source: 'tick',
    });
    assert.deepEqual(selectableOf(DAEMON), { kind: 'Daemon', reason: 'DaemonStarted', type: 'Normal', source: 'daemon' });
    assert.deepEqual(selectableOf(STORE_PAUSED), { kind: 'Store', reason: 'StorePaused', type: 'Normal', source: 'person' });
    const gate = step({ run: 'r-9', factory: 'nemia', workflow: 'build', name: 'design', agent: 'seldon' }, 'awaiting approval');
    assert.equal(selectableOf(gate).waits, 'person', 'a line that waits on a person says so under waits');
  });
  test('`=` and `in` never match a key the line does not carry, and `!=`, `notin` and a bare key tell it from a value', () => {
    assert.deepEqual(selected(['factory=nemia']), ['r-1/implement', 'r-2/design', 'r-5/implement', 'r-7/review', 'r-1/—']);
    assert.deepEqual(
      selected(['factory!=nemia']),
      ['r-3/implement', 'r-6/design', 'r-4/interview', 'r-8/file', 'pid 4242', 'store: store paused', 'store: store resumed'],
      "a daemon's line carries no factory, nor the store's",
    );
    assert.deepEqual(selected(['agent']), [
      'r-1/implement',
      'r-2/design',
      'r-5/implement',
      'r-3/implement',
      'r-7/review',
      'r-6/design',
      'r-4/interview',
      'r-8/file',
    ]);
    assert.deepEqual(selected(['waits']), [], 'and no line of these waits on a person');
    assert.deepEqual(
      selected(['reason notin (Running)']),
      ['pid 4242', 'store: store paused', 'store: store resumed'],
      'a line with another reason, and one with none, are selected',
    );
  });
  test("kind=Store takes the store's lines alone, and reason=StorePaused its put alone", () => {
    assert.deepEqual(selected(['kind=Store']), ['store: store paused', 'store: store resumed']);
    assert.equal(
      selected(['kind!=Store']).some((l) => l.startsWith('store')),
      false,
      'and kind!=Store leaves both out',
    );
    assert.equal(selected(['kind!=Store']).length, EVERY.length - 2, 'and takes every other line');
    assert.deepEqual(selected(['reason=StorePaused']), ['store: store paused']);
    assert.deepEqual(selected(['source=person,kind=Store']), ['store: store paused', 'store: store resumed']);
  });
  test("kind=Factory and reason=ConflictsPending take a factory's conflicts line, and kind=Store does not", () => {
    const pending = upgraded({
      at: AT,
      factory: 'acme',
      word: 'conflicts pending',
      note: 'agents/coder.md: choose one',
      involved: { kind: 'Factory', name: 'acme' },
      labels: { factory: 'acme' },
      reason: 'ConflictsPending',
    });
    assert.deepEqual(selectableOf(pending), {
      factory: 'acme',
      kind: 'Factory',
      reason: 'ConflictsPending',
      type: 'Normal',
      source: 'tick',
    });
    for (const typed of ['kind=Factory', 'reason=ConflictsPending', 'factory=acme', 'kind=Factory,reason=ConflictsPending'])
      assert.equal(selects(parseSelectors([typed]), pending), true, typed);
    for (const typed of ['kind=Store', 'reason=ToolDenied', 'waits', 'type=Warning'])
      assert.equal(selects(parseSelectors([typed]), pending), false, typed);
  });
  test('AND within one selector, OR across two', () => {
    assert.deepEqual(selected(['factory=nemia,workflow=build,agent=ada,step=implement']), ['r-1/implement']);
    assert.deepEqual(selected(['factory=nemia,agent=iris']), [], 'a clause that holds of no line selects none');
    assert.deepEqual(selected(['agent=iris', 'agent=agora']), ['r-3/implement', 'r-7/review', 'r-4/interview']);
  });
  test('the selections a person types, each failing when one clause of it is dropped', () => {
    const cases: Array<{ typed: string; selects: string[]; drop: string; then: string[] }> = [
      {
        typed: 'factory=nemia',
        selects: ['r-1/implement', 'r-2/design', 'r-5/implement', 'r-7/review', 'r-1/—'],
        drop: 'factory=nemia',
        then: [],
      },
      {
        typed: 'factory=nemia,workflow=build',
        selects: ['r-1/implement', 'r-7/review', 'r-1/—'],
        drop: 'factory=nemia',
        then: ['r-1/implement', 'r-3/implement', 'r-7/review', 'r-6/design', 'r-1/—'],
      },
      {
        typed: 'workflow=build,step=implement',
        selects: ['r-1/implement', 'r-3/implement'],
        drop: 'workflow=build',
        then: ['r-1/implement', 'r-5/implement', 'r-3/implement'],
      },
      { typed: 'agent=ada', selects: ['r-1/implement', 'r-2/design', 'r-5/implement'], drop: 'agent=ada', then: [] },
      { typed: 'agent=ada,step=design', selects: ['r-2/design'], drop: 'agent=ada', then: ['r-2/design', 'r-6/design'] },
      { typed: 'factory=pipao,agent=agora', selects: ['r-3/implement'], drop: 'factory=pipao', then: ['r-3/implement', 'r-7/review'] },
    ];
    const whole: string[] = EVERY.map(about);
    for (const c of cases) {
      assert.deepEqual(selected([c.typed]), c.selects, c.typed);
      const left = c.typed
        .split(',')
        .filter((clause) => clause !== c.drop)
        .join(',');
      const after = left ? selected([left]) : whole;
      assert.notDeepEqual(after, c.selects, `${c.typed} without ${c.drop || 'its one clause'} must not select the same lines`);
      if (left) assert.deepEqual(after, c.then, left);
    }
  });
  test('waits=person takes a proposal that waits, filed or to be proposed again, and not one dropped; kind=Proposal takes each', () => {
    const lines = (['file', 'fail', 'drop'] as const).flatMap((happening) => {
      const line = proposalLine(aProposal(`set-${happening}`), happening, AT);
      return line === undefined ? [] : [line];
    });
    const taken = (value: string) => lines.filter((l) => selects(parseSelectors([value]), l)).map((l) => l.proposal);
    assert.deepEqual(taken('waits=person'), ['set-file', 'set-fail']);
    assert.deepEqual(taken('kind=Proposal'), ['set-file', 'set-fail', 'set-drop']);
  });
  test('a step with no agent carries agent: none, which the bare clause takes and agent!=none leaves out', () => {
    assert.equal(selectableOf(NO_AGENT).agent, 'none', 'the one writer of a step’s labels gives an agentless step the word none');
    assert.equal(selected(['agent']).includes('r-8/file'), true, 'so the bare agent clause takes its line: the key is there');
    assert.equal(selected(['agent!=none']).includes('r-8/file'), false, 'and agent!=none is how a person leaves agentless steps out');
    assert.deepEqual(
      selected(['agent!=none']),
      [
        'r-1/implement',
        'r-2/design',
        'r-5/implement',
        'r-3/implement',
        'r-7/review',
        'r-6/design',
        'r-4/interview',
        'r-1/—',
        'pid 4242',
        'store: store paused',
        'store: store resumed',
      ],
      'a line that carries no agent at all is still taken by !=, as of any key it does not carry',
    );
    assert.deepEqual(selected(['agent=none']), ['r-8/file'], 'and agent=none takes the agentless steps alone');
  });
  test("a person's label on the line's run is a key a selector reads, and one no line carries selects nothing", () => {
    const labelled = upgraded({
      at: AT,
      run: 'r-10',
      step: 'implement',
      word: 'running',
      involved: { kind: 'Step', name: 'r-10/implement' },
      labels: PERSON_LABELLED,
    });
    assert.equal(selectableOf(labelled).team, 'core');
    assert.equal(selects(parseSelectors(['team=core']), labelled), true, 'team=core takes the line labelled so');
    assert.equal(selects(parseSelectors(['team=web']), labelled), false, 'and another value leaves it out');
    assert.deepEqual(selected(['team=core']), [], 'and no line that carries no team');
    assert.deepEqual(selected(['nope=1']), [], 'a key no line carries is no refusal, and selects nothing');
  });
  test('selectsLabels holds each operator of a clause over a flat map', () => {
    const map = { team: 'core', workflow: 'build', factory: 'acme' };
    for (const [typed, taken] of [
      ['team=core', true],
      ['team=web', false],
      ['team!=web', true],
      ['team!=core', false],
      ['owner!=implementer', true],
      ['team in (core,web)', true],
      ['team in (web,cli)', false],
      ['owner in (implementer)', false],
      ['team notin (web)', true],
      ['team notin (core)', false],
      ['owner notin (implementer)', true],
      ['team', true],
      ['owner', false],
      ['team=core,workflow=build', true],
      ['team=core,workflow=quick', false],
    ] as const) {
      assert.equal(selectorsRefusal([typed]), undefined, typed);
      assert.equal(selectsLabels(parseSelectors([typed]), map), taken, typed);
    }
    assert.equal(selectsLabels(parseSelectors(['team=web', 'workflow=build']), map), true, 'OR across selectors');
    assert.equal(selectsLabels([], map), true, 'and no selector takes every map');
  });
  test('a key may take a prefix, in each form a clause takes, and two clauses on prefixed keys hold of a map that carries both', () => {
    const both = 'team.example/stage=sprint,team.example/state=ready-to-work';
    for (const [labels, taken] of [
      [{ 'team.example/stage': 'sprint', 'team.example/state': 'ready-to-work' }, true],
      [{ 'team.example/stage': 'backlog', 'team.example/state': 'ready-to-work' }, false],
      [{ 'team.example/stage': 'sprint', 'team.example/state': 'refine' }, false],
      [{ 'team.example/stage': 'sprint' }, false],
      [{ 'team.example/state': 'ready-to-work' }, false],
      [{ stage: 'sprint', state: 'ready-to-work' }, false],
      [{}, false],
    ] as const) {
      assert.equal(selectorsRefusal([both]), undefined, both);
      assert.equal(selectsLabels(parseSelectors([both]), labels), taken, JSON.stringify(labels));
    }
    const map = { 'team.example/stage': 'sprint' };
    for (const typed of ['team.example/stage in (sprint)', 'team.example/stage', 'team.example/stage!=backlog']) {
      assert.equal(selectorsRefusal([typed]), undefined, typed);
      assert.equal(selectsLabels(parseSelectors([typed]), map), true, typed);
    }
  });
  test('a lifecycle event is taken by a selector that names it, and by no other', () => {
    const event = upgraded({ at: AT, run: 'r-1', word: 'run started', reason: 'RunStarted', lifecycle: 'v1', labels: { run: 'r-1' } });
    for (const [typed, taken] of [
      ['lifecycle=v1', true],
      ['lifecycle', true],
      ['reason=RunStarted', true],
      ['run=r-1', false],
      ['reason!=Waiting', false],
    ] as const)
      assert.equal(selects(parseSelectors([typed]), event), taken, typed);
    assert.equal(selects([], event), false, 'no selector takes the lines written for a person alone');
  });
  test('a label a run was given as lifecycle before the key was reserved makes no line of it a lifecycle event', () => {
    const labels: FeedLabels = { run: 'r-1', lifecycle: 'v1' };
    const line = upgraded({ at: AT, run: 'r-1', word: 'running', labels });
    assert.equal(selects(parseSelectors(['lifecycle=v1']), line), false);
    assert.equal(selects([], line), true, 'and who reads the feed today still reads it');
  });
  test('whose decision an answer was is a key: each word its own lines, and `notin` both the lines that say neither', () => {
    const line = (more: object) => upgraded({ at: AT, run: 'r-1', step: 'plan', word: 'approved', ...more });
    const own = line({ decided: { how: 'own' } });
    const relayed = line({ decided: { how: 'relayed', of: 'ann' } });
    const unsaid = line({});
    const labelled = line({ labels: { run: 'r-1', decided: 'own' } satisfies FeedLabels });
    for (const [typed, taken] of [
      ['decided=own', [true, false, false, false]],
      ['decided=relayed', [false, true, false, false]],
      ['decided notin (own,relayed)', [false, false, true, true]],
    ] as const)
      assert.deepEqual(
        [own, relayed, unsaid, labelled].map((l) => selects(parseSelectors([typed]), l)),
        taken,
        typed,
      );
  });
  test('no selector at all selects every line', () => {
    assert.deepEqual(parseSelectors([]), []);
    assert.equal(
      EVERY.every((l) => selects([], l)),
      true,
    );
  });
});
