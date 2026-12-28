/**
 * A template's programs run as a test runs them, at the store's root `root` the test set as `WF_ROOT`: export and a read through the
 * Template door's files, a template opened for a render, and the factory controller's pass over one factory (`reconcileFactory`), each
 * given `builtins` as the folder of the builtin templates where the test names one (`BuiltinTemplates`), never the package's own.
 * Imported with `await import` after the file sets `WF_ROOT`, as the store's modules are.
 */
import path from 'node:path';
import { Cause, Clock, Effect, Exit } from 'effect';
import { StoreRoot } from '../src/config/root.store.ts';
import { PlaceService, type Place } from '../src/place/place.store.ts';
import { BuiltinTemplates, TemplateDoor } from '../src/template/door/templates.store.ts';
import { TemplateSource } from '../src/template/door/templates.model.ts';
import { checkedTree, openedTree, packageSkillNames } from '../src/template/template.store.ts';
import { exportedTemplate } from '../src/template/template.verb.ts';
import type { FactoryParts } from '../src/template/template.store.ts';
import { instructionAt } from '../src/factory/factory.ts';
import { instructionFile, readInstructionAt } from '../src/factory/instruction.store.ts';
import { FactoryDoor, filedFactory } from '../src/factory/door/factories.store.ts';
import { factoryKey } from '../src/factory/door/index.ts';
import { FactoryName } from '../src/factory/factory.model.ts';
import { reconcileFactory } from '../src/factory/applied/applied.verb.ts';

/** A clock that says the time is `ms` (epoch milliseconds) whenever it is asked, and sleeps no one: a controller's pass, seeded. */
export const seededClock = (ms: number) =>
  ({
    currentTimeMillisUnsafe: () => ms,
    currentTimeMillis: Effect.succeed(ms),
    currentTimeNanosUnsafe: () => BigInt(ms) * 1_000_000n,
    currentTimeNanos: Effect.succeed(BigInt(ms) * 1_000_000n),
    monotonicTimeNanosUnsafe: () => BigInt(ms) * 1_000_000n,
    monotonicTimeNanos: Effect.succeed(BigInt(ms) * 1_000_000n),
    sleep: () => Effect.die(new Error('seededClock: a seeded pass sleeps no one; steer a rest with steeredClock (test/steered.ts)')),
  }) satisfies Clock.Clock;

/** `program` given the builtin folder `builtins`, where one is named. */
export const withBuiltins = <A, E, R>(program: Effect.Effect<A, E, R>, builtins?: string) =>
  (builtins === undefined ? program : Effect.provideService(program, BuiltinTemplates, builtins)) satisfies Effect.Effect<A, E, R>;

/**
 * The factory `name`'s parts an export holds, read from the store through the Factory door, as the api answers them to the client, which
 * hands them to `nemia template export` on stdin: the factory, its file, its instruction and its rules.
 */
const factoryParts = Effect.fn('factoryParts')(function* (name: string) {
  const home = yield* StoreRoot;
  const factory = yield* filedFactory(name, 'rules');
  const rules = yield* (yield* FactoryDoor).rules.read(FactoryName.read(name));
  const at = instructionAt(factory, instructionFile(home, factory.name));
  const instruction = { ...readInstructionAt(at), file: at.file };
  return { factory, file: factoryKey(name), instruction, rules } satisfies FactoryParts;
});

/** `nemia template export`'s program with the parts of the factory `factory` names read from the store, as the client hands them. */
export const exportedWithFactory = (dir: string, from: string, factory: string | undefined) =>
  Effect.flatMap(factory === undefined ? Effect.succeed(undefined) : factoryParts(factory), (parts) => exportedTemplate(dir, from, parts));

/** The programs at the store `root`, each answering what its program answers, or throwing the refusal it failed with. */
export function templated(root: string, builtins?: string) {
  const run = <A>(program: Effect.Effect<A, unknown, StoreRoot>) => {
    const exit = Effect.runSyncExit(Effect.provideService(withBuiltins(program, builtins), StoreRoot, root));
    if (Exit.isSuccess(exit)) return exit.value satisfies A;
    throw Cause.squash(exit.cause);
  };
  const runned = async <A>(program: Effect.Effect<A, unknown, StoreRoot>) => {
    const exit = await Effect.runPromiseExit(Effect.provideService(withBuiltins(program, builtins), StoreRoot, root));
    if (Exit.isSuccess(exit)) return exit.value satisfies A;
    throw Cause.squash(exit.cause);
  };
  const read = (source: string) =>
    run(
      Effect.gen(function* () {
        return yield* (yield* TemplateDoor).templates.read(TemplateSource.read(path.resolve(source)));
      }),
    );
  return {
    /** `nemia template export`'s program: the folder `dir` written from the repository `from`. */
    exportTemplate: (ask: { dir: string; from: string; factory?: string }) => run(exportedWithFactory(ask.dir, ask.from, ask.factory)),
    /** The template at `source`, read through the door and opened for a render. */
    openTemplate: (source: string) => openedTree(source, checkedTree(read(source), packageSkillNames())),
    /** One pass of the factory controller over `factory`, given `place` where a commit may have to be fetched: the status it observed. */
    reconciled: (factory: Parameters<typeof reconcileFactory>[0], place?: Place) =>
      runned(place === undefined ? reconcileFactory(factory) : Effect.provideService(reconcileFactory(factory), PlaceService, place)),
    /** One pass of the factory controller over `factory` on a clock seeded at `at` (ISO): the status it observed. */
    reconciledAt: (factory: Parameters<typeof reconcileFactory>[0], at: string) =>
      runned(Effect.provideService(reconcileFactory(factory), Clock.Clock, seededClock(Date.parse(at)))),
  };
}
