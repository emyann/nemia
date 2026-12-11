/**
 * A factory's name and its refusals — pure, as tables: one test per function,
 * its rows subtests. A refusal row asserts that it refused and the facts its words name (the factory, the step, the flag or command of
 * its fix), never its sentence. Which factories hold a folder is kept as three focused tests.
 *
 * The store and a person's walk through it are in `factory.store.test.ts` and `test/factory-start.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { names } from '../../test/assessed.ts';
import {
  ambiguousFactoryRefusal,
  DEFAULT_NAMESPACE,
  defaultFactoryRefusal,
  defaultStartRefusal,
  factoriesHolding,
  factoryNameRefusal,
  factoryRepo,
  fillsOf,
  hireRefusal,
  hireRefusalOf,
  instructionAt,
  instructionPathRefusal,
  noFactoryLine,
  noFactoryRefusal,
  outsideRefusal,
  unattachedHireRefusal,
  unattachedRefusal,
  unfilledRefusal,
  workflowNameRefusal,
} from './factory.ts';

/** A factory working on `repos`, its writable volumes, attaching and hiring nothing. */
const on = (name: string, ...repos: string[]) => ({
  name,
  volumes: repos.map((path) => ({ path, readOnly: false })),
  workflows: [],
  hires: {},
  schedules: {},
});

describe('factoryNameRefusal: a lowercase slug of up to 40 characters names a factory', () => {
  for (const name of ['Nemia', 'a/b', '.x', '-x', '..', '../x', 'a b', 'é', 'a'.repeat(41)])
    test(`REFUSED: ${JSON.stringify(name).slice(0, 14)}`, () => names(factoryNameRefusal(name), `\`${name}\``));
  test('REFUSED: one not lowercase, naming the lowercase', () => names(factoryNameRefusal('Nemia'), 'nemia'));
  test('REFUSED: one that climbs, naming names that are', () => names(factoryNameRefusal('a/b'), 'acme', 'acme-2'));
  test('REFUSED: an empty one, saying so', () => names(factoryNameRefusal(''), 'empty'));
});

describe("workflowNameRefusal: a workflow's name is no path, hidden, nor the agents' or the skills' folder", () => {
  for (const name of ['', '.git', 'a/b', 'a\\b', 'agents', 'skills'])
    test(`REFUSED: ${JSON.stringify(name)}`, () => names(workflowNameRefusal(name), name));
  test('REFUSED: skills, naming the folder it is', () => names(workflowNameRefusal('skills'), 'skills/'));
  for (const name of ['build', 'intake', 'dev-planned']) test(`taken: ${name}`, () => assert.equal(workflowNameRefusal(name), undefined));
});

describe('hireRefusal: a hire names an agent into <workflow>/<step>', () => {
  for (const step of ['build', 'build/a/b', 'build/.x', '/x', 'build/', '.git/x', 'agents/x', 'skills/x', 'build/README'])
    test(`REFUSED: --step ${step}`, () => names(hireRefusal(step, 'ada'), `--step ${step}`));
  test('REFUSED: a step under agents/, naming the folder', () => names(hireRefusal('agents/x', 'ada'), 'agents/'));
  test('REFUSED: a hidden step, naming it', () => names(hireRefusal('build/.x', 'ada'), '`.x`'));
  test('REFUSED: a hidden workflow, naming it', () => names(hireRefusal('.git/x', 'ada'), '--step .git/x', '`.git`'));
  for (const agent of ['', 'a/b', '.ada', 'a b'])
    test(`REFUSED: the agent ${JSON.stringify(agent)}`, () => names(hireRefusal('build/implement', agent), `\`${agent}\``));
  for (const [step, agent] of [
    ['build/implement', 'ada'],
    ['intake/frame-the-idea', 'iris-2'],
  ])
    test(`taken: ${agent} into ${step}`, () => assert.equal(hireRefusal(step, agent), undefined));
});

const WRITTEN = {
  add: 'nemia factory add',
  rm: 'nemia delete factories/<name>',
  hire: 'nemia apply of a Hire',
  fire: 'nemia delete of a Hire',
  attach: 'nemia edit factories/<name>',
  detach: 'nemia edit factories/<name>',
  instruction: 'nemia factory words',
  instruct: 'nemia factory words',
} as const;

describe('defaultFactoryRefusal: the default factory is read, never written, so no verb that writes a factory takes it', () => {
  for (const verb of ['add', 'rm', 'hire', 'fire', 'attach', 'detach', 'instruction', 'instruct'] as const)
    test(`REFUSED: nemia factory ${verb}`, () => names(defaultFactoryRefusal(verb), '`default`', WRITTEN[verb]));
});

