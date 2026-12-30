/**
 * Which factories use the git place (agent-orchestrator, src/place/object/place-users.ts, `placeUsersOf`): what the Place `git` says under
 * `status.factories`, so the Library shows who works through it.
 *
 * A factory uses it when it works on a repository: a volume of it that its steps may write. A volume mounted read-only is only read, so a
 * factory that has no other, or none at all, uses no place. What a run did, or what the folder holds on disk now, is not asked: the answer
 * is read off the factory's own record.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One factory as the rule reads it: its name, and whether its steps only read each of its volumes. */
export type PlacedFactory = { readonly name: string; readonly volumes: readonly { readonly readOnly: boolean }[] };

/** Whether `f` works on a repository: one of its volumes is written. */
const worksOnOne = (f: PlacedFactory) => f.volumes.some((v) => !v.readOnly);

const placeUsersSpec = spec<(factories: readonly PlacedFactory[]) => readonly string[]>({
  requires: ({ input: [factories] }) => factories.every((f, i) => !factories.slice(0, i).some((g) => g.name === f.name)),
  ensures: {
    aFactoryThatWritesARepositoryUsesIt: {
      description: 'A factory with a volume its steps may write uses the place',
      condition: ({ input: [factories], output }) => factories.every((f) => !worksOnOne(f) || output.includes(f.name)),
    },
    noOtherFactoryUsesIt: {
      description: 'No other factory uses it: one with no volume, or whose volumes are all read-only, is not named',
      condition: ({ input: [factories], output }) => output.every((name) => factories.some((f) => f.name === name && worksOnOne(f))),
    },
    eachIsNamedOnce: {
      description: 'Each factory is named once',
      condition: ({ output }) => output.every((name, i) => !output.slice(0, i).includes(name)),
    },
  },
});

/** `placeUsersOf`'s type, which the code takes: it then imports nothing of tsverify. */
export type PlaceUsersOf = Implementation<typeof placeUsersSpec>;
