/**
 * The factories in the store, their records, as tables: what each `nemia factory <verb>` refuses — each row refused by kind (`_tag`),
 * exit 2 and the facts its words name, and nothing written — and what `nemia get factories` says of a record that does not read. What a
 * factory's door refuses of any layer — a name taken, the
 * default factory filed, no factory to remove — is its walks' (`test/factory-walks.ts`), and what a change of its wiring refuses for what
 * it offers, hires and schedules is `wiringRefusal`'s laws (`contracts/wiring.contract.ts`): these rows keep what only the verbs and the
 * disk say.
 *
 * A factory filed, given workflows, hires and a schedule, listed, started in and removed is a person's story, in
 * `test/factory-start.test.ts`; names and lines are pure, in `factory.test.ts`. Its store is at `ROOT`, given as `ENV`.
 */
import { told } from '../../test/typed.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { eachTest } from '../../test/placed.ts';
import { heldUnasked } from '../../test/unasked.ts';
import { names, refusedAbout, refusedFor } from '../../test/assessed.ts';
import { wiringChecked, wiringPart } from './factory.store.ts';
import {
  addFactoryAt,
  attachWorkflowAt,
  factoryNamesAt,
  factoryText,
  fireAgentAt,
  hireAgentAt,
  plantFactory,
  readFactoriesAt,
  readFactoryAt,
  removeFactoryAt,
  setScheduleAt,
  volumesMovedAt,
} from '../../testing.ts';
import { factoryKey } from './door/index.ts';
import { detached } from '../../test/factory-planted.ts';
import { typed } from '../../test/typed.ts';
import { engineOf, runWith as runEngine } from '../runtime-client.ts';
import { factoryList } from './object/factory.verb.ts';
import { testPlace } from '../../place/memory/index.ts';
import { runOver } from '../../test/placed.ts';
import type { Factory } from './factory.ts';
import { volumeBase } from './volume/volume.ts';
import { treeDir } from './applied/applied.store.ts';
import type { Env } from '../config/config.store.ts';

const ROOT = scratch('wf-factory-');
const FACTORIES = path.join(ROOT, 'factories');

const ENV: Env = { ...process.env, WF_ROOT: ROOT };
/** A command line run onto its entry's handler over this file's store, `ENV`, as the api calls it (`typed`). */
const main = (argv: readonly string[], e: ReturnType<typeof noEngine>) => typed(argv, e, undefined, undefined, ENV);

const engine = eachTest(testEngine);
heldUnasked(engine);
const stand = eachTest(testPlace);
const runWith = runOver(runEngine, () => stand().layer, ENV);

/** The engine of this test: the stand-in, which no command here files on, stops, says to or forgets from (`heldUnasked`). */
const noEngine = () => engineOf(engine().layer);

/** The paths of `volumes` that are writable: the repositories a factory works on. */
const writable = (volumes: readonly { path: string; readOnly: boolean }[] | undefined) =>
  volumes?.filter((v) => !v.readOnly).map((v) => v.path) satisfies string[] | undefined;

/** The factories `nemia get factories` reads, by name: each with the repositories it works on, or the file that does not read and why. */
const listedBy = async () => {
  const { items } = await runWith(noEngine(), factoryList(ROOT, {}));
  return items
    .filter((f) => f.metadata.name !== 'default')
    .map((f) => [f.metadata.name, f.status.error ? f.status.error : writable(f.spec.volumes)]);
};

/** The factories the store holds a record of, by name. */
const filed = () => factoryNamesAt(ROOT);
/** The factory `name`'s record, as JSON. */
const fileOf = (name: string) => JSON.parse(factoryText(ROOT, name) ?? '{}') as Record<string, unknown>;
/** The text of the factory `name`'s record. */
const bytesOf = (name: string) => factoryText(ROOT, name);

/** An empty folder of factories, and a plain directory to name as a repository: no `.git`, which the store asks for of none (the verb asks
 * the place). */
const fresh = () => {
  for (const name of factoryNamesAt(ROOT)) removeFactoryAt(ROOT, name);
  fs.rmSync(FACTORIES, { recursive: true, force: true });
  return fs.mkdtempSync(path.join(ROOT, 'repo-'));
};

