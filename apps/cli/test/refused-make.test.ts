/**
 * A factory refused at its making from a catalog's template, and one refused at its takeover, from the refusal to the factory, on a
 * throwaway store served by the api (`served.ts`). What the refusal prints is what is typed next: each line is run as it is printed and
 * keeps the rest of what was typed.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { Factory } from 'objects';
import { scratch } from 'test-kit/scratch';
import { servedStore, write } from './served.ts';

const store = await servedStore('nemia-refused-make-', () => {});
afterAll(store.stop);

/** The template `mill` under `shelf`, which asks a region and has one workflow, `press`. */
const mill = (shelf: string) => {
  const at = path.join(shelf, 'kit', 'templates', 'mill');
  write(
    path.join(at, 'nemia.yaml'),
    'apiVersion: nemia.dev/v1alpha1\nkind: FactoryTemplate\nmetadata:\n  name: mill\n  description: A test.\nspec:\n  version: 0.1.0\n  hires: {}\n  settings:\n    region: { type: string, description: Where it runs. }\n',
  );
  write(path.join(at, 'workflows', 'press', 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  write(path.join(at, 'workflows', 'press', 'draft.md'), '---\nkind: wait\nwaitsFor: [labelled]\n---\n');
  return at;
};

/** What `argv` printed, its exit 0. */
const nemia = async (argv: readonly string[]) => {
  const said = await store.nemia(argv);
  assert.equal(said.code, 0, `${argv.join(' ')}: ${said.out}${said.err}`);
  return said.out;
};

/** The command lines the refusal of `argv` prints, in order, each as the words a shell hands `nemia`, what it asks replaced by `given`. */
const refused = async (argv: readonly string[], given = '') => {
  const { code, err } = await store.nemia(argv);
  assert.notEqual(code, 0, err);
  return err
    .split('\n')
    .filter((line) => /^ {4}nemia /.test(line))
    .map((line) =>
      [...line.replace(/<[^<>]*>/g, given).matchAll(/'([^']*)'|(\S+)/g)].map(([, quoted, bare]) => quoted ?? bare ?? '').slice(1),
    );
};

/** The one line of `lines`. */
const only = (lines: readonly (readonly string[])[]) => {
  assert.equal(lines.length, 1, JSON.stringify(lines));
  return lines[0] ?? [];
};

/** The digest of the plan `argv` previews. */
const planned = async (argv: readonly string[]) => /--plan (sha256:\w+)/.exec(await nemia(argv))?.[1] ?? '';

/** The factory `name` as its record holds it. */
const specOf = async (name: string) => (JSON.parse(await nemia(['get', `factories/${name}`, '-o', 'json'])) as Factory).spec;

test("a make from a catalog's template: the line printed asks the setting, the next previews it, and its plan makes the factory", async () => {
  const shelf = scratch('nemia-refused-make-shelf-');
  mill(shelf);
  const git = (...argv: string[]) => execFileSync('git', ['-c', 'user.email=t@local', '-c', 'user.name=t', ...argv], { cwd: shelf });
  git('init', '-q', '-b', 'main');
  git('add', '.');
  git('commit', '-q', '-m', 'the shelf');
  await nemia(['catalogs', 'add', shelf, '--name', 'shelf']);

  const set = only(await refused(['factory', 'add', 'made', '--template', 'mill@shelf', '--no-trust'], 'eu'));
  const preview = only(await refused(set));
  for (const word of ['mill@shelf', '--no-trust', 'region=eu', '--dry-run']) assert.ok(preview.includes(word), preview.join(' '));
  const plan = await planned(preview);
  assert.equal(await planned(only(await refused([...set, '--plan', 'sha256:0']))), plan, 'a stale plan is previewed again');
  await nemia([...set, '--plan', plan]);
  assert.equal((await specOf('made')).template?.source, 'mill@shelf');
});

test('a takeover: the lines printed name the template, then preview it, and once taken over preview its upgrade', async () => {
  const at = mill(scratch('nemia-refused-make-own-'));
  await nemia(['factory', 'add', 'hand']);
  const named = only(await refused(['factory', 'adopt', 'hand', '--set', 'region=eu', '--dry-run'], at));
  for (const word of [at, 'region=eu']) assert.ok(named.includes(word), named.join(' '));
  const first = await planned(named);
  const asked = named.filter((word) => word !== '--dry-run');
  assert.deepEqual([...only(await refused(asked))].sort(), [...named].sort(), 'with no plan, the preview');
  await nemia([...asked, '--plan', first]);
  assert.equal((await specOf('hand')).template?.source, at);

  const upgrade = only(await refused(['factory', 'adopt', 'hand', '--template', at, '--dry-run'], '0.1.0'));
  assert.deepEqual(upgrade.slice(0, 3), ['factory', 'upgrade', 'hand']);
});
