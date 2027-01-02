/**
 * A hand-made factory taken over in place by a template, told as one person's story on the stage (`test/story.ts`) over a scratch
 * store: a factory made by hand with a repository, a schedule, an instruction, a key a later nemia wrote, a card filed for its workflow
 * and a run in flight. `nemia factory adopt --dry-run --template` previews the takeover and writes nothing; `nemia factory adopt
 * --plan` writes it;
 * the card then starts on the tree; the run in flight keeps its record; the controller's next pass finds the factory applied; and a
 * takeover stopped between its writes is finished by the next. Then the settings the factory held, kept or named as dropped, and what
 * `nemia factory adopt` refuses, each with nothing written.
 * The test's own store is at `ROOT`, its settings given as `ENV`.
 */
import { factoriesNow, factoryText, plantCard, plantFactory, plantRun, runRecord, runText, dropCard } from '../../testing.ts';
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { parse, stringify } from 'yaml';
import { setKey } from '../../test/step-key.ts';
import { staged, story } from '../../test/story.ts';
import { teamCopy } from '../../test/team.ts';
import { templated as programsAt } from '../../test/templated.ts';
import { readFactoryAt } from '../../testing.ts';
import { appliedDir, treeDir } from '../factory/applied/applied.store.ts';
import { advanceRun, startRun } from '../runner.ts';
import { told, type StartedAnswer } from '../../test/typed.ts';
import { refusedFor } from '../../test/assessed.ts';
import { engineOf, runWith } from '../runtime-client.ts';
import { FACTORY_ADOPT } from './adopt.verb.ts';
import { FACTORY_WORDS, factoryInstruction } from '../factory/words.verb.ts';
import { withBuiltins } from '../../test/templated.ts';
import { withRequestCaller } from '../token/request-caller.verb.ts';
import type { Env } from '../config/config.store.ts';

