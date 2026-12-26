/**
 * A factory's access mode, `record` or `refuse`: read for a judged call (`accessModeOf`) and switched by the person (`accessSet`), with
 * a dry run that lists, from the Ungranted records, each call the factory would now refuse. A verb over the Factory door, the Role door
 * and the Ungranted door alone.
 */
import { Effect } from 'effect';
import { ACCESS_WORDS, type AccessMode, type FactoryAccess } from 'objects';
import type { Args } from '../command/command.ts';
import type { Served } from '../command/entry.verb.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { NotFound } from '../refusal/refusal.ts';
import type { BoundGrant, GrantCaller } from './grant.ts';
import { grantOf } from './grant.ts';
import { boundGrantsFor } from './grant.verb.ts';
import { ungrantedOf } from './ungranted.verb.ts';
import { ungrantedRowsOf } from './ungranted.ts';
import type { UngrantedRecord } from './ungranted.model.ts';
import { callVerdictOf } from './verdict.ts';

/**
 * The access mode of the factory `factory`: `record` where there is none (null), where no such factory is filed, or where its record
 * names no mode. Fails with the door's refusal where the record does not read.
 * @param factory The factory, or null where a call names none.
 */
export const accessModeOf = (factory: string | null) =>
  Effect.gen(function* () {
    if (factory === null) return 'record' as const satisfies AccessMode;
    const name = yield* Effect.try({ try: () => FactoryName.read(factory), catch: () => null }).pipe(Effect.orElseSucceed(() => null));
    if (name === null) return 'record' as const satisfies AccessMode;
    const door = yield* FactoryDoor;
    return yield* door.access.read(name);
  });

/**
 * The strictest access mode of the store's factories: `refuse` where any is at refuse, else `record`. Fails with the door's refusal
 * where the list or a record does not read.
 */
export const strictestAccessMode = Effect.gen(function* () {
  const door = yield* FactoryDoor;
  const modes = yield* Effect.forEach(yield* door.factories.list(), accessModeOf);
  return (modes.includes('refuse') ? 'refuse' : 'record') satisfies AccessMode;
});

/**
 * Whether the record `record` is a call that switching `factory` to refuse would refuse now: no role grants it today, and the factory is
 * the one the request acted in or the caller's own.
 * @param record The kept call.
 * @param factory The factory being switched.
 * @param bound The bindings that could hold the call, by the factory its request acted in.
 */
const refusedNow = (record: UngrantedRecord, factory: string, bound: ReadonlyMap<string | null, readonly BoundGrant[]>) => {
  const caller: GrantCaller = {
    kind: 'subject',
    holds: record.subject.holds,
    name: record.subject.name,
    factory: record.factory,
    run: record.run,
    step: record.step,
    workflow: record.workflow,
  };
  const request = { ...record.request, factory: record.request.factory, run: record.run };
  const answer = grantOf(request, caller, bound.get(record.request.factory) ?? []);
  const verdict = callVerdictOf(
    answer,
    caller,
    {
      request: record.request.factory === factory ? 'refuse' : 'record',
      caller: record.factory === factory ? 'refuse' : 'record',
    },
    { held: false, outside: false },
  );
  return verdict.kind === 'refused';
};

/**
 * Each distinct call of the Ungranted records that `factory` at refuse would refuse now, counted, by who made it: the records whose
 * caller or request is in the factory, judged again by the roles as they stand.
 * @param factory The factory to be switched.
 */
const refusedBy = (factory: string) =>
  Effect.gen(function* () {
    const kept = yield* ungrantedOf;
    const mine = kept.filter((record) => record.factory === factory || record.request.factory === factory);
    const bound = new Map<string | null, readonly BoundGrant[]>();
    for (const factoryOf of new Set(mine.map((record) => record.request.factory))) bound.set(factoryOf, yield* boundGrantsFor(factoryOf));
    return ungrantedRowsOf(mine.filter((record) => refusedNow(record, factory, bound)));
  });

/**
 * A factory's access mode switched, or, under `dryRun`, only previewed: what would be refused at refuse is listed (empty at record), and
 * nothing is written. The switch warns and never blocks. `NotFound`, naming `nemia get factories`, where the store lists no such factory.
 * @param factory The factory to switch.
 * @param mode The mode it is to be at.
 * @param dryRun Whether to preview alone.
 */
export const accessSet = (factory: string, mode: AccessMode, dryRun: boolean) =>
  Effect.gen(function* () {
    const door = yield* FactoryDoor;
    if (!(yield* door.factories.list()).includes(factory))
      return yield* new NotFound({
        message: `no factory ${factory}: list them with nemia get factories, then nemia access <factory> ${mode}.`,
        details: { kind: 'Factory', name: factory },
      });
    const refused = mode === 'refuse' ? yield* refusedBy(factory) : [];
    if (!dryRun) yield* door.access.write(FactoryName.read(factory), mode);
    return { factory, mode, dryRun, refused } satisfies FactoryAccess;
  });

/**
 * `nemia access <factory> record|refuse [--dry-run]`, an entry of the command table: a factory's access mode switched, or previewed.
 * Served by the api's `factories.setAccess`, which the api's roles judge (`admin`'s alone) before it calls `accessSet`.
 */
export const ACCESS: Served<FactoryAccess> = {
  ...ACCESS_WORDS,
  handler: (args: Args) => accessSet(String(args.factory ?? ''), args.mode === 'refuse' ? 'refuse' : 'record', args.dryRun !== undefined),
};