/** `fresh`, and the factory `pipao` filed on its repository, with `workflows` attached: the repository. */
const pipao = (...workflows: string[]) => {
  const repo = fresh();
  addFactoryAt(ROOT, { name: 'pipao', volumes: [repo].map((r) => `${r}:rw`) });
  for (const workflow of workflows) attachWorkflowAt(ROOT, { factory: 'pipao', workflow });
  return repo;
};

test('a factory with no volume is filed, working on no repository yet, its instruction kept in the store', async () => {
  fresh();
  await main(['factory', 'add', 'acme'], noEngine());
  assert.deepEqual(fileOf('acme'), {
    volumes: [],
    instruction: { store: true },
    workflows: ['instructions-review', 'stats-review'],
    generation: 1,
  });
  assert.deepEqual(await listedBy(), [['acme', []]]);
});

describe("an earlier release's file is moved once to one list of volumes, its repositories writable, and no key of the old shape kept", () => {
  const write = (name: string, content: object) => {
    plantFactory(ROOT, name, `${JSON.stringify(content)}\n`);
  };
  test('repositories first, writable, with their origins; the extra folders after, read-only, names and origins kept', () => {
    fresh();
    write('mill', {
      repos: ['/r/one', '/r/two'],
      origins: { '/r/two': 'https://h/o/two.git' },
      volumes: [{ path: '/data', readOnly: true, name: 'data' }],
      workflows: ['build'],
      workflowRepos: { build: 'one' },
    });
    write('new', { volumes: [{ path: '/r/three', readOnly: false }] });
    const before = bytesOf('new');
    assert.deepEqual(volumesMovedAt(ROOT), { moved: [factoryKey('mill')], left: [], skillOverrides: [] });
    assert.deepEqual(fileOf('mill'), {
      volumes: [
        { path: '/r/one', readOnly: false },
        { path: '/r/two', readOnly: false, origin: 'https://h/o/two.git' },
        { path: '/data', readOnly: true, name: 'data' },
      ],
      workflows: ['build'],
      workflowRepos: { build: 'one' },
    });
    assert.deepEqual(bytesOf('new'), before, 'a file of the new shape is not written');
  });
  test('a second start moves nothing', () => {
    const before = bytesOf('mill');
    assert.deepEqual(volumesMovedAt(ROOT), { moved: [], left: [], skillOverrides: [] });
    assert.deepEqual(bytesOf('mill'), before);
  });
  test("a record that still holds skillOverrides gives its off skills to the factory's list as named rows, and loses only that key, once", () => {
    fresh();
    write('shop', { volumes: [{ path: '/r/x', readOnly: false }], instruction: { store: true }, skillOverrides: { z: 'off', y: 'on' } });
    assert.deepEqual(volumesMovedAt(ROOT), { moved: [], left: [], skillOverrides: [factoryKey('shop')] });
    const record = fileOf('shop');
    assert.equal('skillOverrides' in record, false, 'the old key is gone');
    assert.deepEqual(record.instruction, { store: true }, 'every other key is kept');
    const list = JSON.parse(fs.readFileSync(path.join(FACTORIES, 'shop', 'skills.json'), 'utf8')) as { skills: Record<string, unknown> };
    assert.deepEqual(list.skills, { z: { gets: 'named' } }, 'only a skill turned off becomes a row, named only');
    const before = bytesOf('shop');
    assert.deepEqual(volumesMovedAt(ROOT), { moved: [], left: [], skillOverrides: [] });
    assert.equal(bytesOf('shop'), before, 'a second start writes nothing');
  });
  test('a file whose repositories repeat is left as it was, with why, and reads as one of the old shape naming nemia up', () => {
    fresh();
    write('twice', { repos: ['/r/one', '/r/one'] });
    const before = bytesOf('twice');
    const { moved, left } = volumesMovedAt(ROOT);
    assert.deepEqual([moved, left.map((l) => l.file)], [[], [factoryKey('twice')]]);
    assert.deepEqual(bytesOf('twice'), before);
    assert.throws(() => readFactoryAt(ROOT, 'twice'), refusedAbout('Invalid', { kind: 'Factory', name: 'twice' }));
  });
});

