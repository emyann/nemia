/**
 * What a template folder says of the gates that name a role, checked with the rest of it (`check.ts`): it may carry a role that answers
 * one, never a binding that hands it to someone, and a step's gate names a role that some role it carries answers for.
 */
import type { RoleRule } from 'objects';
import { gateDraftOf } from '../keys/index.ts';
import { builtinClusterRoles, gateReachOf } from '../role/index.ts';
import { documentFile, isMap, type ReadFolder, type Refusal } from './layout.ts';

/** Whether a rule of a role document is written as one; what is wrong with one that is not, the folder's check says. */
const isRule = (rule: unknown): rule is RoleRule =>
  isMap(rule) &&
  [rule.resources, rule.verbs, rule.resourceNames ?? []].every((list) => Array.isArray(list) && list.every((v) => typeof v === 'string'));

/**
 * Which gates each Role document of the folder answers, by the role's name; a document that is no role yet answers none.
 * @param folder The template folder as read.
 */
const gatesAnswered = (folder: ReadFolder) =>
  new Map(
    [...folder.documents].flatMap(([file, doc]) => {
      const at = documentFile(file, folder.name);
      const rules = at?.kind === 'Role' && isMap(doc) && isMap(doc.spec) && Array.isArray(doc.spec.rules) ? doc.spec.rules : [];
      return at?.name === undefined ? [] : [[at.name, gateReachOf(rules.filter(isRule))] as const];
    }),
  );

/**
 * A step's gate that names a role no Role the folder carries answers for: the factory made from it would leave its owner alone to answer.
 * A role that is itself an expression names none yet, so it is not judged.
 * @param step The step as read.
 * @param folder The template folder as read.
 */
export function gateRoleRefusals(
  step: { readonly name: string; readonly file: string; readonly keys: Readonly<Record<string, string | undefined>> },
  folder: ReadFolder,
) {
  const gate = step.keys.gate;
  if (gate === undefined || !gate.startsWith('{')) return [];
  try {
    const read = gateDraftOf(step.name, gate);
    const role = typeof read === 'object' ? read.role : undefined;
    if (role === undefined || role.includes('${{') || [...gatesAnswered(folder).values()].some(({ roles }) => roles.includes(role)))
      return [];
    return [
      {
        file: step.file,
        at: ['gate'],
        message: `gate names the role ${role}, and no role of roles/ answers for it: carry a role whose rules grant create on gates/answer with ${role} among its resourceNames, or name one that is carried.`,
      },
    ] satisfies Refusal[];
  } catch {
    return [];
  }
}

/** Which gates each built-in ClusterRole answers, by its name. */
const BUILTIN_ANSWERS = new Map(
  builtinClusterRoles(new Date(0).toISOString()).map(({ metadata, spec }) => [metadata.name, gateReachOf(spec.rules)] as const),
);

/**
 * What a binding of the folder breaks by naming a role that answers a gate, one it carries or a built-in one: nobody's hold stands behind a
 * template, so it hands none.
 * @param file The binding's file.
 * @param ref The role it names, as written.
 * @param folder The template folder as read.
 */
export function handedGateRefusals(file: string, ref: { readonly kind?: unknown; readonly name?: unknown }, folder: ReadFolder) {
  const answers = ref.kind === 'Role' ? gatesAnswered(folder) : BUILTIN_ANSWERS;
  const reach = typeof ref.name === 'string' ? answers.get(ref.name) : undefined;
  if (reach === undefined || (!reach.every && reach.roles.length === 0)) return [];
  return [
    {
      file,
      at: ['spec', 'roleRef', 'name'],
      message: `spec.roleRef.name is ${String(ref.name)}, which answers a gate that names a role, and no template hands that to anyone: remove this binding, and whoever holds the role binds it in the factory.`,
    },
  ] satisfies Refusal[];
}
