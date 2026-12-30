/**
 * The ways steps do not form a workflow, as `validate` reads them together — and as `parseFolder` reads a folder's text into them, for
 * the rules that need a step's file (a schema beside it, a key read on its own). One table of structure rules, a row each, then the
 * focused cases of `orderSteps`, `terminalSteps`, `fansOut` and `loopSpan`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { fansOut, isFolderTeam, loopSpan, orderSteps, terminalSteps, validate } from './validate.ts';
import { parseWorkflow } from './step-file.ts';
import { parseFolder } from '../folder/folder.ts';
import { sessionContext } from '../keys/index.ts';
import { DEFAULT_ROUNDS, stepPlace, WorkflowError, type StepSpec } from '../step/step.ts';

const step = (name: string, after: string[] = []) => ({ name, kind: 'step' as const, after, body: 'do a thing' }) satisfies StepSpec;

/** A strict output schema: `findings`, each a file, a line and what would go wrong. */
const FINDINGS = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: { file: { type: 'string' }, line: { type: ['integer', 'null'] }, what: { type: 'string' } },
        required: ['file', 'line', 'what'],
        additionalProperties: false,
      },
    },
  },
  required: ['findings'],
  additionalProperties: false,
};

/** `FINDINGS`, and `again`: what a step with `loop:` declares. */
const LOOPING = { ...FINDINGS, properties: { ...FINDINGS.properties, again: { type: 'boolean' } }, required: ['findings', 'again'] };

/** A step `loop:`-ing back to `target`, declaring `again`, as a folder would load it. */
const looping = (name: string, after: string[], target: string) =>
  ({
    ...step(name, after),
    loop: target,
    rounds: DEFAULT_ROUNDS,
    output: { file: `${name}.json`, schema: LOOPING as never },
  }) satisfies StepSpec;

/**
 * A folder read from its text: `implement`, then `review` declaring `output: review.schema.json` with `reviewKeys` beside it, then
 * whatever `files` add or replace — a step by its name and text, a schema by its file and object; `null` leaves a file out.
 */
const folderOf = (reviewKeys: string | null, files: Record<string, string | object | null> = {}) => {
  const all: Record<string, string | object | null> = {
    implement: '---\nkind: step\nplace: git\n---\nimplement it\n',
    ...(reviewKeys === null
      ? {}
      : { review: `---\nkind: step\nafter: implement\nplace: git\noutput: review.schema.json\n${reviewKeys}\n---\nreview it\n` }),
    'review.schema.json': LOOPING,
    ...files,
  };
  const steps = Object.entries(all).filter(([name, text]) => !name.endsWith('.json') && typeof text === 'string') as Array<
    [string, string]
  >;
  const read = (file: string) => {
    const content = all[file];
    return content === undefined || content === null ? undefined : typeof content === 'string' ? content : JSON.stringify(content);
  };
  return parseFolder(steps, read) satisfies StepSpec[];
};

/** The text of a step file: its frontmatter `lines`, and a body. */
const fileOf = (lines: string) => `---\nkind: step\n${lines}\n---\nDo the work.\n`;

/** A team of steps in a line, each with the place `words` gives it: none is a step frozen before. */
const team = (...words: Array<'folder' | 'git' | undefined>) => {
  const made: StepSpec[] = words.map((word, i) => ({
    name: `s${i}`,
    kind: 'step' as const,
    after: i ? [`s${i - 1}`] : [],
    body: 'x',
    permissionMode: 'dontAsk',
    ...(word ? { place: word } : {}),
  }));
  return made;
};