describe('REFUSED: `nemia factory add`, nothing filed', () => {
  test('--repo is Invalid, naming --volume: a repository is a writable volume', async () => {
    const repo = fresh();
    await assert.rejects(main(['factory', 'add', 'pipao', '--repo', repo], noEngine()), refusedFor('Invalid', 'FieldValueNotSupported'));
    assert.deepEqual(filed(), []);
  });
  test('a volume with no mark is Invalid', async () => {
    const repo = fresh();
    await assert.rejects(
      main(['factory', 'add', 'pipao', '--volume', repo], noEngine()),
      refusedFor('Invalid', 'FieldValueRequired', { ...UNDER_TEST, field: `spec.volumes[${repo}]` }),
    );
    assert.deepEqual(filed(), []);
  });
  test('a --volume missing, or a file, is Invalid, naming each', async () => {
    const repo = fresh();
    const gone = path.join(ROOT, 'no-such-dir');
    const aFile = path.join(repo, 'README.md');
    fs.writeFileSync(aFile, 'not a directory\n');
    await assert.rejects(
      main(['factory', 'add', 'pipao', '--volume', `${repo}:rw`, '--volume', `${gone}:ro`, '--volume', `${aFile}:rw`], noEngine()),
      refusedFor('Invalid', 'FieldValueNotFound', { ...UNDER_TEST, field: `spec.volumes[${gone}:ro]` }),
    );
    await assert.rejects(
      main(['factory', 'add', 'pipao', '--volume', `${gone}:rw`], noEngine()),
      refusedFor('Invalid', 'FieldValueNotFound', { ...UNDER_TEST, field: `spec.volumes[${gone}:rw]` }),
    );
    await assert.rejects(
      main(['factory', 'add', 'pipao', '--volume', `${aFile}:rw`], noEngine()),
      refusedFor('Invalid', 'FieldValueInvalid', { ...UNDER_TEST, field: `spec.volumes[${aFile}:rw]` }),
    );
    assert.deepEqual(filed(), []);
  });
  for (const name of ['../x', 'Nemia', '.hidden', 'a/b'])
    test(`a name that is no slug, ${name}, is Invalid before any path is made of it`, async () => {
      const repo = fresh();
      await assert.rejects(
        main(['factory', 'add', name, '--volume', `${repo}:rw`], noEngine()),
        refusedAbout('Invalid', { kind: 'Factory', name }),
      );
      assert.ok(!fs.existsSync(FACTORIES), 'not even the folder');
      assert.ok(!fs.existsSync(path.join(ROOT, 'x.json')));
    });
});

describe('REFUSED: `nemia delete factories/<name>`, nothing removed', () => {
  const rows: Array<[string, string, 'NotFound' | 'Conflict' | 'Invalid']> = [
    ['the default factory is a Conflict', 'default', 'Conflict'],
    ['a name that is no slug is Invalid', '../runs', 'Invalid'],
  ];
  for (const [row, name, tag] of rows)
    test(row, async () => {
      pipao();
      await assert.rejects(told(['factory', 'rm', name], noEngine()), refusedAbout(tag, { kind: 'Factory', name }));
      assert.deepEqual(filed(), ['pipao']);
    });
});

describe('REFUSED: `nemia factory <verb>` typed with a subcommand, a flag or an argument it does not take, each by name, nothing written', () => {
  const rows: Array<[string[]]> = [[['add', 'pipao', '--rep', '/x']]];
  for (const [argv] of rows)
    test(argv.join(' '), async () => {
      const repo = pipao('janitor');
      const before = bytesOf('pipao');
      await assert.rejects(main(['factory', ...argv], noEngine()), refusedFor('Invalid', 'FieldValueNotSupported'));
      assert.deepEqual(bytesOf('pipao'), before);
      assert.deepEqual(fileOf('pipao'), {
        volumes: [{ path: repo, readOnly: false, name: volumeBase(repo) }],
        workflows: ['janitor'],
        generation: 2,
      });
    });
});

