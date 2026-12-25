/**
 * What a template folder says of the gates that name a role, checked with the rest of it (`check.ts`): it may carry a role that answers
 * one, never a binding that hands it to someone, and a step's gate names a role that some role it carries answers for.
 */
import { Option, Schema } from 'effect';
import { RoleSpec } from 'objects';
import { gateOf } from '../keys/index.ts';
import { GATES_NAME } from '../role/builtin.ts';
import { gateReachOf } from '../role/gate-role.ts';
import { documentFile, isMap, type ReadFolder, type Refusal } from './layout.ts';

const roleSpecOf = Schema.decodeUnknownOption(RoleSpec);

/**
 * Which gates each Role document of the folder answers, by the role's name; a document that is no role yet answers none.
 * @param folder The template folder as read.
 */
const gatesAnswered = (folder: ReadFolder) =>
  new Map(
    [...folder.documents].flatMap(([file, doc]) => {
      const at = documentFile(file, folder.name);
      const spec = at?.kind === 'Role' && isMap(doc) ? Option.getOrUndefined(roleSpecOf(doc.spec)) : undefined;
      return at?.name !== undefined && spec !== undefined ? [[at.name, gateReachOf(spec.rules)] as const] : [];
    }),
  );

/**
 * A step's gate that names a role no Role the folder carries answers for: the factory made from it would leave its owner alone to answer.
 * @param step The step as read.
 * @param folder The template folder as read.
 */
export function gateRoleRefusals(
  step: { readonly name: string; readonly file: string; readonly keys: Readonly<Record<string, string | undefined>> },
  folder: ReadFolder,
) {
  const gate = step.keys.gate;
  if (gate === undefined || !gate.startsWith('{') || gate.includes('${{')) return [];
  try {
    const read = gateOf(step.name, gate);
    if (typeof read !== 'object' || [...gatesAnswered(folder).values()].some(({ roles }) => roles.includes(read.role))) return [];
    return [
      {
        file: step.file,
        at: ['gate'],
        message: `gate names the role ${read.role}, and no role of roles/ answers for it: carry a role whose rules grant create on gates/answer with ${read.role} among its resourceNames, or name one that is carried.`,
      },
    ] satisfies Refusal[];
  } catch {
    return [];
  }
}

/**
 * What a binding of the folder breaks by naming a role that answers a gate: nobody's hold stands behind a template, so it hands none.
 * @param file The binding's file.
 * @param ref The role it names, as written.
 * @param folder The template folder as read.
 */
export function handedGateRefusals(file: string, ref: { readonly kind?: unknown; readonly name?: unknown }, folder: ReadFolder) {
  const reach = typeof ref.name === 'string' && ref.kind === 'Role' ? gatesAnswered(folder).get(ref.name) : undefined;
  if (ref.name !== GATES_NAME && (reach === undefined || (!reach.every && reach.roles.length === 0))) return [];
  return [
    {
      file,
      at: ['spec', 'roleRef', 'name'],
      message: `spec.roleRef.name is ${String(ref.name)}, which answers a gate that names a role, and no template hands that to anyone: remove this binding, and whoever holds the role binds it in the factory.`,
    },
  ] satisfies Refusal[];
}