describe('hireRefusalOf: refused for the default factory first, then a workflow not offered, then a step whose file names its agent', () => {
  const pipao = { name: 'pipao', workflows: ['build'] };
  test('REFUSED: no factory named is the default', () =>
    assert.equal(hireRefusalOf(undefined, 'build', null), defaultFactoryRefusal('hire')));
  test('REFUSED: the default named', () =>
    assert.equal(hireRefusalOf({ name: DEFAULT_NAMESPACE, workflows: ['build'] }, 'build', null), defaultFactoryRefusal('hire')));
  test('REFUSED: the default first, whatever else', () =>
    assert.equal(hireRefusalOf({ name: DEFAULT_NAMESPACE, workflows: [] }, 'build', 'ada'), defaultFactoryRefusal('hire')));
  test('REFUSED: a workflow it does not offer, naming the attach', () => {
    assert.equal(hireRefusalOf(pipao, 'intake', null), unattachedHireRefusal('pipao', 'intake'));
    names(unattachedHireRefusal('pipao', 'intake'), 'pipao', 'intake', 'nemia edit factories/pipao');
  });
  test('REFUSED: a workflow not offered before the step naming its agent', () =>
    assert.equal(hireRefusalOf({ name: 'pipao', workflows: [] }, 'build', 'ada'), unattachedHireRefusal('pipao', 'build')));
  test('REFUSED: a step whose own file names its agent, naming the line to delete', () =>
    names(hireRefusalOf(pipao, 'build', 'ada'), '`agent: ada`', '`agent:`'));
  test('taken: a step of a workflow it offers, naming no agent', () => assert.equal(hireRefusalOf(pipao, 'build', null), null));
});

