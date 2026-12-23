/**
 * The definition index (`indexSweep`): a definition file written once is one record, a sweep that sees nothing new writes nothing, an
 * edit is one write, a removed file a tombstone; and a read or a write of a definition numbers it with no write
 * (`definitionRevisionNow`): a definition no sweep has numbered is the next revision.
 */
import { test } from 'vitest';
import { scratch } from 'test-kit/scratch';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { addFactoryAt, attachWorkflowAt } from '../../testing.ts';
import { definitionJudged, definitionKey, definitionRevisionNow, indexSweep } from './definition-index.store.ts';
import { tableKeyOf } from '../keyspace/keyspace.store.ts';
import { REPO_SCOPE } from '../list-watch/index.ts';
import { REPOSITORY_HOLDER } from '../skills/read.store.ts';

/** A store of its own, with the library's skill `tidy` in it, swept. */
const swept = async () => {
  const s = stored();
  const dir = path.join(s.home, 'workflows', 'skills', 'tidy');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), '---\nname: tidy\ndescription: Tidies a folder.\n---\nTidy it.\n');
  await s.run(indexSweep());
  const keyspace = () => s.run(keyspaceAt(keyspaceFile(s.home)));
  return { ...s, keyspace };
};

/** A store of its own, the library's agents folder in it with the agent `coder`, and what it holds in the index. */
const stored = () => {
  const home = scratch('nemia-index-');
  const agents = path.join(home, 'workflows', 'agents');
  fs.mkdirSync(agents, { recursive: true });
  const file = path.join(agents, 'coder.md');
  fs.writeFileSync(file, '---\nrole: coder\ndescription: Writes code.\n---\nWrite it.\n');
  const run = <A, E>(effect: Effect.Effect<A, E, StoreRoot>) => Effect.runPromise(effect.pipe(Effect.provide(StoreRoot.layer(home))));
  const head = () => run(Effect.flatMap(keyspaceAt(keyspaceFile(home)), (k) => k.head));
  const held = () =>
    run(
      Effect.flatMap(keyspaceAt(keyspaceFile(home)), (k) =>
        k.docGet(tableKeyOf('definitions', '', definitionKey('_library', 'agent', 'coder'))),
      ),
    );
  return { home, file, run, head, held };
};

test('a definition file gives one record, a second sweep writes nothing, an edit gives one write, a removal a tombstone', async () => {
  const s = stored();
  await s.run(indexSweep());
  const first = await s.held();
  assert.ok(first !== undefined, 'the agent is indexed');
  assert.equal(JSON.parse(first.value).path, s.file);
  const head = await s.head();
  await s.run(indexSweep());
  assert.equal(await s.head(), head, 'a sweep that sees nothing new writes nothing');
  fs.appendFileSync(s.file, 'More.\n');
  await s.run(indexSweep());
  const edited = await s.held();
  assert.equal(edited?.revision, head + 1, 'an edit is one write');
  fs.rmSync(s.file);
  await s.run(indexSweep());
  assert.equal(await s.held(), undefined, 'a removed file is no record');
});

test('a definition no sweep has numbered reads as the next revision, and a read writes nothing', async () => {
  const s = stored();
  const head = await s.head();
  const read = await s.run(definitionRevisionNow('Agent', undefined, 'coder'));
  assert.equal(read, head + 1, 'a definition nobody has numbered is one past the head');
  assert.equal(await s.run(definitionRevisionNow('Agent', undefined, 'coder')), read, 'the same files, the same revision');
  assert.equal(await s.head(), head, 'a read writes no record');
  assert.equal(await s.held(), undefined, 'and numbers nothing');
});

test("a sweep gives the definition its record's revision, which a hand edit since the sweep moves with no write", async () => {
  const s = stored();
  await s.run(indexSweep());
  const record = await s.held();
  assert.ok(record !== undefined);
  const head = await s.head();
  assert.equal(await s.run(definitionRevisionNow('Agent', undefined, 'coder')), record.revision, "the record's revision once numbered");
  fs.appendFileSync(s.file, 'Edited by hand.\n');
  assert.equal(await s.run(definitionRevisionNow('Agent', undefined, 'coder')), head + 1, 'a hand edit reads as the next revision');
  assert.equal(await s.head(), head, 'and writes nothing');
  await s.run(indexSweep());
  assert.equal((await s.held())?.revision, await s.run(definitionRevisionNow('Agent', undefined, 'coder')), 'a sweep numbers it again');
});