/** The served object a refusal about the factory under test names. */
const UNDER_TEST = { kind: 'Factory', name: 'pipao' };

/** The step a hire or a fire names, as `<workflow>/<step>`. */
const IMPLEMENT = 'build/implement';

/** `pipao` attaching `build` and hiring `agora` into its review: the file's bytes, to compare. */
const hiring = () => {
  pipao('build');
  hireAgentAt(ROOT, { factory: 'pipao', agent: 'agora', step: 'build/review' });
  return bytesOf('pipao');
};

describe('REFUSED: `nemia apply -f hire.yaml -n <factory>` and `fire`, nothing written', () => {
  const rows: Array<[string, () => unknown, 'NotFound' | 'Conflict' | 'Invalid', { kind: string; name: string }]> = [
    [
      'a fire in no factory is NotFound',
      () => fireAgentAt(ROOT, { factory: 'nope', step: IMPLEMENT }),
      'NotFound',
      { kind: 'Factory', name: 'nope' },
    ],
    [
      'a hire in a factory whose name is no slug is Invalid',
      () => hireAgentAt(ROOT, { factory: 'Pipao', agent: 'ada', step: IMPLEMENT }),
      'Invalid',
      { kind: 'Factory', name: 'Pipao' },
    ],
    ...['build', 'build/a/b', 'build/.x', '/x'].map(
      (step) =>
        [
          `a hire whose step is not <workflow>/<step>: ${step}`,
          () => hireAgentAt(ROOT, { factory: 'pipao', agent: 'ada', step }),
          'Invalid',
          { kind: 'Hire', name: step.replace('/', '.') },
        ] satisfies [string, () => unknown, 'Invalid', { kind: string; name: string }],
    ),
    [
      'a hire whose agent is no name is Invalid',
      () => hireAgentAt(ROOT, { factory: 'pipao', agent: 'a/b', step: IMPLEMENT }),
      'Invalid',
      { kind: 'Hire', name: IMPLEMENT.replace('/', '.') },
    ],
  ];
  for (const [row, act, tag, about] of rows)
    test(row, async () => {
      const before = hiring();
      await assert.rejects(async () => await act(), refusedAbout(tag, about));
      assert.deepEqual(bytesOf('pipao'), before);
      assert.deepEqual(filed(), ['pipao']);
    });
});

describe('REFUSED: `nemia edit factories/<factory>` and `detach`, nothing written', () => {
  for (const verb of ['attach', 'detach'] as const) {
    const change = (workflow: string, factory = 'pipao') =>
      verb === 'attach' ? attachWorkflowAt(ROOT, { factory, workflow }) : detached(ROOT, factory, workflow);
    test(`${verb} in the default factory is a Conflict`, async () => {
      pipao();
      await assert.rejects(
        main(['factory', verb, 'default', 'build'], noEngine()),
        refusedAbout('Conflict', { kind: 'Factory', name: 'default' }),
      );
    });
    test(`${verb} in no factory is NotFound, naming those there are`, async () => {
      pipao();
      await assert.rejects(
        main(['factory', verb, 'nope', 'build'], noEngine()),
        refusedAbout('NotFound', { kind: 'Factory', name: 'nope' }),
      );
    });
    for (const workflow of ['', '.git', 'a/b', 'agents', 'skills'])
      test(`${verb} of ${JSON.stringify(workflow)}, which is no workflow's name, is Invalid`, () => {
        pipao();
        const before = bytesOf('pipao');
        assert.throws(() => change(workflow), refusedAbout('Invalid', UNDER_TEST));
        assert.deepEqual(bytesOf('pipao'), before);
        assert.deepEqual(filed(), ['pipao']);
      });
  }
  test('a detach of a workflow it still hires into is Invalid, naming each fire; once fired, it detaches', () => {
    const repo = pipao('build', 'builder');
    hireAgentAt(ROOT, { factory: 'pipao', agent: 'agora', step: 'build/review' });
    hireAgentAt(ROOT, { factory: 'pipao', agent: 'ada', step: IMPLEMENT });
    hireAgentAt(ROOT, { factory: 'pipao', agent: 'otto', step: 'builder/x' });
    const before = bytesOf('pipao');
    assert.throws(() => detached(ROOT, 'pipao', 'build'), refusedAbout('Invalid', UNDER_TEST));
    assert.deepEqual(bytesOf('pipao'), before);
    fireAgentAt(ROOT, { factory: 'pipao', step: IMPLEMENT });
    fireAgentAt(ROOT, { factory: 'pipao', step: 'build/review' });
    detached(ROOT, 'pipao', 'build');
    assert.deepEqual(
      fileOf('pipao'),
      {
        volumes: [{ path: repo, readOnly: false, name: volumeBase(repo) }],
        workflows: ['builder'],
        hires: { 'builder/x': 'otto' },
        generation: 9,
      },
      "builder's hire does not hold build",
    );
  });
});

