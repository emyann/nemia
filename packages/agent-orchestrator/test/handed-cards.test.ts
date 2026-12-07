/**
 * `nemia start --card`, as a person meets it: the inbox cards named are copied into the run's `inputs/cards/`, their names frozen on the
 * record, and every step is filed with the inputs folder read-only and told the cards under what was asked for; a card removed from the
 * inbox afterwards still reads in the run. A name that cannot be handed — no card, a name given twice, no card's name, an `--input` that
 * would take the cards' folder — is refused before anything is written, by its kind. `nemia start <folder>` refuses `--card`. One story
 * on the stage (`story.ts`).
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { cardKey, dropRecord, keysUnder, plantCard, runFolderNames, runRecord } from '../testing.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { advanceRun, runWith } from '../src/runner.ts';
import { cardsDir } from '../src/record/record.store.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { readsAt, writesAt, type Filed } from './mounted.ts';
import type { Env } from '../src/config/config.store.ts';
import { factsOf, typed } from './typed.ts';
import type { Started } from '../src/start/commands.verb.ts';
import { COMMAND_WORDS } from 'objects';
import type { Place } from '../src/runner.ts';
import type { Engine } from '../src/cli/flags.ts';

const ROOT = scratch('wf-handed-cards-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_DEFAULT_FACTORY_STARTS: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
  NEMIA_DAEMON_START: 'off',
};
/**
 * A command line as a person types it: a verb the client holds (`objects`' `COMMAND_WORDS`) run on its entry's handler (`typed`), as the
 * api runs it; any other through this CLI's `main`.
 */
const typedOrMain = (argv: string[], e?: Engine, _demand?: unknown, place?: Place, env?: Env) =>
  (COMMAND_WORDS.some((w) => w.name === argv[0] || w.name.startsWith(`${argv[0]} `))
    ? typed(argv, e, undefined, place, env)
    : main(argv, e, undefined, place, env)) satisfies Promise<unknown>;
const stage = staged({ runWith, main: typedOrMain, engineOf, env: ENV });

/** A repository of the stage's place with one file, so `nemia start` has a base to record. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n' });
  return repo;
};

/** implement, then review after it. */
const twoSteps = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), '---\nplace: git\n---\nimplement it\n');
  fs.writeFileSync(path.join(dir, 'review.md'), '---\nafter: implement\nplace: git\n---\nreview it\n');
  return dir;
};

/** Files the card `name` in the store's inbox with `text`, as its record. */
const fileCard = (name: string, text: string) => plantCard(ROOT, name, text);

/** What `nemia start` answered, with the facts the client words. */
const startedBy = async (argv: string[]) => factsOf((await stage.main(argv)) as Started);

const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));

/** The store's runs, by their directory: what a refused start must leave as it was. */
const runsNow = () => [...runFolderNames(ROOT), ...keysUnder(ROOT, '/registry/runs/')].sort() satisfies string[];

/** The refusal's kind and exit code, never its sentence. */
const refusedAs = (tag: string) => (err: Error & { _tag?: string; exitCode?: number }) => {
  assert.equal(err._tag, tag);
  assert.equal(err.exitCode, 2);
  return true;
};

const LQ = '---\nlabels: { area: run-core }\n---\nOne surface for the lists.\n';
const QE = 'Say which rows a run reads.\n\nA second paragraph, as written.\n';

describe('nemia start --card hands the run inbox cards: copied at start, mounted read-only on every step, named on every brief', () => {
  let repo!: string;
  beforeAll(() => {
    const t = teardowns();
    fileCard('lists-lbpq', LQ);
    fileCard('rows-qeyh', QE);
    repo = aRepo();
    return t.end;
  });
  const s = story(test);
  let id = '';
  s.test("the cards are copied into the run's inputs/cards byte for byte, their names frozen on the record", async () => {
    const started = await startedBy([
      'start',
      'untangle the lists',
      '--workflows',
      twoSteps(),
      '--repo',
      repo,
      '--no-worktree',
      '--card',
      'lists-lbpq',
      '--card=rows-qeyh',
    ]);
    id = started.id;
    const run = runRecord(ROOT, id);
    assert.deepEqual(run.cards, ['lists-lbpq', 'rows-qeyh'], 'by name, in the order given');
    assert.equal(run.inputs, undefined, 'no --input was given');
    assert.equal(fs.readFileSync(path.join(cardsDir(ROOT, run), 'lists-lbpq.md'), 'utf8'), LQ);
    assert.equal(fs.readFileSync(path.join(cardsDir(ROOT, run), 'rows-qeyh.md'), 'utf8'), QE);
    assert.deepEqual(
      started.facts.cards,
      { names: ['lists-lbpq', 'rows-qeyh'], dir: cardsDir(ROOT, run) },
      'the start says the cards, in order, and where it copied them',
    );
  });
  const handed = (name: string) => {
    const spec = stage.board().specs.find((x) => x.id === `${id}-${name}`);
    assert.ok(spec, `${name} is filed`);
    const config = spec.config as Filed;
    const dir = cardsDir(ROOT, runRecord(ROOT, id));
    for (const card of ['lists-lbpq', 'rows-qeyh']) {
      assert.ok(readsAt(config, path.join(dir, `${card}.md`)), `${name} reads ${card}`);
      assert.ok(!writesAt(config, path.join(dir, `${card}.md`)), `${name} writes no card`);
      assert.ok(spec.brief.includes(`\`${card}\``), `${name}'s brief names ${card}`);
    }
  };
  s.test('the first step is filed with the inputs folder read-only, and its brief names both cards', async () => {
    assert.deepEqual((await pass(id)).filed, ['implement']);
    handed('implement');
  });
  s.test('a card removed from the inbox still reads in the run, and the next step is handed it too', async () => {
    dropRecord(ROOT, cardKey('lists-lbpq'));
    assert.equal(fs.readFileSync(path.join(cardsDir(ROOT, runRecord(ROOT, id)), 'lists-lbpq.md'), 'utf8'), LQ);
    stage.board().settle(`${id}-implement`, 'succeeded', { outcome: 'done', summary: 'built', artifacts: [], needs: null });
    assert.deepEqual((await pass(id)).filed, ['review']);
    handed('review');
  });
  s.test('a card that is not in the inbox is refused Missing, before anything is written', async () => {
    const before = runsNow();
    await assert.rejects(
      stage.main(['start', 'again', '--workflows', twoSteps(), '--repo', repo, '--no-worktree', '--card', 'lists-lbpq']),
      refusedAs('Missing'),
    );
    assert.deepEqual(runsNow(), before, 'no run is written');
  });
  s.test("a card named twice, no card's name, and an --input named cards beside a card are each refused Invalid", async () => {
    const before = runsNow();
    const given = path.join(fs.mkdtempSync(path.join(ROOT, 'given-')), 'cards');
    fs.writeFileSync(given, 'a file named cards\n');
    for (const flags of [
      ['--card', 'rows-qeyh', '--card', 'rows-qeyh'],
      ['--card', 'rows/qeyh'],
      ['--card', 'rows-qeyh', '--input', given],
    ]) {
      await assert.rejects(
        stage.main(['start', 'again', '--workflows', twoSteps(), '--repo', repo, '--no-worktree', ...flags]),
        refusedAs('Invalid'),
        flags.join(' '),
      );
    }
    assert.deepEqual(runsNow(), before, 'no run is written');
  });
});