test('a writer that names the revision it read is refused Conflict where a hand edit moved it, with the index untouched', async () => {
  const s = stored();
  await s.run(indexSweep());
  const read = String(await s.run(definitionRevisionNow('Agent', undefined, 'coder')));
  await s.run(definitionJudged('Agent', undefined, 'coder', read, 'write'));
  fs.appendFileSync(s.file, 'Edited by hand.\n');
  await s.run(indexSweep());
  const refused = await Effect.runPromise(
    Effect.flip(definitionJudged('Agent', undefined, 'coder', read, 'write')).pipe(Effect.provide(StoreRoot.layer(s.home))),
  );
  assert.equal(refused._tag, 'Conflict');
});

test('a skill a step names with its folder is numbered by that name once its workflow is attached, an edit of it moves it, and one written after the sweep is found', async () => {
  const s = stored();
  const repo = scratch('nemia-index-repo-');
  const put = (at: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(repo, at)), { recursive: true });
    fs.writeFileSync(path.join(repo, at), text);
  };
  const skillAt = (name: string) => `apps/site/${REPOSITORY_HOLDER}/skills/${name}/SKILL.md`;
  put('workflows/dev/draft.md', '---\nkind: step\nplace: git\nskills: [apps/site:set-type, apps/site:late]\n---\nDraft it.\n');
  for (const name of ['set-type', 'trim', 'unnamed']) put(skillAt(name), `---\nname: ${name}\ndescription: Does it.\n---\nDo it.\n`);
  put('workflows/agents/binder.md', '---\nharness: claude\nskills: apps/site:trim\n---\nFills no step.\n');
  addFactoryAt(s.home, { name: 'nested', volumes: [`${repo}:rw`] });
  const held = (name: string) =>
    s.run(
      Effect.flatMap(keyspaceAt(keyspaceFile(s.home)), (k) =>
        k.docGet(tableKeyOf('definitions', '', definitionKey(`${REPO_SCOPE}nested`, 'skill', name))),
      ),
    );
  await s.run(indexSweep());
  assert.ok((await held('apps/site:trim')) !== undefined, 'one an agent names is indexed, though the agent fills no step');
  assert.equal(await held('apps/site:set-type'), undefined, 'no attached workflow names it yet');
  attachWorkflowAt(s.home, { factory: 'nested', workflow: 'dev' });
  await s.run(indexSweep());
  const first = await held('apps/site:set-type');
  assert.ok(first !== undefined, 'the skill the step names is indexed');
  assert.equal(await held('apps/site:unnamed'), undefined, 'one nothing names is not');
  assert.equal(await held('apps/site:late'), undefined, 'nor one its folder does not hold');
  fs.appendFileSync(path.join(repo, skillAt('set-type')), 'More.\n');
  put(skillAt('late'), '---\nname: late\ndescription: Came late.\n---\nDo it.\n');
  await s.run(indexSweep());
  assert.ok(((await held('apps/site:set-type'))?.revision ?? 0) > first.revision, 'an edit moves its revision');
  assert.ok((await held('apps/site:late')) !== undefined, 'one written where its name says is indexed');
});

test("a catalog's record moves the revision of every skill, a catalog removed by the revision of its removal,, and no agent's", async () => {
  const s = await swept();
  const skill = () => s.run(definitionRevisionNow('Skill', undefined, 'tidy'));
  const agent = () => s.run(definitionRevisionNow('Agent', undefined, 'coder'));
  const [skillBefore, agentBefore] = [await skill(), await agent()];
  const keyspace = await s.keyspace();
  const catalog = (verb: 'create' | 'delete', expected: number | null) =>
    Effect.runPromise(
      keyspace.within((tx) => tx.put('catalogs', { verb, namespace: '', name: 'c', expected, columns: { doc: '{}' }, files: [] })),
    );
  const made = await catalog('create', null);
  assert.equal(await skill(), made.revision, 'a catalog written is the revision the skill stands at');
  assert.ok(made.revision > skillBefore);
  assert.equal(await agent(), agentBefore, 'an agent reads no catalog');
  const gone = await catalog('delete', made.revision);
  assert.equal(await skill(), gone.revision, 'a catalog removed moves the skill again, by its logged removal, so its revision never falls');
});