describe('what a refused start names: the factory, the workflow, the steps, the folder, and the fix in the words of the start', () => {
  test('unattachedRefusal: taken for a workflow it offers', () =>
    assert.equal(unattachedRefusal({ name: 'pipao', workflows: ['intake', 'build'] }, 'build'), undefined));
  test('unattachedRefusal: REFUSED where it offers none, naming the attach, never the default factory', () => {
    const why = unattachedRefusal({ name: 'pipao', workflows: [] }, 'build');
    names(why, 'build', 'pipao', 'none', 'nemia edit factories/pipao');
    assert.doesNotMatch(why!, /default factory/);
  });
  test('unattachedRefusal: REFUSED naming what it offers, sorted', () => {
    const why = unattachedRefusal({ name: 'pipao', workflows: ['intake', 'dev'] }, 'build');
    names(why, 'build', 'pipao', 'dev, intake', 'nemia edit factories/pipao');
    assert.doesNotMatch(why!, /default factory/);
    names(unattachedRefusal({ name: 'pipao', workflows: ['builder'] }, 'build'), 'builder');
  });
  test('unfilledRefusal: REFUSED naming every step no agent fills, in order, a hire line each; a named or remote step is filled', () => {
    const steps = [
      { name: 'implement', harness: undefined, agent: undefined },
      { name: 'review', harness: undefined, agent: { name: 'reviewer', keys: [], body: '', given: {} } },
      { name: 'ask', harness: 'a2a:helper', agent: undefined },
      { name: 'ship', harness: 'claude', agent: undefined },
    ];
    const why = unfilledRefusal(steps, 'pipao', 'build');
    names(why, 'build', 'pipao', '2', 'implement, ship', 'nemia apply -f hire.yaml -n pipao (a Hire named build.implement)');
    names(why, 'nemia apply -f hire.yaml -n pipao (a Hire named build.ship)');
    assert.doesNotMatch(why!, /build\/review|build\/ask|default factory|plain session/);
    assert.ok(why!.indexOf('build.implement') < why!.indexOf('build.ship'), why);
    assert.equal(unfilledRefusal(steps.slice(1, 3), 'pipao', 'build'), undefined);
    names(unfilledRefusal(steps.slice(0, 1), 'pipao', 'build'), 'pipao', 'implement');
    const routed = [
      {
        name: 'triage',
        harness: undefined,
        agent: undefined,
        routes: { web: ['handoff'] },
        route: { kind: 'table' as const, from: 'a.b', table: {} },
      },
      { name: 'handoff', harness: undefined, agent: undefined, workflow: 'dev' },
    ];
    const waiting = [{ name: 'ready', harness: undefined, agent: undefined, waitsFor: ['ready'] }];
    assert.equal(unfilledRefusal(waiting, 'acme', 'land'), undefined, 'a wait node runs no agent, so no hire fills it');
    assert.equal(unfilledRefusal(routed, 'acme', 'triage'), undefined, 'a table condition and a workflow node run no agent');
    const judged = [{ name: 'triage', harness: undefined, agent: undefined, routes: { web: [] }, route: { kind: 'judge' as const } }];
    names(unfilledRefusal(judged, 'acme', 'triage'), 'acme', 'triage');
  });
  test('outsideRefusal: taken as path.resolve spells both; REFUSED naming the list, sorted, the --repo and the add', () => {
    const pipao = {
      name: 'pipao',
      volumes: [
        { path: '/r/b', readOnly: false },
        { path: '/r/a/', readOnly: false },
      ],
    };
    assert.equal(outsideRefusal(pipao, '/r/a'), undefined);
    assert.equal(outsideRefusal(pipao, '/r/b/'), undefined);
    const why = outsideRefusal(pipao, '/r/c');
    names(why, '/r/c', '/r/a, /r/b', '--repo /r/a', 'nemia apply -f volume.yaml -n pipao');
    assert.doesNotMatch(why!, /default factory/);
  });
  test('noFactoryRefusal: REFUSED naming the folder, the factories, the fix, the add, the attach and the files that do not read', () =>
    names(
      noFactoryRefusal('/s/loose', ['pipao', 'abc'], '--factory <name>', ['broken']),
      '/s/loose',
      '--factory <name>, one of abc, pipao',
      'nemia factory add <name> --volume <root>:rw',
      'nemia edit factories/<name>',
      'broken',
      'nemia get factories',
    ));
  test("noFactoryRefusal: with none filed, the api's fix once one is", () =>
    names(noFactoryRefusal('/s/loose', [], '?factory=<name>'), '?factory=<name>', 'nemia factory add <name> --volume <root>:rw'));
  test('ambiguousFactoryRefusal: REFUSED naming each holder with its repository, by name, and the fix for each', () =>
    names(
      ambiguousFactoryRefusal(
        '/s/repo/x',
        [
          { factory: on('b', '/s/repo'), repo: '/s/repo' },
          { factory: on('a', '/s/repo'), repo: '/s/repo' },
        ],
        '--factory <name>',
      ),
      '/s/repo/x',
      '2',
      'a on /s/repo, b on /s/repo',
      '--factory a, or --factory b',
    ));
  test("ambiguousFactoryRefusal: in the api's words", () =>
    names(
      ambiguousFactoryRefusal(
        '/s/repo',
        [
          { factory: on('a', '/s/repo'), repo: '/s/repo' },
          { factory: on('b', '/s/repo'), repo: '/s/repo' },
        ],
        '?factory=<name>',
      ),
      '?factory=a, or ?factory=b',
    ));
  test('defaultStartRefusal: REFUSED naming the default, the fix and the factories', () =>
    names(defaultStartRefusal('--factory <name>', ['pipao']), '`default`', '--factory <name>, one of pipao'));
});

describe('noFactoryLine: no factory of that name, naming those there are, or the add when there is none but the default', () => {
  test('some filed', () => names(noFactoryLine('nope', ['pipao', 'abc']), 'nope', 'abc, pipao'));
  test('none filed', () => names(noFactoryLine('nope', []), 'nope', 'nemia factory add <name> --volume <path|url>:rw'));
});

describe("fillsOf: a factory's hires into one workflow's steps, by step, and none of another workflow's", () => {
  const hires = { 'build/implement': 'ada', 'build/review': 'agora', 'other/implement': 'otto', 'builder/implement': 'x' };
  for (const [workflow, fills] of [
    ['build', { implement: 'ada', review: 'agora' }],
    ['other', { implement: 'otto' }],
    ['intake', {}],
  ] as const)
    test(workflow, () => assert.deepEqual(fillsOf(hires, workflow), fills));
});

describe("factoryRepo: the repository of a run in a factory: the one named, else the factory's only one, else where it is started from", () => {
  const one = { volumes: [{ path: '/r/pipao', readOnly: false }] };
  const two = {
    volumes: [
      { path: '/r/b', readOnly: false },
      { path: '/r/a', readOnly: false },
    ],
  };
  test('a named repository over everything', () => assert.equal(factoryRepo(one, '/r/other', '/here'), '/r/other'));
  test('the only repository, wherever it is started from', () => assert.equal(factoryRepo(one, undefined, '/here'), '/r/pipao'));
  test('with two, where it is started from', () => assert.equal(factoryRepo(two, undefined, '/here'), '/here'));
  test('the default factory has no list', () => assert.equal(factoryRepo(undefined, undefined, '/here'), '/here'));
});