const watcher = { name: 'supervise', kind: 'step' as const, after: [], body: 'x', slot: 'none' } as StepSpec;
const replies = { type: 'object', properties: { replies: { type: 'string' } }, required: ['replies'], additionalProperties: false };
const docs = { docs: '---\nkind: step\nafter: implement\nplace: git\n---\ndocument it\n' };
/** implement and `respond` continuing its session, `extra` beside them. */
const resumed = (implement: string, respond: string, extra: Array<[string, string]> = []) =>
  parseFolder([
    ['implement', `---\nkind: step\nplace: git\n${implement}\n---\nimplement it\n`],
    ['respond', `---\nkind: step\nresume: implement\nplace: git\n${respond}\n---\nanswer it\n`],
    ...extra,
  ]);
const respond = (keys: string) => ({ respond: `---\nkind: step\nplace: git\n${keys}\n---\nanswer it\n` });

/** A row: what it reads, and the reason and field of each cause its refusal carries — or nothing, for a structure that loads. */
type Row = { row: string; run: () => unknown; causes?: [reason: string, field: string][] };

/** A gate that asks a yes for files under `docs/`. */
const gateFiles = { gate: true as const, gateFiles: { paths: ['docs/**'], changes: ['modified' as const] } };

/** `build ⇄ check`, then `more` after `check`. */
const pastALoop = (more: Partial<StepSpec>) =>
  validate([step('build'), { ...step('check', ['build']), loop: 'build', rounds: 3 }, { ...step('ship', ['check']), ...more }]);

/** `gather` after `after`, run on what finished of them. */
const ruled = (after: string[]) => ({ ...step('gather', after), triggerRule: 'all_done_min_one_success' as const });

const command = { kind: 'command' as const, run: 'true', agent: { name: 'clerk', body: '', keys: [], given: {} } };

