/**
 * What an upgrade's steps and workflows rely on (`reliedBy`), judged against the repositories and the MCP servers the factory has; and the
 * bindings of the store that rely on a program's old name, whose upgrade is refused (`bindingsBehind`). No version holds such a binding, so
 * the upgrade writes none of it: the person names both names in it first, and the program keeps its access through the upgrade.
 */
import { Effect, Schema } from 'effect';
import type { RoleSubject } from 'objects';
import type { ProgramRename } from '../../../contracts/add-on-renames.contract.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { needsDeclaredIn } from '../../folder/needs.model.ts';
import { bindingFixes, type BindingToEdit, type UpgradeAsked } from '../../fixes/index.ts';
import { addedServers } from '../../library/library.verb.ts';
import { Conflict } from '../../refusal/refusal.ts';
import { RoleDoor } from '../../role/role.store.ts';
import { FactoryDoor } from '../door/factories.store.ts';
import { workedOn, type Factory } from '../factory.ts';
import { FactoryName } from '../factory.model.ts';
import { serversDeclaredIn } from './relied.store.ts';
import { reliedBy, type FactoryHas } from './relied.ts';
import type { TreeFile } from './merge.ts';
import { bindingBehind } from './renamed.ts';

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

/** A binding of the store as this reads it. */
type Held = {
  readonly namespace: string | null;
  readonly name: string;
  readonly origin?: 'template' | 'user';
  readonly spec: { readonly subjects: readonly RoleSubject[] };
};

/** The programs of `factory` that `binding` names: a subject with no namespace is one of the binding's own, or of every factory. */
const programsNamed = (factory: string, { namespace, spec }: Held) =>
  spec.subjects.flatMap((subject) => {
    if (subject.kind !== 'Program') return [];
    const of = subject.namespace ?? namespace ?? factory;
    return of === factory ? [subject.name] : [];
  });

/** The subject that names `program` of `factory` in `binding`, as its YAML has it. */
const subjectLine = (factory: string, { namespace }: Held, program: string) =>
  `- { kind: Program, name: ${program}${namespace === factory ? '' : `, namespace: ${factory}`} }`;

/**
 * The refusal of the upgrade `asked` where a RoleBinding or ClusterRoleBinding a person wrote names a program the upgrade renames and not
 * its new name, each named with every subject to add; undefined where every one follows, or nothing is renamed.
 * @param asked The factory and the call refused.
 * @param due The programs renamed (`renamesSince`).
 * @param verb The verb the refusal speaks as.
 * @param notDone What the refusal says was not done.
 */
export const bindingsBehind = Effect.fn('bindingsBehind')(function* (
  asked: UpgradeAsked,
  due: readonly ProgramRename[],
  verb: string,
  notDone: string,
) {
  if (!due.length) return undefined;
  const { bindings, clusterBindings } = yield* (yield* RoleDoor).subjects.naming('Program', null);
  const behind = (kind: BindingToEdit['kind'], held: readonly Held[]) =>
    held.flatMap((binding) => {
      if (binding.origin === 'template') return [];
      const programs = programsNamed(asked.factory, binding);
      const renames = due.flatMap((one) => bindingBehind(programs, [one]) ?? []);
      const { name, namespace } = binding;
      const lines = [...new Set(renames.map((one) => subjectLine(asked.factory, binding, one.to)))];
      return renames.length ? [{ kind, name, namespace, renames, lines }] : [];
    });
  const found = [...behind('RoleBinding', bindings), ...behind('ClusterRoleBinding', clusterBindings)];
  if (!found.length) return undefined;
  const words = found.map(
    ({ kind, name, namespace, renames, lines }) =>
      `the ${kind} ${name}${namespace === null ? '' : ` of ${namespace}`} names ${renames.map((one) => `the program ${one.from}, called ${one.to} at this version`).join(', and ')}: add ${lines.join(' and ')} beside the old name`,
  );
  return new Conflict({
    message: `${verb}: ${words.join('; ')}. ${notDone}`,
    details: {
      kind: 'Factory',
      name: asked.factory,
      causes: found.map(({ kind, name }) => ({ reason: 'FieldValueInvalid', field: `${kind}/${name}` })),
      remedies: bindingFixes(asked, found),
    },
  });
});
