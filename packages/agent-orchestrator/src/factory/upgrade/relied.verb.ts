/** What an upgrade's steps and workflows rely on (`reliedBy`), judged against the repositories and the MCP servers the factory has. */
import { Effect, Schema } from 'effect';
import { StoreRoot } from '../../config/root.store.ts';
import { needsDeclaredIn } from '../../folder/needs.model.ts';
import { addedServers } from '../../library/library.verb.ts';
import { FactoryDoor } from '../door/factories.store.ts';
import { workedOn, type Factory } from '../factory.ts';
import { FactoryName } from '../factory.model.ts';
import { serversDeclaredIn } from './relied.store.ts';
import { reliedBy, type FactoryHas } from './relied.ts';
import type { TreeFile } from './merge.ts';

/** A tree's `factory.json`, as far as its hires. */
const Wired = Schema.fromJsonString(Schema.Struct({ hires: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)) }));

/**
 * What `factory` has: whether it works on a repository, and each server a step of it can name, from its own record, from the library's
 * it has added, and from the `.mcp.json` of its repositories. A record that does not read counts for none.
 * @param factory The factory, by its name and volumes.
 */
const factoryHas = Effect.fn('factoryHas')(function* (factory: Pick<Factory, 'name' | 'volumes'>) {
  const home = yield* StoreRoot;
  const door = yield* FactoryDoor;
  const own = yield* Effect.orElseSucceed(door.servers.read(FactoryName.read(factory.name)), () => ({}));
  const added = yield* Effect.orElseSucceed(
    Effect.try(() => addedServers(home, factory.name)),
    () => ({}),
  );
  const repositories = workedOn(factory);
  return {
    repository: repositories.length > 0,
    servers: [...Object.keys(own), ...Object.keys(added), ...repositories.flatMap(serversDeclaredIn)],
  } satisfies FactoryHas;
});

/**
 * What the steps and workflows `now` brings to `factory` rely on, each thing with whether the factory has it.
 * @param factory The factory, by its name and volumes.
 * @param base The files the factory's base holds; none for a factory that had no base.
 * @param now The files of the render it is to take.
 */
export const reliedOn = Effect.fn('reliedOn')(function* (
  factory: Pick<Factory, 'name' | 'volumes'>,
  base: readonly TreeFile[],
  now: readonly TreeFile[],
) {
  const has = yield* factoryHas(factory);
  const wiring = now.find(({ path }) => path === 'factory.json')?.bytes.toString('utf8') ?? '{}';
  return reliedBy(base, now, has, { needsOf: needsDeclaredIn, hires: Schema.decodeUnknownSync(Wired)(wiring).hires ?? {} });
});
