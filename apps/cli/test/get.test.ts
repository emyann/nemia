/**
 * `nemia get` against a served store (`served.ts`): a resource's objects listed as the api's table of their kind, `-l` taking those its
 * selector takes, one read by its name, `-o yaml` read back by `nemia apply` as unchanged, and a word that names no resource refused
 * exit 2 naming `nemia explain`. The client's own verb: its help is its own, and `--local` is refused by the route, naming the command
 * without it.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { Schema } from 'effect';
import { Status } from 'objects';
import { scratch } from 'test-kit/scratch';
import { servedStore, write } from './served.ts';

const store = await servedStore('nemia-cli-get-', (root) => {
  write(path.join(root, 'inbox', 'cache-the-views.md'), '---\nworkflow: dev\nlabels:\n  team: core\n---\nCache the views.\n');
  write(path.join(root, 'inbox', 'tidy-the-docs.md'), '---\nlabels:\n  team: docs\n---\nTidy the docs.\n');
  write(path.join(root, 'inbox', 'paint-the-harbour.md'), '---\nfactory: harbour\n---\nPaint the harbour.\n');
  write(path.join(root, 'inbox', 'sweep-the-quay.md'), '---\nfactory: harbour\n---\nSweep the quay.\n');
  write(path.join(root, 'workflows', 'agents', 'archivist.md'), '---\ndescription: Files it away.\n---\nFile it away.\n');
  write(path.join(root, 'workflows', 'errand', 'WORKFLOW.md'), '---\ndescription: Runs an errand.\n---\n');
  write(path.join(root, 'workflows', 'errand', 'go.md'), '---\nkind: step\nplace: git\n---\nGo.\n');
});
afterAll(() => store.stop());

test("`nemia get cards` lists every card of the default namespace as the api's table of cards: its columns, a row each", async () => {
  const listed = await store.nemia(['get', 'cards']);
  assert.equal(listed.code, 0, listed.err);
  assert.match(listed.out, /^NAME +TITLE +WORKFLOW +.*STATE/m);
  assert.match(listed.out, /^cache-the-views +Cache the views\. +dev /m);
  assert.match(listed.out, /^tidy-the-docs +Tidy the docs\. /m);
});

test("`nemia get templates` prints the api's table of templates; an empty list of schedules says so on stderr", async () => {
  const templates = await store.nemia(['get', 'templates']);
  assert.equal(templates.code, 0, templates.err);
  assert.match(templates.out, /^NAME +VERSION +DESCRIPTION/m);
  assert.match(templates.out, /^sdlc +\d/m);
  const schedules = await store.nemia(['get', 'schedules']);
  assert.equal(schedules.code, 0, schedules.err);
  assert.equal(schedules.out, '');
  assert.match(schedules.err, /^No schedules found/);
});

test("`nemia get places` prints the api's table of places, the git place Nemia comes with, and one by its name", async () => {
  const places = await store.nemia(['get', 'places']);
  assert.equal(places.code, 0, places.err);
  assert.match(places.out, /^NAME +ORIGIN +DESCRIPTION +FACTORIES/m);
  assert.match(places.out, /^git +builtin /m);
  const one = await store.nemia(['get', 'place', 'git', '-o', 'name']);
  assert.equal(one.code, 0, one.err);
  assert.equal(one.out, 'places/git\n');
});

test('`-l team=core` lists the cards its selector takes, and no other; `-A` adds their namespace', async () => {
  const core = await store.nemia(['get', 'cards', '-l', 'team=core', '-A']);
  assert.equal(core.code, 0, core.err);
  assert.match(core.out, /^NAMESPACE +NAME +TITLE /m);
  assert.match(core.out, /^default +cache-the-views /m);
  assert.doesNotMatch(core.out, /tidy-the-docs/);
  const none = await store.nemia(['get', 'cards', '-l', 'team=nope']);
  assert.equal(none.code, 0, 'an empty list is no failure');
  assert.match(
    none.out,
    /no card of the inbox matches -l team=nope — see them all with nemia get cards --show-labels/,
    'get-cards.ts: inboxSaid names what none matches',
  );
});

test('a page of one factory names its namespace in the line that asks the next page, so the token meets the list it came from', async () => {
  const page = await store.nemia(['get', 'cards', '-n', 'harbour', '--limit', '1']);
  assert.equal(page.code, 0, page.err);
  assert.match(page.out, /nemia get cards -n harbour --limit 1 --continue \S+/, 'get-cards.ts cardsPrinted: words carry -n');
});

test('`nemia get card <name> -n default -o yaml` is read back by `nemia apply -f -` as unchanged', async () => {
  const read = await store.nemia(['get', 'card', 'cache-the-views', '-n', 'default', '-o', 'yaml']);
  assert.equal(read.code, 0, read.err);
  assert.match(read.out, /^kind: Card$/m);
  const applied = await store.nemia(['apply', '-f', '-'], read.out);
  assert.equal(applied.code, 0, applied.err);
  assert.equal(applied.out, 'cards/cache-the-views unchanged\n');
  const named = await store.nemia(['get', 'cards/cache-the-views', '-n', 'default', '-o', 'name']);
  assert.equal(named.out, 'cards/cache-the-views\n');
});

test('`nemia get card <name>` with no -n finds the card in its factory, by its store-wide name (`GET /api/cards/:name`)', async () => {
  const read = await store.nemia(['get', 'card', 'paint-the-harbour', '-o', 'json']);
  assert.equal(read.code, 0, read.err);
  const card: unknown = JSON.parse(read.out);
  assert.ok(typeof card === 'object' && card !== null && 'metadata' in card);
  assert.deepEqual(
    card.metadata && typeof card.metadata === 'object' && 'namespace' in card.metadata ? card.metadata.namespace : null,
    'harbour',
  );
  const inDefault = await store.nemia(['get', 'card', 'paint-the-harbour', '-n', 'default', '-o', 'json']);
  assert.notEqual(inDefault.code, 0, 'the card is in harbour, not default: only the store-wide read finds it');
});

test('REFUSED: `nemia get nope` exits 2 naming `nemia explain` and the resources there are', async () => {
  const refused = await store.nemia(['get', 'nope']);
  assert.equal(refused.code, 2, refused.err);
  assert.match(refused.err, /nemia explain/);
  assert.match(refused.err, /\bcards\b/);
  assert.equal(refused.out, '');
});

/** The factory `dock`, filed on a repository of its own with the library's workflow `errand` attached: what only the library list names. */
let dock: Promise<void> | undefined;
const filedDock = () => (dock ??= fileDock());
async function fileDock() {
  const repo = scratch('nemia-cli-get-dock-');
  execFileSync('git', ['init', '-q'], { cwd: repo });
  const added = await store.nemia(['factory', 'add', 'dock', '--volume', `${repo}:rw`, '--no-trust']);
  assert.equal(added.code, 0, added.err);
  const served = await store.nemia(['get', 'factories', 'dock', '-o', 'yaml']);
  assert.equal(served.code, 0, served.err);
  const read = parse(served.out);
  read.spec.workflows = ['errand'];
  const file = path.join(repo, 'dock.yaml');
  write(file, stringify(read));
  const applied = await store.nemia(['apply', '-f', file]);
  assert.equal(applied.code, 0, applied.err);
}