describe('REFUSED: `nemia apply -f schedule.yaml -n <factory>` and `unschedule`, nothing written', () => {
  const at = { factory: 'pipao', workflow: 'janitor', cron: '0 9 * * 1', brief: 'Read the stats' };
  const rows: Array<[string, (repo: string) => unknown, string, string]> = [
    ['a cron Cron does not read, quoting it', () => setScheduleAt(ROOT, { ...at, cron: '61 * * * *' }), 'FieldValueInvalid', 'cron'],
    ['a zone Cron does not read', () => setScheduleAt(ROOT, { ...at, tz: 'Not/AZone' }), 'FieldValueInvalid', 'tz'],
    ['a cron that never fires', () => setScheduleAt(ROOT, { ...at, cron: '0 0 30 2 *', tz: 'UTC' }), 'FieldValueInvalid', 'cron'],
    ['an empty brief', () => setScheduleAt(ROOT, { ...at, brief: '  ' }), 'FieldValueRequired', 'brief'],
    [
      'a repository set, which is retired: the wiring places its runs',
      () => setScheduleAt(ROOT, { ...at, repo: '/elsewhere' }),
      'FieldValueNotSupported',
      'repo',
    ],
    [
      "the factory's own repository set, retired all the same",
      (repo) => setScheduleAt(ROOT, { ...at, repo }),
      'FieldValueNotSupported',
      'repo',
    ],
  ];
  for (const [row, act, reason, field] of rows)
    test(row, async () => {
      const repo = pipao('janitor');
      const before = bytesOf('pipao');
      await assert.rejects(async () => await act(repo), refusedFor('Invalid', reason, { kind: 'Schedule', name: 'janitor', field }));
      assert.deepEqual(bytesOf('pipao'), before);
    });
  test('a workflow the wiring places on none of a factory of two is refused naming the attach; one wired is written', () => {
    const repo = fresh();
    const other = fs.mkdtempSync(path.join(ROOT, 'repo-'));
    addFactoryAt(ROOT, { name: at.factory, volumes: [repo, other].map((r) => `${r}:rw`) });
    attachWorkflowAt(ROOT, at);
    const before = bytesOf(at.factory);
    assert.throws(
      () => setScheduleAt(ROOT, at),
      refusedFor('Invalid', 'FieldValueNotSupported', { kind: 'Schedule', name: 'janitor', field: 'repo' }),
    );
    assert.deepEqual(bytesOf(at.factory), before);
    attachWorkflowAt(ROOT, { ...at, repo: path.basename(other) });
    const written = setScheduleAt(ROOT, at).schedule;
    assert.equal(written.repo, undefined);
    assert.deepEqual(readFactoryAt(ROOT, at.factory).schedules[at.workflow], written);
  });
  test("an old schedule's repository sent back as it is, as a Schedule's object reads it, is written; another is refused", () => {
    const repo = pipao(at.workflow);
    const old = { cron: '0 9 * * 1', brief: 'Read the stats', repo, since: '2026-01-01T00:00:00.000Z' };
    plantFactory(ROOT, at.factory, `${JSON.stringify({ ...fileOf(at.factory), schedules: { [at.workflow]: old } })}\n`);
    const before = bytesOf(at.factory);
    assert.throws(
      () => setScheduleAt(ROOT, { ...at, repo: path.join(ROOT, 'elsewhere') }),
      refusedFor('Invalid', 'FieldValueNotSupported', { kind: 'Schedule', name: 'janitor', field: 'repo' }),
    );
    assert.deepEqual(bytesOf(at.factory), before);
    const again = setScheduleAt(ROOT, { ...at, cron: '0 10 * * 1', repo });
    assert.deepEqual(again.replaced, old);
    assert.equal(readFactoryAt(ROOT, at.factory).schedules[at.workflow]?.cron, '0 10 * * 1');
  });
});

