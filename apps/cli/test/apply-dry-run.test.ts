/**
 * `nemia apply -f <file> --dry-run` against a served store (`served.ts`): each write is sent as a dry run, so a good file prints what it
 * would make and writes nothing, and a broken one is refused as its real write is, with the store as it was. What the api answers for each
 * kind is the api parts' own tests'; this holds the client's wiring of the query and its printing.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { servedStore } from './served.ts';

const store = await servedStore('nemia-cli-apply-dry-', () => {});
afterAll(() => store.stop());

/** A Workflow of one step working in folders, whose step's note is `body`. */
const workflow = (body: string) =>
  `apiVersion: nemia/v1\nkind: Workflow\nmetadata:\n  name: tidy\nspec:\n  description: Tidy it.\n  nodes:\n    - name: build\n      keys:\n        kind: step\n        place: folder\n      body: ${body}\n`;

/** An Agent of the library, whose instructions are `instructions`. */
const agent = (instructions: string) =>
  `apiVersion: nemia/v1\nkind: Agent\nmetadata:\n  name: scribe\nspec:\n  description: Writes.\n  instructions: ${instructions}\n`;

/** The file `name` holding `text`, in the store's home. */
const filed = (name: string, text: string) => {
  const file = path.join(store.home, name);
  fs.writeFileSync(file, text);
  return file;
};

test('a dry run of an edit prints configured, and the object is as it was; an unchanged one prints unchanged', async () => {
  const file = filed('tidy.yaml', workflow('Build it.'));
  assert.equal((await store.nemia(['apply', '-f', file])).out, 'workflows/tidy created\n');
  const unchanged = await store.nemia(['apply', '-f', file, '--dry-run']);
  assert.equal(unchanged.out, 'workflows/tidy unchanged (dry run)\n');
  const edited = filed('tidy-edit.yaml', workflow('Build it twice.'));
  const dry = await store.nemia(['apply', '-f', edited, '--dry-run']);
  assert.equal(dry.code, 0, dry.err);
  assert.equal(dry.out, 'workflows/tidy configured (dry run)\n');
  assert.equal((await store.nemia(['apply', '-f', file, '--dry-run'])).out, 'workflows/tidy unchanged (dry run)\n');
});

test('a dry run of a library Agent prints what it would make, and makes none', async () => {
  const dry = await store.nemia(['apply', '-f', filed('scribe.yaml', agent('Write.')), '--dry-run']);
  assert.equal(dry.code, 0, dry.err);
  assert.equal(dry.out, 'agents/scribe created (dry run)\n');
  assert.notEqual((await store.nemia(['get', 'agents', 'scribe'])).code, 0, 'nothing was made');
});

test("REFUSED: a broken file's dry run answers the exit code of the real write, and the store is as it was", async () => {
  const broken = filed('broken.yaml', workflow('Build it.').replace('kind: step', 'kind: nonsense'));
  const dry = await store.nemia(['apply', '-f', broken, '--dry-run']);
  assert.notEqual(dry.code, 0);
  assert.ok(!dry.out.includes('(dry run)'), 'a refusal is no success');
  const real = await store.nemia(['apply', '-f', broken]);
  assert.equal(dry.code, real.code, 'the dry run is refused as the write is');
});
