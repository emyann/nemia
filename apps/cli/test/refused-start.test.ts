/**
 * A start refused for something missing, from the refusal to the run it starts, on a throwaway store served by the api (`served.ts`): a
 * card that names no workflow, started with a file attached, and a run in a factory whose rules do not read. What the refusal prints is
 * what is typed next, a choice made: the lines are run as they are printed, in their order.
 */
import { plantFactory } from 'agent-orchestrator/testing';
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Run } from 'objects';
import { scratch } from 'test-kit/scratch';
import { servedStore, write } from './served.ts';

const REPO = scratch('nemia-refused-repo-');
execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: REPO });
execFileSync('git', ['-c', 'user.email=t@local', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: REPO });

/** A factory made from a template, offering two workflows of one wait each, with `rules` where given. */
const factory = (root: string, name: string, rules?: string) => {
  const tree = path.join(root, 'factories', name, 'tree');
  plantFactory(
    root,
    name,
    JSON.stringify({ volumes: [{ path: REPO, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
  );
  write(
    path.join(tree, 'factory.json'),
    JSON.stringify({ workflows: ['ship', 'waits'], hires: {}, labelValues: { work: ['feature', 'fix'] } }),
  );
  for (const workflow of ['ship', 'waits']) {
    write(path.join(tree, 'workflows', workflow, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(tree, 'workflows', workflow, 'ready.md'), '---\nkind: wait\nwaitsFor: [labelled]\n---\n');
  }
  if (rules !== undefined) write(path.join(tree, 'RULES.md'), rules);
};

const store = await servedStore(
  'nemia-refused-',
  (root) => {
    factory(root, 'acme');
    factory(root, 'torn', '---\nname: rules\n---\nBe kind.\n');
  },
  { HKB_REPO: REPO },
);
afterAll(store.stop);

/** What `argv` printed, its exit 0. */
const nemia = async (argv: readonly string[]) => {
  const said = await store.nemia(argv);
  assert.equal(said.code, 0, `${argv.join(' ')}: ${said.out}${said.err}`);
  return said.out;
};

/** The command lines a refusal of `argv` prints, in order, and all it printed. */
const refused = async (argv: readonly string[]) => {
  const { code, err } = await store.nemia(argv);
  assert.equal(code, 2, err);
  return { err, lines: err.split('\n').flatMap((line) => (/^ {4}nemia /.test(line) ? [line.trim()] : [])) };
};

/** A printed line as the words a shell hands `nemia`, a placeholder that holds `choice` replaced by it. */
const words = (line: string, choice = '') =>
  [...line.replace(/'<([^']*)>'/g, (all, held: string) => (held.split('|').includes(choice) ? choice : all)).matchAll(/'([^']*)'|(\S+)/g)]
    .map(([, quoted, bare]) => quoted ?? bare ?? '')
    .slice(1);

/** The run `nemia start` printed. */
const startedIn = async (out: string) => {
  const id = /^(\S+)\s/.exec(out)?.[1] ?? '';
  return JSON.parse(await nemia(['get', `runs/${id}`, '-o', 'json'])) as Run;
};

test('a card with no workflow, started with a file, prints the start again with the workflows to pick from, and that line starts it with the file', async () => {
  const filed = await nemia(['inbox', 'add', 'Ship the page', '--factory', 'acme']);
  const card = /ship-the-page-[a-z0-9]+/.exec(filed)?.[0] ?? '';
  const file = path.join(REPO, 'notes.txt');
  write(file, 'What to ship.\n');

  const { err, lines } = await refused(['start', card, '--input', file]);
  const line = lines[0] ?? '';
  for (const said of [card, file, 'ship|waits']) assert.ok(line.includes(said), err);

  const run = await startedIn(await nemia(words(line, 'waits')));
  assert.equal(path.basename(run.spec.workflowDir), 'waits');
  const handed = path.join(store.root, 'runs', run.metadata.name, 'inputs', 'notes.txt');
  assert.equal(fs.readFileSync(handed, 'utf8'), 'What to ship.\n', 'the file is handed to the run');
});

test('a factory whose rules do not read prints two commands, which run in order start the run', async () => {
  const typed = ['start', 'Ship it', '--workflows', 'waits', '--factory', 'torn'];
  const { err, lines } = await refused(typed);
  assert.equal(lines.length, 2, err);
  const [clear = '', again = ''] = lines;
  assert.deepEqual(words(again), typed, 'the start is said as it was typed');
  await nemia(words(clear));
  assert.equal(path.basename((await startedIn(await nemia(words(again)))).spec.workflowDir), 'waits');
});

test('a label its factory does not take is said again as it was typed, a value to pick in its place', async () => {
  const run = await startedIn(await nemia(['start', 'Label it', '--workflows', 'waits', '--factory', 'acme']));
  const object = `runs/${run.metadata.name}`;
  const { lines } = await refused(['label', object, 'team=core', 'work=other']);
  await nemia(words(lines[0] ?? '', 'work=fix'));
  const { labels } = (JSON.parse(await nemia(['get', object, '-o', 'json'])) as Run).metadata;
  assert.deepEqual([labels?.team, labels?.work], ['core', 'fix']);
});