const ROWS: Row[] = [
  {
    row: 'gate: files on a step, and on a command past a loop',
    run: () => [validate([{ ...step('a'), ...gateFiles }]), pastALoop({ ...command, ...gateFiles })],
  },
  {
    row: 'gate: files, REFUSED on a condition, which has no work to read',
    run: () => pastALoop({ kind: 'condition', routes: { yes: [], no: [] }, route: { kind: 'script', script: 'r.sh' }, ...gateFiles }),
    causes: [['FieldValueInvalid', 'steps[ship].gate']],
  },
  {
    row: 'gate: files, REFUSED on a step that works in a folder',
    run: () => validate([{ ...step('a'), place: 'folder', ...gateFiles }]),
    causes: [['FieldValueInvalid', 'steps[a].gate']],
  },
  {
    row: 'gate: files, REFUSED inside a loop',
    run: () =>
      validate([
        { ...step('build'), ...gateFiles },
        { ...step('check', ['build']), loop: 'build', rounds: 3 },
      ]),
    causes: [['FieldValueInvalid', 'steps[build].gate']],
  },
  {
    row: 'gate: files, REFUSED on a command with no loop before it',
    run: () => validate([step('a'), { ...step('ship', ['a']), ...command, ...gateFiles }]),
    causes: [['FieldValueInvalid', 'steps[ship].gate']],
  },
  {
    row: 'after: a diamond is a DAG, not a line',
    run: () => validate([step('a'), step('b', ['a']), step('c', ['a']), step('d', ['b', 'c'])]),
  },
  {
    row: 'triggerRule: on a step after two',
    run: () => validate([step('a'), step('b'), ruled(['a', 'b'])]),
  },
  {
    row: 'triggerRule: REFUSED on a step after one, named twice',
    run: () => validate([step('a'), ruled(['a', 'a'])]),
    causes: [['FieldValueInvalid', 'steps[gather].triggerRule']],
  },
  {
    row: 'triggerRule: REFUSED on a step that resumes one before it',
    run: () => validate([step('a'), step('b'), { ...ruled(['a', 'b']), resume: 'a' }]),
    causes: [['FieldValueInvalid', 'steps[gather].triggerRule']],
  },
  {
    row: 'triggerRule: REFUSED on a step in a loop',
    run: () => validate([step('a'), step('b'), ruled(['a', 'b']), looping('check', ['gather'], 'gather')]),
    causes: [['FieldValueInvalid', 'steps[gather].triggerRule']],
  },
  {
    row: 'triggerRule: REFUSED, a word it does not take',
    run: () => folderOf('triggerRule: all_done'),
    causes: [['FieldValueNotSupported', 'steps[review].triggerRule']],
  },
  {
    row: 'triggerRule: REFUSED on a command',
    run: () =>
      folderOf(null, {
        ship: '---\nkind: command\nafter: implement\nplace: git\nrun: "true"\ntriggerRule: all_done_min_one_success\n---\n',
      }),
    causes: [['FieldValueInvalid', 'steps[ship].triggerRule']],
  },
  {
    row: 'after: REFUSED, a step not here',
    run: () => validate([step('a'), step('b', ['nope'])]),
    causes: [['FieldValueNotFound', 'steps[b].after']],
  },
  {
    row: 'cycle: REFUSED, two steps',
    run: () => validate([step('a', ['b']), step('b', ['a'])]),
    causes: [
      ['FieldValueInvalid', 'steps[a].after'],
      ['FieldValueInvalid', 'steps[b].after'],
    ],
  },
  { row: 'cycle: REFUSED, a step on itself', run: () => validate([step('a', ['a'])]), causes: [['FieldValueInvalid', 'steps[a].after']] },
  {
    row: 'resume: implies after',
    run: () => assert.deepEqual(parseWorkflow('respond', fileOf('resume: implement\nplace: git')).after, ['implement']),
  },
  {
    row: 'resume: REFUSED, a step not here',
    run: () => validate([{ name: 'a', kind: 'step' as const, after: [], body: 'x', resume: 'ghost' }]),
    causes: [['FieldValueNotFound', 'steps[a].resume']],
  },
  {
    row: 'resume: REFUSED, on a different harness',
    run: () =>
      validate([
        { name: 'implement', kind: 'step' as const, after: [], body: 'x', harness: 'claude' },
        { name: 'respond', kind: 'step' as const, after: ['implement'], body: 'y', harness: 'codex', resume: 'implement' },
      ]),
    causes: [['FieldValueInvalid', 'steps[respond]']],
  },
  {
    row: "resume: REFUSED, a context window other than the session's",
    run: () => resumed('context: 200k', 'context: 150k'),
    causes: [['FieldValueInvalid', 'steps[respond].context']],
  },
  {
    row: "resume: REFUSED, a window where the session runs on the model's whole",
    run: () => resumed('harness: claude', 'context: 150000'),
    causes: [['FieldValueInvalid', 'steps[respond].context']],
  },
  {
    row: 'resume: REFUSED, a window other than the one a chain continues',
    run: () =>
      resumed('context: 200k', 'harness: claude', [['more', '---\nkind: step\nresume: respond\nplace: git\ncontext: 300k\n---\nmore\n']]),
    causes: [['FieldValueInvalid', 'steps[more].context']],
  },
  {
    row: 'resume: the same window written another way, and none, inherit it',
    run: () => {
      const same = resumed('context: 200k', 'context: 200000');
      assert.deepEqual(
        same.map((s) => sessionContext(s, same)),
        [200_000, 200_000],
      );
      const inherits = resumed('context: 200k', 'harness: claude');
      assert.deepEqual(
        inherits.map((s) => [s.context, sessionContext(s, inherits)]),
        [
          [200_000, 200_000],
          [undefined, 200_000],
        ],
      );
    },
  },
  { row: 'loop: a target it waits on', run: () => assert.equal(folderOf('loop: implement')[1].loop, 'implement') },
  {
    row: 'loop: REFUSED, a step beside it',
    run: () => folderOf('loop: docs', docs),
    causes: [['FieldValueInvalid', 'steps[review].after']],
  },
  {
    row: 'loop: REFUSED, a step after it',
    run: () => folderOf('loop: ship', { ship: '---\nkind: step\nafter: review\nplace: git\n---\nship it\n' }),
    causes: [['FieldValueInvalid', 'steps[review].after']],
  },
  { row: 'loop: REFUSED, itself', run: () => folderOf('loop: review'), causes: [['FieldValueInvalid', 'steps[review].loop']] },
  { row: 'loop: REFUSED, a step not here', run: () => folderOf('loop: implemnt'), causes: [['FieldValueNotFound', 'steps[review].loop']] },
  {
    row: 'loop: REFUSED, two steps',
    run: () => folderOf('loop: implement, docs', docs),
    causes: [['FieldValueInvalid', 'steps[review].loop']],
  },
  {
    row: 'loop: REFUSED, an output without `again`',
    run: () => folderOf('loop: implement', { 'review.schema.json': FINDINGS }),
    causes: [['FieldValueInvalid', 'steps[review].output']],
  },
  {
    row: 'loop: REFUSED, no output',
    run: () => folderOf(null, { review: '---\nkind: step\nafter: implement\nplace: git\nloop: implement\n---\nreview it\n' }),
    causes: [['FieldValueRequired', 'steps[review].output']],
  },
  ...(['string', ['boolean', 'null']] as const).map(
    (type) =>
      ({
        row: `loop: REFUSED, \`again\` as ${JSON.stringify(type)}`,
        run: () =>
          folderOf('loop: implement', { 'review.schema.json': { ...LOOPING, properties: { ...LOOPING.properties, again: { type } } } }),
        causes: [['FieldValueInvalid', 'steps[review].output']],
      }) satisfies Row,
  ),
  {
    row: 'rounds: REFUSED, on a step with no loop',
    run: () => folderOf('rounds: 2', { 'review.schema.json': FINDINGS }),
    causes: [['FieldValueRequired', 'steps[review].loop']],
  },
  ...['0', 'three', '-1', '2.5'].map(
    (bad) =>
      ({
        row: `rounds: REFUSED, ${bad}`,
        run: () => folderOf(`loop: implement\nrounds: ${bad}`),
        causes: [['FieldValueInvalid', 'steps[review].rounds']],
      }) satisfies Row,
  ),
  {
    row: 'loop: REFUSED, a step in it that forks',
    run: () => folderOf('loop: implement', docs),
    causes: [['FieldValueInvalid', 'steps[review].after']],
  },
  {
    row: 'loop: REFUSED, a step in it that merges',
    run: () => validate([step('implement'), looping('review', ['implement', 'test'], 'implement'), step('test', ['implement'])]),
    causes: [['FieldValueInvalid', 'steps[review].after']],
  },
  {
    row: 'loop: REFUSED, a step in it that resumes',
    run: () =>
      validate([step('implement'), { ...step('test', ['implement']), resume: 'implement' }, looping('review', ['test'], 'implement')]),
    causes: [['FieldValueInvalid', 'steps[test].resume']],
  },
  {
    row: 'loop: REFUSED, the looping step resuming',
    run: () => validate([step('implement'), { ...looping('review', [], 'implement'), resume: 'implement', after: ['implement'] }]),
    causes: [['FieldValueInvalid', 'steps[review].resume']],
  },
  {
    row: 'loop: REFUSED, a step in two loops',
    run: () => validate([step('a'), looping('b', ['a'], 'a'), looping('c', ['b'], 'b')]),
    causes: [['FieldValueInvalid', 'steps[c].loop']],
  },
  {
    row: 'loop: REFUSED, a target that declares `replies`',
    run: () =>
      folderOf('loop: implement', {
        implement: '---\nkind: step\nplace: git\noutput: implement.schema.json\n---\nimplement it\n',
        'implement.schema.json': replies,
      }),
    causes: [['FieldValueInvalid', 'steps[implement].output']],
  },
  { row: 'slot: a workflow of one step takes none', run: () => validate([watcher]) },
  {
    row: 'slot: REFUSED, a root beside it',
    run: () => validate([watcher, step('implement')]),
    causes: [['FieldValueNotSupported', 'steps[supervise].slot']],
  },
  {
    row: 'slot: REFUSED, a step before it',
    run: () => validate([step('implement'), { ...watcher, after: ['implement'] }]),
    causes: [['FieldValueNotSupported', 'steps[supervise].slot']],
  },
  {
    row: 'slot: REFUSED, a step after it',
    run: () => validate([watcher, step('review', ['supervise'])]),
    causes: [['FieldValueNotSupported', 'steps[supervise].slot']],
  },
  {
    row: 'slot: REFUSED, two beside it',
    run: () => validate([watcher, step('implement'), step('review', ['implement'])]),
    causes: [['FieldValueNotSupported', 'steps[supervise].slot']],
  },
  { row: 'place: every step says folder', run: () => validate(team('folder', 'folder')) },
  { row: 'place: none says folder, one frozen before the key', run: () => validate(team(undefined, 'git', 'git')) },
  {
    row: 'place: REFUSED, folder then a step frozen on git',
    run: () => validate(team('folder', undefined)),
    causes: [
      ['FieldValueInvalid', 'steps[s0].place'],
      ['FieldValueInvalid', 'steps[s1].place'],
    ],
  },
  {
    row: 'place: REFUSED, two folders after a git step',
    run: () => validate(team(undefined, 'folder', 'folder')),
    causes: [
      ['FieldValueInvalid', 'steps[s1].place'],
      ['FieldValueInvalid', 'steps[s2].place'],
      ['FieldValueInvalid', 'steps[s0].place'],
    ],
  },
  {
    row: 'place: REFUSED, folder then git',
    run: () => validate(team('folder', 'git')),
    causes: [
      ['FieldValueInvalid', 'steps[s0].place'],
      ['FieldValueInvalid', 'steps[s1].place'],
    ],
  },
  {
    row: 'place: REFUSED, from a folder of files',
    run: () =>
      parseFolder([
        ['write', '---\nkind: step\nplace: git\npermissionMode: dontAsk\n---\nWrite.\n'],
        ['review', '---\nkind: step\nafter: write\nplace: folder\n---\nReview.\n'],
      ]),
    causes: [
      ['FieldValueInvalid', 'steps[review].place'],
      ['FieldValueInvalid', 'steps[write].place'],
    ],
  },
  {
    row: 'consumes: the order follows from the thing consumed, with no after: written',
    run: () => {
      const respondStep = folderOf('produces: findings', respond('consumes: findings')).find((s) => s.name === 'respond');
      assert.deepEqual([respondStep?.consumes, respondStep?.after], [['findings'], ['review']]);
    },
  },
  {
    row: 'consumes: a step it resumes, which produces what it consumes',
    run: () => {
      const respondStep = folderOf('produces: findings', respond('resume: review\nconsumes: findings')).find((s) => s.name === 'respond');
      assert.deepEqual(respondStep?.after, ['review']);
    },
  },
  {
    row: 'consumes: a producer two back is reached through the steps between, so it is not waited on twice',
    run: () => {
      const files = {
        implement: '---\nkind: step\nplace: git\nproduces: change\noutput: review.schema.json\n---\nimplement it\n',
        ...respond('after: review\nconsumes: change'),
      };
      assert.deepEqual(folderOf('', files).find((s) => s.name === 'respond')?.after, ['review']);
    },
  },
  {
    row: 'consumes: REFUSED, a thing no node produces',
    run: () => folderOf('', respond('consumes: nothing-here')),
    causes: [['FieldValueInvalid', 'steps[respond].consumes']],
  },
  {
    row: 'produces: REFUSED, a node with no output to type it',
    run: () => folderOf('', respond('produces: findings')),
    causes: [['FieldValueInvalid', 'steps[respond].output']],
  },
  {
    row: 'produces: REFUSED, a thing two nodes produce',
    run: () =>
      folderOf('produces: spec', {
        implement: '---\nkind: step\nplace: git\nproduces: spec\noutput: review.schema.json\n---\nimplement it\n',
      }),
    causes: [['FieldValueInvalid', 'steps[review].produces']],
  },
  {
    row: 'consumes: REFUSED, nodes that consume what each other produces wait on each other',
    run: () => {
      const made = (name: string, produces: string, consumes: string) => ({
        ...step(name),
        produces,
        consumes: [consumes],
        output: { file: `${name}.json`, schema: FINDINGS as never },
      });
      return validate([made('a', 'at', 'bt'), made('b', 'bt', 'at')]);
    },
    causes: [
      ['FieldValueInvalid', 'steps[a].after'],
      ['FieldValueInvalid', 'steps[b].after'],
    ],
  },
  {
    row: 'after: REFUSED, a producer of a thing the node consumes',
    run: () => folderOf('produces: findings', respond('after: review\nconsumes: findings')),
    causes: [['FieldValueInvalid', 'steps[respond].after']],
  },
  {
    row: 'after: REFUSED, the condition whose route starts the node',
    run: () =>
      validate([
        { ...step('c'), kind: 'condition' as const, routes: { go: ['d'] }, route: { kind: 'script', script: 'x.sh' } },
        step('d', ['c']),
      ]),
    causes: [['FieldValueInvalid', 'steps[d].after']],
  },
];