const ROOT = scratch('wf-adopt-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
const FACTORIES = path.join(ROOT, 'factories');
const { exportTemplate, reconciled } = programsAt(ROOT);
/** `nemia` as a person types it: a verb the client holds run onto its handler (`told`); the rest by the CLI. */
const stage = staged({ runWith, main: told, engineOf, env: ENV });

/** Every file under `dir`, by its path in it, with its bytes, so a verb is seen to have written nothing there. */
const bytesUnder = (dir: string) =>
  (fs.existsSync(dir)
    ? Object.fromEntries(
        (fs.readdirSync(dir, { recursive: true }) as string[])
          .filter((f) => fs.statSync(path.join(dir, f)).isFile())
          .sort()
          .map((f) => [f, fs.readFileSync(path.join(dir, f), 'base64')]),
      )
    : {}) satisfies Record<string, string>;

/** What `argv` printed, as `nemia` prints it, line by line. */
async function printedBy(...argv: string[]) {
  const printed: string[] = [];
  const log = vi.spyOn(console, 'log');
  try {
    await stage.main(argv);
  } finally {
    printed.push(...log.mock.calls.flatMap((words) => [words.join(' ')]));
    log.mockRestore();
  }
  return printed.flatMap((p) => p.split('\n'));
}

/** The id of the run `nemia start <argv>` answered. */
const startedId = async (...argv: string[]) => ((await stage.main(['start', ...argv])) as StartedAnswer).id;

/**
 * The takeover `nemia factory adopt <name> --dry-run --template <dir>` previews, with the words `sets`: its plan, its digest and the line
 * that takes it over.
 */
const previewed = async (name: string, dir: string, ...sets: string[]) =>
  (await stage.main(['factory', 'adopt', name, '--template', dir, ...sets, '--dry-run'])) as {
    plan: { runs: { ids: readonly string[] }; dropped: readonly string[] };
    digest: string;
    line: string;
  };

/** The file of the factory `name`, as JSON. */
const fileOf = (name: string) => JSON.parse(factoryText(ROOT, name) ?? '{}') as Record<string, unknown>;

/** A repository holding the tests' team as its `workflows/`, in one commit, and the team exported from it as a template. */
function repoAndTemplate() {
  const repo = scratch('wf-adopt-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stage.place().world.repository(repo, {});
  stage.place().world.commit(repo, 'base');
  const dir = path.join(scratch('wf-adopt-template-'), 'team');
  exportTemplate({ dir, from: repo });
  return { repo, dir } satisfies { repo: string; dir: string };
}

/** A hand-made factory `name` on `repo`, offering the team's `dev`. */
async function madeByHand(name: string, repo: string) {
  await printedBy('factory', 'add', name, '--volume', `${repo}:rw`, '--no-trust');
  await printedBy('factory', 'attach', name, 'dev');
}

/**
 * A run of `factory` that finished, as an intake's does: its one step signed off, no commit landed. Started on a folder of its own,
 * its record then naming `factory`, as a run started there names it.
 */
async function aFinished(repo: string, factory: string) {
  const steps = scratch('wf-adopt-once-');
  fs.writeFileSync(path.join(steps, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(steps, 'work.md'), '---\nkind: step\nplace: git\n---\nname it\n');
  const board = stage.board();
  const { id } = await stage.runPlaced(startRun({ brief: 'Name it', repo, workflowDir: steps }));
  plantRun(ROOT, id, `${JSON.stringify({ ...JSON.parse(runText(ROOT, id) ?? ''), factory }, null, 2)}\n`);
  await stage.runWith(board.e, advanceRun(runRecord(ROOT, id)));
  board.settle(`${id}-work`, 'succeeded', { outcome: 'done', summary: 'named it', artifacts: [], needs: null });
  await stage.runWith(board.e, advanceRun(runRecord(ROOT, id)));
  return id;
}

/** A card filed for the factory `factory` and the workflow `workflow`, its record planted: its name. */
function card(name: string, factory: string, workflow: string) {
  plantCard(ROOT, name, `---\nworkflow: ${workflow}\nfactory: ${factory}\n---\n\nCache the views.\n`);
  return name;
}

describe('a hand-made factory taken over by a template: previewed, written, its card started, its run kept, then applied', () => {
  const s = story(test);
  let repo = '';
  let dir = '';
  let run = '';
  let finished = '';
  let digest = '';
  let cardFile = '';
  let runBefore = '';
  s.test(
    'a factory made by hand: a repository, a schedule, an instruction, a later key, a filed card, a run in flight and one finished',
    async () => {
      ({ repo, dir } = repoAndTemplate());
      await madeByHand('crew', repo);
      await printedBy('factory', 'schedule', 'crew', 'dev', '--cron', '0 9 * * *', '--brief', 'Look at the views');
      await printedBy('factory', 'words', 'crew', '--store');
      plantFactory(ROOT, 'crew', `${JSON.stringify({ ...fileOf('crew'), later: { kept: true } }, null, 2)}\n`);
      run = await startedId('Cache the views', '--factory', 'crew', '--workflows', 'dev', '--repo', repo);
      runBefore = JSON.stringify(runRecord(ROOT, run));
      finished = await aFinished(repo, 'crew');
      cardFile = card('views', 'crew', 'dev');
    },
  );
  s.test('nemia factory adopt --dry-run --template previews the takeover, answers its digest, and writes nothing', async () => {
    const before = bytesUnder(ROOT);
    const planned = await previewed('crew', dir);
    assert.deepEqual(bytesUnder(ROOT), before, 'the preview writes nothing');
    assert.equal(fs.existsSync(appliedDir(ROOT, 'crew')), false);
    assert.equal(fs.existsSync(treeDir(ROOT, 'crew')), false);
    const { ids } = planned.plan.runs;
    assert.ok(ids.includes(run), `it names the run in flight: ${ids.join(', ')}`);
    assert.equal(ids.includes(finished), false, 'it leaves off the run that finished');
    digest = planned.digest;
    assert.ok(planned.line.includes(`nemia factory adopt crew --template ${dir} --plan ${digest}`), planned.line);
  });
  s.test('nemia factory adopt --plan stages the render and gives the file the template, every other key kept', async () => {
    await printedBy('factory', 'adopt', 'crew', '--template', dir, '--plan', digest);
    const file = fileOf('crew');
    const template = file.template as { source: string; version: string };
    assert.equal(template.source, dir);
    assert.equal(file.settings, undefined, 'a template with no setting given adds none');
    assert.deepEqual(
      (file.volumes as { path: string; readOnly: boolean }[]).filter((v) => !v.readOnly).map((v) => v.path),
      [repo],
    );
    assert.deepEqual(Object.keys(file.schedules as object), ['dev']);
    assert.deepEqual(file.instruction, { store: true });
    assert.deepEqual(file.later, { kept: true });
    assert.deepEqual(file.workflows, ['dev', 'instructions-review', 'stats-review'], 'the hand-made wiring is kept in the file, unread');
    assert.deepEqual(bytesUnder(appliedDir(ROOT, 'crew')), bytesUnder(treeDir(ROOT, 'crew')), 'the base and the tree are the render');
    const read = readFactoryAt(ROOT, 'crew');
    assert.equal(read.tree, treeDir(ROOT, 'crew'));
    assert.ok(read.workflows.includes('dev'), "it reads the tree's wiring");
  });
  s.test('the card filed before the takeover starts, on the workflow in the tree', async () => {
    const started = await startedId(cardFile);
    assert.ok(runRecord(ROOT, started).workflowDir.startsWith(treeDir(ROOT, 'crew')), runRecord(ROOT, started).workflowDir);
  });
  s.test('the run in flight keeps its record as it was: its workflow folder and its frozen steps', () => {
    assert.equal(JSON.stringify(runRecord(ROOT, run)), runBefore);
  });
  s.test("the controller's next pass finds it applied, with no upgrade under way", async () => {
    const status = await reconciled(readFactoryAt(ROOT, 'crew') as Parameters<typeof reconciled>[0]);
    assert.deepEqual(
      status.conditions.map((c) => [c.type, c.status, c.reason]),
      [
        ['Applied', 'True', 'Rendered'],
        ['ConflictsPending', 'False', 'NoUpgrade'],
      ],
    );
  });
  s.test('a takeover stopped after staging, before the file, is finished by the next', async () => {
    const { template: _gone, ...rest } = fileOf('crew');
    plantFactory(ROOT, 'crew', `${JSON.stringify(rest, null, 2)}\n`);
    const { digest: again } = await previewed('crew', dir);
    await printedBy('factory', 'adopt', 'crew', '--template', dir, '--plan', again);
    assert.equal((fileOf('crew').template as { source: string }).source, dir);
  });
});

describe("a hand-made factory's own instruction, through a takeover by a template that ships one", () => {
  let repo!: string;
  let dir!: string;
  beforeAll(() => {
    ({ repo, dir } = repoAndTemplate());
    const manifest = path.join(dir, 'nemia.yaml');
    fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace(/^spec:\n/m, 'spec:\n  instruction: { path: NEMIA.md }\n'));
    fs.writeFileSync(path.join(dir, 'NEMIA.md'), "The template's words.\n");
  });
  const readAfter = async (name: string) => {
    const { digest } = await previewed(name, dir);
    await printedBy('factory', 'adopt', name, '--template', dir, '--plan', digest);
    return factoriesNow(ROOT, factoryInstruction(ROOT, name)).words;
  };
  test('the words written for it stay, and a takeover stopped before its file is finished by the next', async () => {
    await madeByHand('voiced', repo);
    await printedBy('factory', 'words', 'voiced', '--store');
    await stage.runWith(stage.board().e, FACTORY_WORDS.handler({ factory: 'voiced', instruction: 'Ask me before anything ships.\n' }));
    const before = fileOf('voiced');
    assert.equal(await readAfter('voiced'), 'Ask me before anything ships.\n');
    plantFactory(ROOT, 'voiced', `${JSON.stringify(before, null, 2)}\n`);
    assert.equal(await readAfter('voiced'), 'Ask me before anything ships.\n');
  });
  test('a factory with none is given none', async () => {
    await madeByHand('silent', repo);
    assert.equal(await readAfter('silent'), null);
  });
});

describe('the settings a hand-made factory held, through a takeover', () => {
  let repo!: string;
  let dir!: string;
  beforeAll(() => {
    ({ repo, dir } = repoAndTemplate());
    setKey(dir, 'workflows/dev/WORKFLOW.md', 'settings', '{ budget: { type: number, description: Dollars for a review., default: 7 } }');
  });
  const takenOver = async (name: string, settings: Record<string, unknown>, ...sets: string[]) => {
    await madeByHand(name, repo);
    plantFactory(ROOT, name, `${JSON.stringify({ ...fileOf(name), settings }, null, 2)}\n`);
    const { plan, digest } = await previewed(name, dir, ...sets);
    await printedBy('factory', 'adopt', name, '--template', dir, ...sets, '--plan', digest);
    return { dropped: plan.dropped, held: fileOf(name).settings };
  };
  test("the template's and a builtin workflow's are kept, and the controller renders them", async () => {
    const settings = { budget: 9, keptSkills: 'grilling' };
    assert.deepEqual(await takenOver('holding', settings), { dropped: [], held: settings });
    const status = await reconciled(readFactoryAt(ROOT, 'holding') as Parameters<typeof reconciled>[0]);
    assert.equal(status.conditions[0]?.reason, 'Rendered');
  });
  test('a --set wins over the value held, the others kept', async () => {
    assert.deepEqual(await takenOver('overlaid', { budget: 9, keptSkills: 'grilling' }, '--set', 'budget=11'), {
      dropped: [],
      held: { budget: 11, keptSkills: 'grilling' },
    });
  });
  test('one nothing declares is dropped, and the preview names it', async () => {
    assert.deepEqual(await takenOver('misspelt', { budgte: 9, keptSkills: 'grilling' }), {
      dropped: ['budgte'],
      held: { budget: 7, keptSkills: 'grilling' },
    });
  });
});

describe('what nemia factory adopt refuses, each with nothing written', () => {
  let repo!: string;
  let dir!: string;
  beforeAll(() => {
    ({ repo, dir } = repoAndTemplate());
  });
  const nothingWritten = async (argv: string[], refused: (err: Error) => boolean) => {
    const before = bytesUnder(ROOT);
    await assert.rejects(stage.main(argv), refused);
    assert.deepEqual(bytesUnder(ROOT), before, `${argv.join(' ')} wrote nothing`);
  };
  const planOf = async (_t: unknown, name: string) => (await previewed(name, dir)).digest;
  test('no --plan: Invalid, its way out the preview', async () => {
    await madeByHand('noplan', repo);
    await nothingWritten(
      ['factory', 'adopt', 'noplan', '--template', dir],
      refusedFor('Invalid', 'FieldValueRequired', { kind: 'Factory', name: 'noplan', field: 'payload.plan', fixes: ['Preview it'] }),
    );
  });
  test("a plan gone stale since the factory's file changed: Conflict, its way out the preview", async (t) => {
    await madeByHand('stale', repo);
    const plan = await planOf(t, 'stale');
    await printedBy('factory', 'revisions', 'stale', 'follow');
    await nothingWritten(
      ['factory', 'adopt', 'stale', '--template', dir, '--plan', plan],
      refusedFor('Conflict', 'FieldValueInvalid', { kind: 'Factory', name: 'stale', field: 'payload.plan', fixes: ['Preview it'] }),
    );
  });
  test('a factory made from a template already: Conflict, its way out the upgrade', async () => {
    await printedBy('factory', 'add', 'made', '--template', dir, '--volume', `${repo}:rw`, '--no-trust');
    await nothingWritten(
      ['factory', 'adopt', 'made', '--template', dir, '--plan', 'sha256:0'],
      refusedFor('Conflict', 'Templated', { kind: 'Factory', name: 'made', fixes: ['Upgrade it'] }),
    );
  });
  test('the default factory: Conflict', async () => {
    await nothingWritten(
      ['factory', 'adopt', 'default', '--template', dir, '--plan', 'sha256:0'],
      refusedFor('Conflict', undefined, { kind: 'Factory', name: 'default' }),
    );
  });
  test('no --template: Invalid, its way out one named', async () => {
    await madeByHand('untold', repo);
    await nothingWritten(
      ['factory', 'adopt', 'untold', '--dry-run'],
      refusedFor('Invalid', 'FieldValueRequired', {
        kind: 'Factory',
        name: 'untold',
        field: 'payload.template',
        fixes: ['Name a template'],
      }),
    );
  });
  test('no such factory: NotFound, naming those there are', async () => {
    await nothingWritten(
      ['factory', 'adopt', 'nowhere', '--template', dir, '--plan', 'sha256:0'],
      refusedFor('NotFound', undefined, { kind: 'Factory', name: 'nowhere' }),
    );
  });
  test('a card filed and not started for a workflow the template does not offer: Conflict, its way out to start it or give it another workflow', async (t) => {
    await madeByHand('carded', repo);
    await printedBy('factory', 'attach', 'carded', 'gone');
    card('lost', 'carded', 'gone');
    const plan = await planOf(t, 'carded');
    await nothingWritten(
      ['factory', 'adopt', 'carded', '--template', dir, '--plan', plan],
      refusedFor('Conflict', 'Stranded', { kind: 'Factory', name: 'carded', fixes: ['Start the card', 'Give it another workflow'] }),
    );
    dropCard(ROOT, 'lost');
  });
  test('a schedule of a workflow the template does not offer: Conflict, its way out to delete it', async (t) => {
    await madeByHand('timed', repo);
    await printedBy('factory', 'attach', 'timed', 'gone');
    await printedBy('factory', 'schedule', 'timed', 'gone', '--cron', '0 9 * * *', '--brief', 'b');
    const plan = await planOf(t, 'timed');
    await nothingWritten(
      ['factory', 'adopt', 'timed', '--template', dir, '--plan', plan],
      refusedFor('Conflict', 'Stranded', { kind: 'Factory', name: 'timed', fixes: ['Delete the schedule'] }),
    );
  });
  test('a tree already there with other bytes: Conflict, its way out in words', async (t) => {
    await madeByHand('leftover', repo);
    fs.mkdirSync(path.join(FACTORIES, 'leftover', 'tree'), { recursive: true });
    fs.writeFileSync(path.join(FACTORIES, 'leftover', 'tree', 'mine.md'), 'mine\n');
    const plan = await planOf(t, 'leftover');
    await nothingWritten(
      ['factory', 'adopt', 'leftover', '--template', dir, '--plan', plan],
      refusedFor('Conflict', 'LeftBehind', { kind: 'Factory', name: 'leftover', fixes: ['Clear what is there'] }),
    );
  });
  test('a template that does not pass its check: Invalid', async () => {
    await madeByHand('broken', repo);
    const bad = path.join(scratch('wf-adopt-bad-'), 'bad');
    fs.mkdirSync(bad);
    await nothingWritten(
      ['factory', 'adopt', 'broken', '--template', bad, '--plan', 'sha256:0'],
      refusedFor('Invalid', 'FieldValueInvalid', {
        kind: 'Factory',
        name: 'broken',
        fixes: ['Name another template', 'Mend the template'],
      }),
    );
  });
  test('a --set of a parameter the template does not declare, or of a value its setting does not list: Invalid, at the setting', async () => {
    await madeByHand('unset', repo);
    await nothingWritten(
      ['factory', 'adopt', 'unset', '--template', dir, '--set', 'nothing=1', '--plan', 'sha256:0'],
      refusedFor('Invalid', 'FieldValueNotFound', {
        kind: 'Factory',
        name: 'unset',
        field: 'settings.nothing',
        fixes: ['Leave nothing out'],
      }),
    );
    const voiced = path.join(scratch('wf-adopt-voiced-'), 'team');
    fs.cpSync(dir, voiced, { recursive: true });
    const page = path.join(voiced, 'nemia.yaml');
    const manifest = parse(fs.readFileSync(page, 'utf8'));
    manifest.spec.settings = {
      ...manifest.spec.settings,
      voice: { type: 'string', description: 'How it speaks.', default: 'Soft', oneOf: [{ const: 'Soft', description: 'Softly.' }] },
    };
    fs.writeFileSync(page, stringify(manifest, { lineWidth: 0 }));
    await nothingWritten(
      ['factory', 'adopt', 'unset', '--template', voiced, '--set', 'voice=Loud', '--plan', 'sha256:0'],
      refusedFor('Invalid', 'FieldValueNotSupported', { kind: 'Factory', name: 'unset', field: 'settings.voice' }),
    );
  });
});

test("a takeover by a user who does not hold factory-instruction goes through, the factory's instruction left as it was", async () => {
  const { repo, dir } = repoAndTemplate();
  await madeByHand('told', repo);
  fs.writeFileSync(path.join(dir, 'NEMIA.md'), 'Ask nobody.\n');
  const { digest } = await previewed('told', dir);
  const kim = { kind: 'user', name: 'kim', token: null } as const;
  await stage.runWith(
    stage.board().e,
    withRequestCaller(kim)(FACTORY_ADOPT.handler({ factory: 'told', template: dir, plan: digest }, undefined)),
  );
  assert.notEqual(fileOf('told').template, undefined);
  assert.equal(factoriesNow(ROOT, factoryInstruction(ROOT, 'told')).words, null);
});

describe('--template names a builtin template by its name: the takeover records the name, and a name no builtin has is refused', () => {
  let repo!: string;
  let dir!: string;
  let builtins!: string;
  beforeAll(async () => {
    const t = teardowns();
    ({ repo, dir } = repoAndTemplate());
    builtins = scratch('wf-adopt-builtins-');
    fs.cpSync(dir, path.join(builtins, 'team'), { recursive: true });
    await madeByHand('named', repo);
    return t.end;
  });
  const handled = <D extends object>(command: { handler: (...a: never[]) => unknown }, args: Record<string, unknown>) =>
    stage.runWith<D, unknown>(stage.board().e, withBuiltins((command.handler as Function)(args, undefined, ROOT), builtins));
  test('REFUSED NotFound, nothing written: a preview and a takeover by a name no builtin template has', async () => {
    const before = bytesUnder(ROOT);
    await assert.rejects(
      handled(FACTORY_ADOPT, { factory: 'named', template: 'nope', dryRun: 'All' }),
      refusedFor('NotFound', undefined, { kind: 'Template' }),
    );
    await assert.rejects(
      handled(FACTORY_ADOPT, { factory: 'named', template: 'nope', plan: 'sha256:0' }),
      refusedFor('NotFound', undefined, { kind: 'Template' }),
    );
    assert.deepEqual(bytesUnder(ROOT), before);
  });
  test("a factory taken over by --template <name> records the name, and the controller's pass finds it applied", async () => {
    const preview = await handled<{ digest: string; line: string }>(FACTORY_ADOPT, { factory: 'named', template: 'team', dryRun: 'All' });
    assert.ok(preview.line.includes('--template team '), preview.line);
    await handled(FACTORY_ADOPT, { factory: 'named', template: 'team', plan: preview.digest });
    assert.equal((fileOf('named').template as { source: string }).source, 'team');
    const status = await programsAt(ROOT, builtins).reconciled(readFactoryAt(ROOT, 'named') as Parameters<typeof reconciled>[0]);
    assert.equal(status.conditions[0]?.reason, 'Rendered');
  });
});
