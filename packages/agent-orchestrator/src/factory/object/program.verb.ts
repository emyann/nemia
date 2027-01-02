/**
 * A factory's programs as objects (`Program`, `ProgramList`, from `objects`), in the factory's namespace, each by the name its template
 * declares: its spec the line it runs and the conditions it writes, its status where its task runs now (`programStatus`, read off the
 * engine's task that serves it, `programStandAt`): Pending, Waiting with why its task is not admitted yet,
 * Running with its restarts and since when, or Down
 * with what to type. The default factory declares none. A program is no record of the keyspace, its status the engine's task as read now,
 * so its `resourceVersion` is a digest of both (`valueVersion`).
 */
import { Effect } from 'effect';
import { API_VERSION, type Program as ProgramObject, type ProgramList } from 'objects';
import { type Engine } from '../../runtime-client.ts';
import { NotFound, type Invalid } from '../../refusal/refusal.ts';
import { objectsListed, type ObjectQuery } from '../../object/listed.verb.ts';
import { valueVersion } from '../../digest/digest.ts';
import { declaredPrograms, programStandAt, type Declared } from '../../program/program.verb.ts';
import { programsKept, type KeptProgram } from '../../program/record.store.ts';
import { programSpecOf } from '../../program/index.ts';
import { factoryFiled } from './factory.verb.ts';

/** The programs the factory `namespace` declares, with when the factory was filed. */
const declaredBy = Effect.fn('declaredBy')(function* (home: string, namespace: string) {
  const { factory, listing } = yield* factoryFiled(home, namespace);
  const declared = listing === undefined ? [] : declaredPrograms([listing], home);
  return declared.map((d) => ({ ...d, filedAt: factory.metadata.creationTimestamp }));
});

/** The declared program `d` as an object, its status read against the engine, its task found among those the controller keeps (`kept`). */
const objectOf = Effect.fn('programObjectOf')(function* (
  e: Engine,
  kept: readonly KeptProgram[],
  d: Declared & { readonly filedAt: string },
) {
  const { status } = yield* programStandAt(e, kept, d);
  const spec = programSpecOf(d.program);
  return {
    apiVersion: API_VERSION,
    kind: 'Program',
    metadata: { name: d.name, namespace: d.factory, creationTimestamp: d.filedAt, resourceVersion: valueVersion({ spec, status }) },
    spec,
    status,
  } satisfies ProgramObject;
});

/**
 * The program `name` as the factory `namespace` declares it; `NotFound` where the factory's template
 * declares none of that name.
 * @param home The store's root folder.
 * @param namespace The factory's name.
 * @param name The program's name.
 */
export const declaredProgram = Effect.fn('declaredProgram')(function* (home: string, namespace: string, name: string) {
  const found = (yield* declaredBy(home, namespace)).find((d) => d.name === name);
  if (found === undefined)
    return yield* Effect.fail<NotFound | Invalid>(
      new NotFound({
        message: `the factory ${namespace} declares no program ${name}: list them with GET /api/namespaces/${namespace}/programs.`,
        details: { kind: 'Program', name },
      }),
    );
  return found;
});

/**
 * A page of the programs of the factory `namespace` (`ProgramList`), read now.
 * @param e The engine the programs' tasks are read from.
 * @param home The store's root folder.
 * @param namespace The factory's name.
 * @param query The list's query: its limit, its continue token and its label selectors.
 */
export const programList = Effect.fn('programList')(function* (e: Engine, home: string, namespace: string, query: ObjectQuery) {
  const kept = yield* programsKept(home);
  const objects = yield* Effect.forEach(yield* declaredBy(home, namespace), (d) => objectOf(e, kept, d));
  const listed: ProgramList = yield* objectsListed('Program', objects, query, 'program');
  return listed;
});

/**
 * The program `name` of the factory `namespace` as an object; `NotFound` where its template declares none of that name.
 * @param e The engine the program's task is read from.
 * @param home The store's root folder.
 * @param namespace The factory's name.
 * @param name The program's name.
 */
export const programObject = Effect.fn('programObject')(function* (e: Engine, home: string, namespace: string, name: string) {
  const declared = yield* declaredProgram(home, namespace, name);
  return yield* objectOf(e, yield* programsKept(home), declared);
});