describe('the structure of a workflow: what loads, and what is refused naming the step and its fix', () => {
  for (const { row, run, causes } of ROWS)
    test(row, () => {
      if (!causes) return void run();
      assert.throws(run, (e: unknown) => {
        assert.ok(e instanceof WorkflowError, String(e));
        assert.equal(e.exitCode, 2, e.message);
        assert.deepEqual(
          e.causes.map(({ reason, field }) => [reason, field]),
          causes,
        );
        return true;
      });
    });
});

describe('what the causes of validate say: a reason, and the step and key at fault', () => {
  const causesOf = (run: () => unknown) => {
    try {
      run();
    } catch (e) {
      assert.ok(e instanceof WorkflowError, String(e));
      return e.causes.map(({ reason, field }) => ({ reason, field }));
    }
    return assert.fail('refused nothing');
  };

  test('a step waiting on a name no step has is NotFound at its after, and one waiting on itself is Invalid there', () => {
    assert.deepEqual(
      causesOf(() => validate([step('a', ['ghost'])])),
      [{ reason: 'FieldValueNotFound', field: 'steps[a].after' }],
    );
    assert.deepEqual(
      causesOf(() => validate([step('a', ['a'])])),
      [{ reason: 'FieldValueInvalid', field: 'steps[a].after' }],
    );
  });

  test('steps that wait on each other carry a cause for each, at its after', () => {
    assert.deepEqual(
      causesOf(() => validate([step('a', ['b']), step('b', ['a'])])),
      [
        { reason: 'FieldValueInvalid', field: 'steps[a].after' },
        { reason: 'FieldValueInvalid', field: 'steps[b].after' },
      ],
    );
  });

  test('a step resuming a step that is not there is NotFound at its resume', () => {
    assert.deepEqual(
      causesOf(() => validate([step('a'), { ...step('b', ['a']), resume: 'ghost' }])),
      [{ reason: 'FieldValueNotFound', field: 'steps[b].resume' }],
    );
  });
});

