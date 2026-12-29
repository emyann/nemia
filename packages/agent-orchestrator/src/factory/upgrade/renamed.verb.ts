/**
 * The refusal of an upgrade that renames a program a binding a person wrote still names by its old name alone (`bindingsBehind`). Such a
 * binding is in the store and no version holds it, so the upgrade writes none of it: the person names both names in it first, and the
 * program keeps its access through the upgrade.
 */
import { Effect } from 'effect';
import type { RoleSubject } from 'objects';
import type { ProgramRename } from '../../../contracts/add-on-renames.contract.ts';
import { bindingFixes, type BindingToEdit, type UpgradeAsked } from '../../fixes/index.ts';
import { Conflict } from '../../refusal/refusal.ts';
import { RoleDoor } from '../../role/role.store.ts';
import { bindingBehind } from './renamed.ts';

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
 * its new name, each named with the subject to add; undefined where every one follows, or nothing is renamed.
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
      const rename = bindingBehind(programsNamed(asked.factory, binding), due);
      const { name, namespace } = binding;
      return rename === null ? [] : [{ kind, name, namespace, rename, line: subjectLine(asked.factory, binding, rename.to) }];
    });
  const found = [...behind('RoleBinding', bindings), ...behind('ClusterRoleBinding', clusterBindings)];
  if (!found.length) return undefined;
  const words = found.map(
    ({ kind, name, namespace, rename, line }) =>
      `the ${kind} ${name}${namespace === null ? '' : ` of ${namespace}`} names the program ${rename.from}, called ${rename.to} at this version: add ${line} beside it`,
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