describe('a factory file that does not read: listed with why, the others still listed, and refused to hire, fire, attach, detach and start', () => {
  test('`nemia get factories` lists each with why, by name', async () => {
    const repo = fresh();
    addFactoryAt(ROOT, { name: 'pipao', volumes: [`${repo}:rw`] });
    plantFactory(ROOT, 'empty', '{}\n');
    plantFactory(ROOT, 'torn', '{"volumes": [');
    plantFactory(ROOT, 'old', '{"repos": ["/x"]}\n');
    const listed = await listedBy();
    const [empty, old, made, torn] = listed;
    assert.deepEqual([empty?.[0], old?.[0], torn?.[0], listed.length], ['empty', 'old', 'torn', 4]);
    names(String(empty?.[1]), factoryKey('empty'), '`volumes`', 'nemia delete factories/empty');
    names(String(old?.[1]), factoryKey('old'), 'nemia up');
    assert.deepEqual(made, ['pipao', [repo]]);
    assert.ok(String(torn?.[1]).startsWith(factoryKey('torn')) && /JSON/.test(String(torn?.[1])));
  });
  test('a default.json written by hand stays a file, never listed as the default factory or a factory', async () => {
    const repo = fresh();
    addFactoryAt(ROOT, { name: 'pipao', volumes: [`${repo}:rw`] });
    fs.mkdirSync(FACTORIES, { recursive: true });
    fs.writeFileSync(path.join(FACTORIES, 'default.json'), '{"volumes": []}\n');
    assert.deepEqual(await listedBy(), [['pipao', [repo]]]);
    assert.ok(fs.existsSync(path.join(FACTORIES, 'default.json')), 'the file is left where it is');
    assert.deepEqual(filed(), ['pipao']);
  });
  for (const [key, verbs] of [
    ['hires', 'hire and fire'],
    ['workflows', 'attach and detach'],
  ] as const)
    test(`\`${key}\` that does not read: ${verbs} are Invalid, the bytes left; a read names it; no such factory is NotFound`, () => {
      fresh();
      plantFactory(ROOT, 'bent', `{"volumes": [], "${key}": 3}\n`);
      const before = bytesOf('bent');
      const bent = readFactoriesAt(ROOT).find((f) => f.name === 'bent');
      assert.ok(bent && 'error' in bent, 'listed with why');
      names(bent.error, `\`${key}\``);
      assert.throws(() => readFactoryAt(ROOT, 'bent'), refusedAbout('Invalid', { kind: 'Factory', name: 'bent' }));
      const acts =
        key === 'hires'
          ? [
              () => hireAgentAt(ROOT, { factory: 'bent', agent: 'ada', step: IMPLEMENT }),
              () => fireAgentAt(ROOT, { factory: 'bent', step: IMPLEMENT }),
            ]
          : [() => attachWorkflowAt(ROOT, { factory: 'bent', workflow: 'build' }), () => detached(ROOT, 'bent', 'build')];
      for (const act of acts) assert.throws(act, refusedAbout('Invalid', { kind: 'Factory', name: 'bent' }));
      assert.deepEqual(bytesOf('bent'), before);
      assert.throws(() => readFactoryAt(ROOT, 'nope'), refusedAbout('NotFound', { kind: 'Factory', name: 'nope' }));
    });
});