test("`orderSteps`: every step after each step its `after` names, and otherwise as given — so an order that already runs forward is kept, and a loop's edge back orders nothing", () => {
  const names = (steps: readonly StepSpec[]) => orderSteps(steps).map((s) => s.name);
  const byName = (steps: readonly StepSpec[]) => [...steps].sort((a, b) => (a.name < b.name ? -1 : 1));
  assert.deepEqual(
    names([step('implement', ['plan']), step('plan'), { ...step('review', ['implement']), loop: 'implement' }]),
    ['plan', 'implement', 'review'],
    "plan → implement ⇄ review, given in the folder's order: alphabetical",
  );
  assert.deepEqual(
    folderOf('loop: implement', {
      implement: '---\nkind: step\nafter: plan\nplace: git\n---\nImplement it.\n',
      plan: '---\nkind: step\nplace: git\n---\nPlan it.\n',
    }).map((s) => s.name),
    ['plan', 'implement', 'review'],
    "and so a folder of them loads, not in its files' order",
  );
  const fan = [step('m', ['b', 'z']), step('z', ['a']), step('b', ['a']), step('a')];
  assert.deepEqual(names(byName(fan)), ['a', 'b', 'z', 'm'], 'a fan-out as a folder lists it: the siblings by name, the join after both');
  assert.deepEqual(names(byName([step('x'), step('b', ['x']), step('c')])), ['c', 'x', 'b'], 'the follower once its root is placed');
  const frozen = ['build', 'test', 'e2e', 'lint', 'docs', 'notes', 'plan'].map((n) => step(n)).concat(step('ship', ['test']));
  assert.deepEqual(
    names(frozen),
    frozen.map((s) => s.name),
    'an order that already runs forward is kept as given, not sorted',
  );
  assert.deepEqual(names([step('a'), step('z', ['a']), step('b', ['a']), step('m', ['b', 'z'])]), ['a', 'z', 'b', 'm']);
  assert.deepEqual(names(fan), ['a', 'z', 'b', 'm'], 'given out of order, only what comes before what it waits on moves');
  assert.deepEqual(
    names([parseWorkflow('respond', fileOf('resume: implement\nplace: git')), step('implement')]),
    ['implement', 'respond'],
    '`resume:` is in `after` already',
  );
  assert.deepEqual(names([step('b', ['ghost']), step('a', ['b'])]), ['b', 'a'], 'an after naming no step here orders nothing');
  assert.deepEqual(names([step('y', ['x']), step('x', ['y']), step('a')]), ['a', 'y', 'x'], 'steps waiting on each other go last');
  const given = [step('b', ['a']), step('a')];
  orderSteps(given);
  assert.deepEqual(
    given.map((s) => s.name),
    ['b', 'a'],
    'pure: what it was given is left as it was',
  );
});

