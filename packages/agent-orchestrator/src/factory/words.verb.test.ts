/**
 * `nemia factory words` (`FACTORY_WORDS`) on the rules, what it refuses, as one table: each row refused by kind (`_tag`), exit 2 and the
 * facts its words name, writing nothing — the default factory, a name no factory has, a frontmatter block, blank words — and more than
 * one part, or a put naming none, refused by its check before anything is read.
 *
 * Rules read, written, printed and cleared through the command are a person's story in `test/factory-rules.test.ts`. The factory is
 * planted through the Factory door's memory layer (`factoryDoorMemory`), which the command is given: nothing here reads the disk.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import type { WordsInput } from './words.verb.ts';
import { scratch } from 'test-kit/scratch';
import { done, doorFrom } from '../../test/door-walks.ts';
import { aFactory } from '../../test/factory-walks.ts';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runOver } from '../../test/placed.ts';
import { names, refusedAbout, refusedFor } from '../../test/assessed.ts';
import { FACTORY_WORDS } from './words.verb.ts';
import { FactoryDoor } from './door/factories.store.ts';
import { FactoryName } from './factory.model.ts';
import { factoryDoorMemory } from './door/memory.store.ts';
import { runWith as runEngine } from '../runner.ts';
import { engineOf } from '../runtime-client.ts';
import type { Env } from '../config/config.store.ts';
import { withRequestCaller } from '../token/request-caller.verb.ts';

const ROOT = scratch('wf-rules-verb-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);

const memory = factoryDoorMemory();
const door = doorFrom(FactoryDoor, memory);
done(door.factories.create(aFactory('acme')));

/** The command run with `args`, as the CLI and the api run it, over the memory door. */
const run = (args: WordsInput) => runWith(engineOf(engine().layer), Effect.provide(FACTORY_WORDS.handler(args), memory));

describe('REFUSED: `nemia factory words` on the rules, nothing written', () => {
  const rows: Array<[string, WordsInput, (err: Error) => boolean]> = [
    ['the default factory, read', { factory: 'default' }, refusedAbout('Conflict', { kind: 'Factory', name: 'default' })],
    [
      'the default factory, written',
      { factory: 'default', rules: 'Be kind.' },
      refusedAbout('Conflict', { kind: 'Factory', name: 'default' }),
    ],
    [
      'the default factory, cleared',
      { factory: 'default', clearRules: true },
      refusedAbout('Conflict', { kind: 'Factory', name: 'default' }),
    ],
    ['a name no factory has', { factory: 'nobody', rules: 'Be kind.' }, refusedAbout('NotFound', { kind: 'Factory', name: 'nobody' })],
    [
      'rules that open with a frontmatter block',
      { factory: 'acme', rules: '---\nmodel: opus\n---\nBe kind.\n' },
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Factory', name: 'acme', field: 'rules' }),
    ],
    [
      'blank rules',
      { factory: 'acme', rules: '   ' },
      refusedFor('Invalid', 'FieldValueRequired', { kind: 'Factory', name: 'acme', field: 'rules' }),
    ],
  ];
  for (const [row, args, refusal] of rows)
    test(row, async () => {
      await assert.rejects(run(args), refusal);
      assert.deepEqual(done(door.factories.list()), ['default', 'acme']);
      assert.equal(done(door.rules.read(FactoryName.read('acme'))).words, null);
    });
  test('two parts at once, by the check, before anything is read', () => {
    for (const args of [
      { factory: 'acme', rules: 'x', instruction: 'y' },
      { factory: 'acme', rules: 'x', clearInstruction: true },
      { factory: 'acme', clearRules: true, store: true },
      { factory: 'acme', path: 'a.md', store: true },
    ])
      names(FACTORY_WORDS.check?.(args), 'nemia factory words', 'one part at a time');
  });
  test('two parts at once through the handler (an api body) are refused, writing nothing', async () => {
    for (const args of [
      { factory: 'acme', rules: 'x', instruction: 'y' },
      { factory: 'acme', rules: 'x', store: true },
    ] as const)
      await assert.rejects(
        run(args),
        (err: Error & { exitCode?: number; _tag?: string }) => [err._tag, err.exitCode].join() === 'Invalid,2',
      );
    assert.equal(done(door.rules.read(FactoryName.read('acme'))).words, null);
  });
  test('a put naming no part, by the check, by the check', () => {
    assert.notEqual(FACTORY_WORDS.check?.({ factory: 'acme', put: true }), null);
  });
  test('taken by the check: one part, or a read', () => {
    assert.equal(FACTORY_WORDS.check?.({ factory: 'acme', rules: 'x', put: true }), null);
    assert.equal(FACTORY_WORDS.check?.({ factory: 'acme' }), null);
  });
});

describe("a factory's instruction is changed by who holds factory-instruction", () => {
  const kim = withRequestCaller({ kind: 'user', name: 'kim', token: null });
  const agent = withRequestCaller({ kind: 'agent', agent: 'worker', factory: null });
  const runFor = (given: typeof kim, args: WordsInput) =>
    runWith(engineOf(engine().layer), Effect.provide(given(FACTORY_WORDS.handler(args)), memory));
  const held = refusedFor('Forbidden', 'Ungranted', { kind: 'Factory', name: 'acme', field: 'spec.instruction' });
  const changes: readonly WordsInput[] = [
    { factory: 'acme', instruction: 'Ask nobody.' },
    { factory: 'acme', clearInstruction: true },
    { factory: 'acme', path: 'docs/factory.md' },
    { factory: 'acme', store: true },
    { factory: 'acme', clearPlace: true },
  ];
  for (const args of changes)
    test(`REFUSED Ungranted: ${Object.keys(args).join(' ')}, by a user and by an agent who do not hold it`, async () => {
      const before = done(door.instruction.read(FactoryName.read('acme')));
      for (const given of [kim, agent]) await assert.rejects(runFor(given, args), held);
      assert.deepEqual(done(door.instruction.read(FactoryName.read('acme'))), before);
    });
  test('a read and the rules ask nothing, and where no caller is given the person at the shell changes it', async () => {
    await runFor(kim, { factory: 'acme' });
    await runFor(kim, { factory: 'acme', rules: 'Be kind.' });
    await run({ factory: 'acme', clearRules: true });
    await run({ factory: 'acme', store: true });
    await run({ factory: 'acme', instruction: 'Ask me first.' });
    assert.equal(done(door.instruction.read(FactoryName.read('acme'))).words?.trim(), 'Ask me first.');
  });
});
