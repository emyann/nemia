/**
 * An upgrade refused at its preview, from the refusal to the plan, on a throwaway store served by the api (`served.ts`): add-ons that must
 * move too, an add-on no move settles, and a setting the version requires. What the refusal prints is what is typed next: each line is run
 * as it is printed, keeps the rest of what was typed, and previews; nothing is written until the plan is filed.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Factory } from 'objects';
import { reconciledOnceAt } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { servedStore, write } from './served.ts';

const store = await servedStore('nemia-refused-upgrade-', () => {});
afterAll(store.stop);

const own = scratch('nemia-refused-upgrade-own-');
const head = (kind: string, name: string) =>
  `apiVersion: nemia.dev/v1alpha1\nkind: ${kind}\nmetadata:\n  name: ${name}\n  description: A test.\n`;
const workflow = (at: string, step: string) => {
  write(path.join(at, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  write(path.join(at, `${step}.md`), '---\nkind: wait\nwaitsFor: [labelled]\n---\n');
};

/** The template `mill` of the factory `name` at `version`, declaring `settings` where given. */
const mill = (name: string, version: string, settings = '') => {
  const at = path.join(own, name, 'mill');
  write(path.join(at, 'nemia.yaml'), `${head('FactoryTemplate', 'mill')}spec:\n  version: ${version}\n  hires: {}\n${settings}`);
  workflow(path.join(at, 'workflows', 'press'), 'draft');
  return at;
};

/** The add-on `proof` of the factory `name` at `version`: a step after `mill`'s first. */
const proof = (name: string, version: string) => {
  const at = path.join(own, name, 'proof');
  write(
    path.join(at, 'nemia.yaml'),
    `${head('AddOn', 'proof')}spec:\n  version: ${version}\n  needs: { template: { name: mill } }\n  insert:\n    - { workflow: [press], node: proof, after: draft }\n`,
  );
  write(path.join(at, 'steps', 'proof.md'), '---\nkind: wait\nwaitsFor: [read]\n---\n');
  return at;
};

/** The settings a version may declare: one with a default, and one it requires. */
const TONE = '  settings:\n    tone: { type: string, description: How it writes., default: plain }\n';
const REGION = `${TONE}    region: { type: string, description: Where it runs. }\n`;

/** What `argv` printed, its exit 0. */
const nemia = async (argv: readonly string[]) => {
  const said = await store.nemia(argv);
  assert.equal(said.code, 0, `${argv.join(' ')}: ${said.out}${said.err}`);
  return said.out;
};

/** The command lines the refusal of `argv` prints, in order. */
const refused = async (argv: readonly string[]) => {
  const { code, err } = await store.nemia(argv);
  assert.equal(code, 2, err);
  return err.split('\n').flatMap((line) => (/^ {4}nemia /.test(line) ? [line.trim()] : []));
};

/** A printed line as the words a shell hands `nemia`, what it asks between angle brackets replaced by `given`. */
const words = (line = '', given = '') =>
  [...line.replace(/<[^>]*>/g, given).matchAll(/'([^']*)'|(\S+)/g)].map(([, quoted, bare]) => quoted ?? bare ?? '').slice(1);

/** The factory `name` as its record holds it. */
const specOf = async (name: string) => (JSON.parse(await nemia(['get', `factories/${name}`, '-o', 'json'])) as Factory).spec;

/** Files the upgrade `argv` previews, by the plan its preview printed. */
const filed = async (argv: readonly string[]) => {
  const plan = /--plan (sha256:\w+)/.exec(await nemia(argv))?.[1] ?? '';
  await nemia([...argv.filter((word) => word !== '--dry-run'), '--plan', plan]);
  await reconciledOnceAt(store.root);
};

/** The factory `name`, made from `mill` 0.1.0 and holding `proof` 1.0.0, with the folders of both. */
const holding = async (name: string) => {
  const template = mill(name, '0.1.0', TONE);
  const addOn = proof(name, '1.0.0');
  await nemia(['factory', 'add', name, '--template', template]);
  await reconciledOnceAt(store.root);
  await filed(['factory', 'upgrade', name, '--add-on', addOn, '--dry-run']);
  return { template, addOn };
};

test('an add-on that must move too: the one line printed keeps the version, the setting and the rename, and gives the plan that files them', async () => {
  const { addOn } = await holding('behind');
  mill('behind', '0.2.0', TONE);
  proof('behind', '1.1.0');
  const shelf = scratch('nemia-refused-upgrade-shelf-');
  workflow(path.join(shelf, 'kit', 'workflows', 'notes'), 'write');
  write(path.join(shelf, 'kit', 'add-ons', 'bare', 'nemia.yaml'), `${head('AddOn', 'bare')}spec:\n  version: 1.0.0\n`);
  const git = (...argv: string[]) => execFileSync('git', ['-c', 'user.email=t@local', '-c', 'user.name=t', ...argv], { cwd: shelf });
  git('init', '-q', '-b', 'main');
  git('add', '.');
  git('commit', '-q', '-m', 'the shelf');
  await nemia(['catalogs', 'add', shelf, '--name', 'shelf']);

  const before = await specOf('behind');
  const block = 'workflow/notes@shelf';
  const asked = ['--to', '0.2.0', '--block', block, '--rename', `${block}=weekly`, '--set', 'tone=dry'];
  const lines = await refused(['factory', 'upgrade', 'behind', ...asked, '--dry-run']);
  assert.equal(lines.length, 1, lines.join('\n'));
  const again = words(lines[0]);
  for (const word of [...asked, addOn]) assert.ok(again.includes(word), lines[0]);
  const plan = await nemia(again);
  for (const said of ['proof', '1.1.0', 'weekly']) assert.ok(plan.includes(said), plan);
  assert.deepEqual(await specOf('behind'), before, 'a preview writes nothing');

  await filed(again);
  const held = (await specOf('behind')).template;
  assert.deepEqual([held?.version, held?.addOns?.find((one) => one.name === 'proof')?.version], ['0.2.0', '1.1.0']);
});

test('an add-on that is gone: the line printed goes without it, the version kept', async () => {
  const { addOn } = await holding('stuck');
  mill('stuck', '0.2.0', TONE);
  fs.rmSync(addOn, { recursive: true });
  const before = await specOf('stuck');
  const lines = await refused(['factory', 'upgrade', 'stuck', '--to', '0.2.0', '--dry-run']);
  assert.equal(lines.length, 1, lines.join('\n'));
  await nemia(words(lines[0]));
  assert.deepEqual(await specOf('stuck'), before, 'a preview writes nothing');
  await filed(words(lines[0]));
  const held = (await specOf('stuck')).template;
  assert.deepEqual([held?.version, held?.addOns ?? []], ['0.2.0', []]);
});

test('a setting the version requires: the line printed asks its value alone, and what was set is kept', async () => {
  const template = mill('unset', '0.1.0', TONE);
  await nemia(['factory', 'add', 'unset', '--template', template]);
  await reconciledOnceAt(store.root);
  mill('unset', '0.2.0', REGION);
  const lines = await refused(['factory', 'upgrade', 'unset', '--to', '0.2.0', '--set', 'tone=dry', '--dry-run']);
  assert.equal(lines.length, 1, lines.join('\n'));
  const again = words(lines[0], 'eu');
  for (const word of ['tone=dry', 'region=eu']) assert.ok(again.includes(word), lines[0]);
  await filed(again);
  assert.deepEqual((await specOf('unset')).template?.version, '0.2.0');
});