describe("a factory's revisions: pinned when its file says nothing, written by `nemia edit factories/<factory>`, and a third value refused", () => {
  test('a file whose `revisions` is neither follow nor pinned does not read, naming the key', () => {
    fresh();
    plantFactory(ROOT, 'bent', '{"volumes": [], "revisions": "always"}\n');
    assert.throws(() => readFactoryAt(ROOT, 'bent'), refusedAbout('Invalid', { kind: 'Factory', name: 'bent' }));
  });
  for (const [row, argv, refusal] of [
    [
      'the default factory is a Conflict',
      ['factory', 'revisions', 'default', 'follow'],
      refusedAbout('Conflict', { kind: 'Factory', name: 'default' }),
    ],
    [
      'a policy that is neither is refused before the file is read',
      ['factory', 'revisions', 'pipao', 'always'],
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Factory', name: 'pipao', field: 'revisions' }),
    ],
    [
      'no such factory is NotFound',
      ['factory', 'revisions', 'nope', 'follow'],
      refusedAbout('NotFound', { kind: 'Factory', name: 'nope' }),
    ],
  ] as const)
    test(`REFUSED: ${row}, nothing written`, async () => {
      pipao();
      const before = bytesOf('pipao');
      await assert.rejects(main([...argv], noEngine()), refusal);
      assert.deepEqual(bytesOf('pipao'), before);
    });
});

describe('REFUSED: a detach of a workflow its template still triggers', () => {
  const treeTriggering = (workflow: string) => {
    const tree = scratch('wf-tree-triggers-');
    const trigger = { selector: 'ready', target: { kind: 'Workflow', name: workflow }, since: '' };
    fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: [workflow], hires: {}, triggers: { door: trigger } }));
    return tree;
  };
  const templated = (tree: string) => {
    const factory: Factory = { name: 'acme', volumes: [], workflows: ['front-door'], hires: {}, schedules: {}, tree };
    return factory;
  };
  test("its template's trigger on it refuses the detach as Invalid, naming the trigger; one on another workflow lets it go", () => {
    assert.throws(
      () => wiringChecked(templated(treeTriggering('front-door')), { verb: 'detach', workflow: 'front-door' }),
      refusedAbout('Invalid', { kind: 'Factory', name: 'acme' }),
    );
    assert.deepEqual(wiringChecked(templated(treeTriggering('intake')), { verb: 'detach', workflow: 'front-door' }).workflows, []);
  });
});

