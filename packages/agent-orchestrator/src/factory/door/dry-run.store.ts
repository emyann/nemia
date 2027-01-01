/**
 * The Factory door in a dry run: `inDryRun(program)` gives a program a door over the one it was given that judges the two writes a
 * factory's PUT makes — a factory rewritten (`factories.rewrite`, by `factories.preview`, the same refusals as the write, the judgement
 * inside the door's transaction included) and a factory's servers written (`servers.write`, its name checked) — holds each, and
 * writes neither: a read of the factory, or of its servers, answers what was held, so a program that reads back what it wrote answers
 * the object as the write would leave it. Every other write of the door dies, so a write no one previewed cannot reach the store.
 */
import { Effect } from 'effect';
import type { Factory } from '../factory.ts';
import type { FactoryServers } from '../servers/index.ts';
import { FactoryDoor, nameChecked } from './factories.store.ts';
import type { FactoryDoorShape } from './layer.store.ts';

/** A write a dry run does not make: dies naming the door's method, a defect of the program that asked it. */
const dies = (method: string) => () =>
  Effect.die(new Error(`the Factory door's ${method} is no write of a dry run: nothing is written in one.`));

/**
 * The door `door` as a dry run sees it: a factory rewritten and a factory's servers written are held and read back; every other write
 * dies.
 * @param door The door the dry run is over, which it reads and judges through and never writes.
 */
export function dryRunDoor(door: FactoryDoorShape) {
  const factories = new Map<string, Factory>();
  const servers = new Map<string, FactoryServers>();
  return {
    ...door,
    factories: {
      ...door.factories,
      listed: () =>
        Effect.map(door.factories.listed(), (listing) =>
          listing.map((entry) => {
            const held = factories.get(entry.name);
            if (held === undefined) return entry;
            return { ...held, file: entry.file, ...('status' in entry ? { status: entry.status } : {}) };
          }),
        ),
      read: (name) => {
        const held = factories.get(name);
        return held === undefined ? door.factories.read(name) : Effect.succeed(held);
      },
      rewrite: (factory) =>
        Effect.map(door.factories.preview(factory), ({ file, factory: next }) => {
          factories.set(factory.name, next);
          return file;
        }),
      create: dies('factories.create'),
      remove: dies('factories.remove'),
      moveVolumes: dies('factories.moveVolumes'),
    },
    deletions: { ...door.deletions, ask: dies('deletions.ask'), learned: dies('deletions.learned'), over: dies('deletions.over') },
    access: { ...door.access, write: dies('access.write') },
    rules: { ...door.rules, write: dies('rules.write'), clear: dies('rules.clear') },
    instruction: { ...door.instruction, write: dies('instruction.write'), clear: dies('instruction.clear') },
    home: { remove: dies('home.remove') },
    servers: {
      read: (name) => {
        const held = servers.get(name);
        return held === undefined ? door.servers.read(name) : Effect.succeed(held);
      },
      write: (name, written) =>
        Effect.map(nameChecked(name), () => {
          servers.set(name, written);
        }),
    },
    status: { ...door.status, write: dies('status.write') },
    folder: { ...door.folder, place: dies('folder.place'), remove: dies('folder.remove') },
  } satisfies FactoryDoorShape;
}

/**
 * `program` run in a dry run: its reads of the Factory door are the store's, its rewrite of a factory and its write of a factory's
 * servers are judged as a write judges them and held, not written, and any other write of the door dies.
 * @param program What to run: the verb of a write, then the read of what it wrote.
 */
export const inDryRun = <A, E, R>(program: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const door = yield* FactoryDoor;
    return yield* Effect.provideService(program, FactoryDoor, dryRunDoor(door));
  });