test('`terminalSteps` are where the work ends up, and `fansOut` says whether a workflow has more than one line', () => {
  const line = [step('a'), step('b', ['a']), step('c', ['b'])];
  assert.deepEqual(
    terminalSteps(line).map((s) => s.name),
    ['c'],
  );
  assert.equal(fansOut(line), false, 'a chain does not fan out');
  assert.equal(fansOut([...line, step('d', ['a'])]), true, 'two follow a');
  assert.equal(fansOut([step('a'), step('b')]), true, 'two roots');
  const fan = [step('split'), step('a', ['split']), step('b', ['split']), step('integrate', ['a', 'b'])];
  assert.deepEqual(
    terminalSteps(fan).map((s) => s.name),
    ['integrate'],
  );
  assert.deepEqual(
    terminalSteps([step('a'), step('b')]).map((s) => s.name),
    ['a', 'b'],
    'a workflow may end wide',
  );
});

test('`loop:` counts `rounds:`, 3 unless it says — and a loop is its target, what is between, and itself', () => {
  const steps = folderOf('loop: implement');
  assert.deepEqual([steps[1].loop, steps[1].rounds, DEFAULT_ROUNDS], ['implement', 3, 3]);
  assert.equal(folderOf('loop: implement\nrounds: 1')[1].rounds, 1);
  assert.deepEqual([steps[0].loop, steps[0].rounds], [undefined, undefined], 'a step with no loop counts no rounds');
  const loops = [
    step('implement'),
    step('test', ['implement']),
    looping('review', ['test'], 'implement'),
    step('docs', ['review']),
    looping('proof', ['docs'], 'docs'),
  ];
  validate(loops);
  assert.deepEqual(loopSpan(loops, loops[2]), ['implement', 'test', 'review'], 'a step between is in the loop');
  assert.deepEqual(loopSpan(loops, loops[4]), ['docs', 'proof'], 'a second loop starts where the first ends');
  assert.deepEqual(loopSpan(loops, loops[1]), [], 'a step with no loop spans nothing');
});