test("`-A` reads the store's library of a definition kind: a list with no NAMESPACE column and a Factories column naming the factories that use each, and one item whole", async () => {
  await filedDock();
  const listed = await store.nemia(['get', 'workflows', '-A']);
  assert.equal(listed.code, 0, listed.err);
  assert.match(listed.out, /^NAME +ORIGIN +STEPS +DESCRIPTION +NOTE +FACTORIES/m);
  assert.match(listed.out, /^errand +user +1 +Runs an errand\. +dock$/m, 'the library list names the factory that attaches it');
  const item = await store.nemia(['get', 'agents', 'archivist', '-A', '-o', 'yaml']);
  assert.equal(item.code, 0, item.err);
  assert.match(item.out, /name: archivist/);
});

test('with neither -n nor -A a definition kind is read in default as before, and `get factories` lists the default factory first', async () => {
  await filedDock();
  const workflows = await store.nemia(['get', 'workflows']);
  assert.equal(workflows.code, 0, workflows.err);
  assert.match(
    workflows.out,
    /^errand +user +1 +Runs an errand\.\s*$/m,
    'default holds the library, with no factory named: a namespace list, not the library route',
  );
  const factories = await store.nemia(['get', 'factories']);
  assert.equal(factories.code, 0, factories.err);
  assert.match(factories.out.split('\n')[1] ?? '', /^default /);
});