test("the factories holding a folder: its repository itself, or an ancestor of it, with that repository as the run's root", () => {
  const a = on('a', '/s/repo', '/s/other');
  assert.deepEqual(factoriesHolding([a], '/s/repo'), [{ factory: a, repo: '/s/repo' }]);
  assert.deepEqual(factoriesHolding([a], '/s/repo/src/deep'), [{ factory: a, repo: '/s/repo' }]);
  assert.deepEqual(factoriesHolding([a], '/s/repo/../other/x'), [{ factory: a, repo: '/s/other' }], 'spelled as path.resolve spells it');
});

test("REFUSED to hold: a sibling whose name starts with the repository's, and a parent of it", () => {
  const a = on('a', '/s/repo');
  assert.deepEqual(factoriesHolding([a], '/s/repo2'), []);
  assert.deepEqual(factoriesHolding([a], '/s/repo-old/x'), []);
  assert.deepEqual(factoriesHolding([a], '/s'), []);
});

test('every factory that holds a folder is returned, none chosen: one repository in two factories, and nested repositories in two', () => {
  const a = on('a', '/s/repo');
  const b = on('b', '/s/repo');
  assert.deepEqual(factoriesHolding([a, b], '/s/repo/x'), [
    { factory: a, repo: '/s/repo' },
    { factory: b, repo: '/s/repo' },
  ]);
  const outer = on('outer', '/s/outer');
  const inner = on('inner', '/s/outer/inner');
  assert.deepEqual(factoriesHolding([outer, inner], '/s/outer/inner/x'), [
    { factory: outer, repo: '/s/outer' },
    { factory: inner, repo: '/s/outer/inner' },
  ]);
  assert.deepEqual(
    factoriesHolding([on('both', '/s/outer', '/s/outer/inner')], '/s/outer/inner/x'),
    [{ factory: on('both', '/s/outer', '/s/outer/inner'), repo: '/s/outer/inner' }],
    "of one factory's two, the deepest",
  );
});

describe("instructionAt: a factory's instruction in its first folder as filed, at NEMIA.md or the path its file names, or the store's file", () => {
  const store = '/s/factories/pipao/NEMIA.md';
  test('NEMIA.md, in the first folder', () =>
    assert.deepEqual(
      instructionAt(
        {
          name: 'acme',
          volumes: [
            { path: '/b', readOnly: false },
            { path: '/a', readOnly: false },
          ],
        },
        store,
      ),
      { in: 'folder', folder: '/b', path: 'NEMIA.md', file: '/b/NEMIA.md' },
    ));
  test('the path its file names', () =>
    assert.deepEqual(
      instructionAt(
        {
          name: 'acme',
          volumes: [
            { path: '/b', readOnly: false },
            { path: '/a', readOnly: false },
          ],
          instruction: { path: 'docs/X.md' },
        },
        store,
      ),
      {
        in: 'folder',
        folder: '/b',
        path: 'docs/X.md',
        file: '/b/docs/X.md',
      },
    ));
  test("the store's file", () =>
    assert.deepEqual(
      instructionAt(
        {
          name: 'acme',
          volumes: [
            { path: '/b', readOnly: false },
            { path: '/a', readOnly: false },
          ],
          instruction: { store: true },
        },
        store,
      ),
      { in: 'store', file: store },
    ));
});

describe("instructionPathRefusal: an instruction's path is a file inside the folder, or the instruction is kept in the store", () => {
  for (const p of ['', '  '])
    test(`REFUSED: ${JSON.stringify(p)}, empty, naming the fix`, () => names(instructionPathRefusal(p), 'empty', 'NEMIA.md', 'store'));
  for (const p of ['/etc/x', '../x', 'docs/../../x', '.', './', '..'])
    test(`REFUSED: ${JSON.stringify(p)}, naming the fix`, () => names(instructionPathRefusal(p), `\`${p}\``, 'NEMIA.md', 'store'));
  test('REFUSED: an absolute one, saying so', () => names(instructionPathRefusal('/etc/x'), '`/etc/x`', 'absolute'));
  test('REFUSED: one that climbs out, saying so', () => names(instructionPathRefusal('docs/../../x'), 'climbs out'));
  for (const p of ['CLAUDE.md', 'docs/../NEMIA.md', 'docs/NEMIA.md', '..x/a.md'])
    test(`taken: ${p}`, () => assert.equal(instructionPathRefusal(p), undefined));
});