test('`isFolderTeam` and `stepPlace`: a team works in folders when every step says so, and a step frozen before the key on a repository', () => {
  assert.equal(isFolderTeam(team('folder', 'folder')), true);
  assert.equal(isFolderTeam(team('folder', 'git')), false);
  assert.equal(isFolderTeam(team(undefined)), false, 'a step frozen on a record before the key is a git step');
  assert.equal(stepPlace({ place: undefined }), 'git');
  assert.equal(stepPlace({ place: 'folder' }), 'folder');
});

describe('a wait node (`waitsFor:`): what loads, and what it refuses at load, naming its step', () => {
  const work = parseWorkflow('work', '---\nkind: step\nplace: git\n---\ndo it\n');
  const ready = parseWorkflow('ready', '---\nkind: wait\nafter: work\nwaitsFor: [ready, approved]\n---\n');

  test('loads with no instruction and no place, its conditions laid as checks that wait on nothing', () => {
    validate([work, ready]);
    assert.deepEqual(ready.checks, [
      { name: 'ready', condition: 'ready', after: [] },
      { name: 'approved', condition: 'approved', after: [] },
    ]);
    assert.equal(ready.agent, undefined);
  });

  test('is a node of kind wait, and not a step that runs', () => {
    assert.equal(ready.kind, 'wait');
    assert.equal(work.kind, 'step');
  });

  const REFUSED: ReadonlyArray<[string, Partial<StepSpec>]> = [
    ['agent', { agent: 'implementer' as never }],
    ['run', { run: 'true' }],
    ['check', { check: 'true' }],
    ['checkFailurePolicy', { checkFailurePolicy: {} as never }],
    ['resume', { resume: 'work' }],
    ['retries', { retries: 1 }],
    ['budget', { budget: 1 }],
    ['loop', { loop: 'work' }],
    ['routes', { routes: { a: [], b: [] } }],
    ['output', { output: { file: 'x.json', schema: {} as never } }],
    ['body', { body: 'wait for it' }],
  ];
  for (const [key, over] of REFUSED)
    test(`refuses ${key}, naming the step and the line to delete`, () => {
      assert.throws(
        () => validate([work, { ...ready, ...over }]),
        (e: unknown) => {
          assert.ok(e instanceof WorkflowError, String(e));
          assert.equal(e.exitCode, 2, e.message);
          assert.deepEqual(
            e.causes.map(({ reason, field }) => [reason, field]),
            [key === 'body' ? ['FieldValueInvalid', 'steps[ready].waitsFor'] : ['FieldValueNotSupported', `steps[ready].${key}`]],
          );
          return true;
        },
      );
    });

  test('refuses an empty list, a name that is no word and a name twice, and `checks:` beside it, as the file is read', () => {
    for (const lines of ['waitsFor: []', 'waitsFor: [Not A Word]', 'waitsFor: [ready, ready]', 'waitsFor: [ready]\ncheck: true'])
      assert.throws(() => parseWorkflow('ready', `---\nkind: wait\nafter: work\n${lines}\n---\n`), WorkflowError, lines);
  });

  test('refuses a wait node inside a loop’s span', () => {
    const inside = looping('review', ['ready'], 'work');
    assert.throws(
      () => validate([work, ready, inside]),
      (e: unknown) => {
        assert.ok(e instanceof WorkflowError);
        assert.deepEqual(
          e.causes.map(({ reason, field }) => [reason, field]),
          [['FieldValueInvalid', 'steps[ready].waitsFor']],
        );
        return true;
      },
    );
  });
});