test('REFUSED: an option of a verb on objects typed twice, given another option for its value, or undeclared exits 2, asking nothing', async () => {
  for (const argv of [
    ['get', 'runs', '-n', 'f', '-n', 'g'],
    ['get', 'runs', '-n', '-A'],
    ['get', 'runs', '--planted'],
    ['delete', 'runs/r-1', '-n', '-n'],
    ['label', 'runs/r-1', 'team=core', '--planted'],
    ['copy', 'agents/a', '--file', 'a.md', '--file', 'b.md'],
    ['edit', 'factories/f', '-n', '-x'],
  ]) {
    const refused = await store.nemia(argv);
    assert.equal(refused.code, 2, `${argv.join(' ')}: ${refused.err}`);
    assert.equal(refused.out, '', argv.join(' '));
  }
});

test('REFUSED: `-A` of a kind the api lists one namespace at a time exits 2 naming -n', async () => {
  const refused = await store.nemia(['get', 'volumes', '-A']);
  assert.equal(refused.code, 2, refused.err);
  assert.match(refused.err, /-n <namespace>/);
});

test('`--field-selector` is sent on the list of runs, where the api reads it, and refused on any other kind', async () => {
  const kept = await store.nemia(['get', 'runs', '-A', '--field-selector', 'status.state!=finished']);
  assert.equal(kept.code, 0, kept.err);
  const wrong = await store.nemia(['get', 'runs', '-A', '--field-selector', 'status.nope=1']);
  assert.notEqual(wrong.code, 0, 'the api refuses a term it does not read, so it was sent');
  const refused = await store.nemia(['get', 'cards', '--field-selector', 'status.state!=finished']);
  assert.equal(refused.code, 2, refused.err);
  assert.match(refused.err, /runs/);
});

test('`nemia get --help` is its own; `nemia get cards --local` is refused exit 2 by the route, naming the command without it', async () => {
  const help = await store.nemia(['get', '--help']);
  assert.equal(help.code, 0, help.err);
  assert.match(help.out, /^nemia get <resource>/);
  const local = await store.nemia(['get', 'cards', '--local']);
  assert.equal(local.code, 2, local.err);
  assert.match(local.err, /`nemia get cards`/);
});

test('REFUSED: an object the api does not have, with -o json or -o yaml, is its Status on stderr, exit 2, and nothing on stdout; as words without them', async () => {
  const words = await store.nemia(['get', 'runs', 'nope-nothing']);
  assert.equal(words.code, 2, words.err);
  assert.match(words.err, /\(NotFound\)/, 'the reason is said beside the words');
  const json = await store.nemia(['get', 'runs', 'nope-nothing', '-o', 'json']);
  assert.equal(json.code, 2, json.err);
  assert.equal(json.out, '', 'stdout holds objects alone');
  const status = Schema.decodeUnknownSync(Schema.fromJsonString(Status))(json.err.trim());
  assert.equal(status.reason, 'NotFound');
  const yaml = await store.nemia(['get', 'runs', 'nope-nothing', '-o', 'yaml']);
  assert.equal(yaml.code, 2, yaml.err);
  assert.equal(Schema.decodeUnknownSync(Status)(parse(yaml.err)).reason, 'NotFound');
});