describe('the values each label key takes: a hand-made factory reads its record, a templated one its tree', () => {
  test("a hand-made factory's record states them, and a verb that writes it back keeps them", () => {
    const repo = fresh();
    addFactoryAt(ROOT, { name: 'mill', volumes: [`${repo}:rw`] });
    plantFactory(ROOT, 'mill', JSON.stringify({ ...fileOf('mill'), labelValues: { work: ['feature', 'fix'] } }));
    assert.deepEqual(readFactoryAt(ROOT, 'mill').labelValues, { work: ['feature', 'fix'] });
    attachWorkflowAt(ROOT, { factory: 'mill', workflow: 'build' });
    assert.deepEqual(fileOf('mill').labelValues, { work: ['feature', 'fix'] });
    assert.deepEqual(readFactoryAt(ROOT, 'mill').labelValues, { work: ['feature', 'fix'] });
  });
  test("a hand-made factory's record states the label keys every card carries, and a verb that writes it back keeps them", () => {
    const repo = fresh();
    addFactoryAt(ROOT, { name: 'mill', volumes: [`${repo}:rw`] });
    plantFactory(ROOT, 'mill', JSON.stringify({ ...fileOf('mill'), requiredLabels: ['team', 'stage'] }));
    assert.deepEqual(readFactoryAt(ROOT, 'mill').requiredLabels, ['team', 'stage']);
    attachWorkflowAt(ROOT, { factory: 'mill', workflow: 'build' });
    assert.deepEqual(fileOf('mill').requiredLabels, ['team', 'stage']);
    assert.deepEqual(readFactoryAt(ROOT, 'mill').requiredLabels, ['team', 'stage']);
  });
  test("a hand-made factory's record states its first workflow, and a verb that writes it back keeps it", () => {
    const repo = fresh();
    addFactoryAt(ROOT, { name: 'mill', volumes: [`${repo}:rw`] });
    plantFactory(ROOT, 'mill', JSON.stringify({ ...fileOf('mill'), firstWorkflow: 'build' }));
    assert.equal(readFactoryAt(ROOT, 'mill').firstWorkflow, 'build');
    attachWorkflowAt(ROOT, { factory: 'mill', workflow: 'build' });
    assert.equal(fileOf('mill').firstWorkflow, 'build');
  });
  test("a record and a tree's wiring written before `radius` left the factory still read, and the factory answers none of it", () => {
    fresh();
    const radius = { agentFacing: ['**/GUIDE.md'], checkAffecting: ['**/Makefile'], lessons: ['docs/'] };
    plantFactory(ROOT, 'mill', JSON.stringify({ volumes: [], workflows: ['build'], radius }));
    plantFactory(ROOT, 'acme', JSON.stringify({ volumes: [], template: { source: 't', version: '1.0.0', params: {} } }));
    const tree = treeDir(ROOT, 'acme');
    fs.mkdirSync(tree, { recursive: true });
    fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['build'], hires: {}, radius }));
    for (const name of ['mill', 'acme']) {
      const read = readFactoryAt(ROOT, name);
      assert.deepEqual([read.workflows, 'radius' in read], [['build'], false], name);
    }
  });
  test("a templated factory reads its tree's wiring, never its record's", () => {
    fresh();
    plantFactory(
      ROOT,
      'acme',
      JSON.stringify({ volumes: [], labelValues: { work: ['ignored'] }, template: { source: 't', version: '1.0.0', params: {} } }),
    );
    const tree = treeDir(ROOT, 'acme');
    fs.mkdirSync(tree, { recursive: true });
    fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: [], hires: {}, labelValues: { work: ['fix'] } }));
    assert.deepEqual(readFactoryAt(ROOT, 'acme').labelValues, { work: ['fix'] });
  });
  test('a record that still holds template.params reads them as settings, and its next write holds settings and no params', () => {
    fresh();
    plantFactory(
      ROOT,
      'old',
      JSON.stringify({
        volumes: [{ path: '/work/old', readOnly: false, name: 'old' }],
        template: { source: 't', version: '1.0.0', params: { budget: 7 } },
      }),
    );
    assert.deepEqual(readFactoryAt(ROOT, 'old').settings, { budget: 7 });
    assert.deepEqual(readFactoryAt(ROOT, 'old').template, { source: 't', version: '1.0.0' });
    const tree = treeDir(ROOT, 'old');
    fs.mkdirSync(tree, { recursive: true });
    fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['build'], hires: {} }));
    setScheduleAt(ROOT, { factory: 'old', workflow: 'build', cron: '0 9 * * 1', brief: 'weekly' });
    const written = fileOf('old');
    assert.deepEqual(written.settings, { budget: 7 });
    assert.deepEqual(written.template, { source: 't', version: '1.0.0' });
  });
});

describe('a refusal of a change of wiring names the part the change writes', () => {
  const acme: Factory = { name: 'acme', volumes: [{ path: '/repo', readOnly: false }], workflows: ['make'], hires: {}, schedules: {} };
  test('wiringPart: a step joins to its Hire at its first slash, the joined name the contract leaves to this test', () => {
    assert.deepEqual(wiringPart('acme', { verb: 'hire', step: 'a.b/c/d', agent: 'x' }), { kind: 'Hire', name: 'a.b.c/d' });
    assert.deepEqual(wiringPart('acme', { verb: 'fire', step: 'make/plan' }), { kind: 'Hire', name: 'make.plan' });
  });
  test('wiringChecked uses it: a fire of a step nothing hired is NotFound naming the Hire', () => {
    assert.throws(
      () => wiringChecked(acme, { verb: 'fire', step: 'make/plan' }),
      (err: Error & { _tag?: string; details?: unknown }) =>
        err._tag === 'NotFound' && JSON.stringify(err.details) === JSON.stringify({ kind: 'Hire', name: 'make.plan' }),
    );
  });
});
